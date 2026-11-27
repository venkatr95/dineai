from __future__ import annotations

import hashlib
import os
import re
import time
from datetime import datetime, timezone
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

from .categories import normalize_category
from .city_table import (
    app_id_for,
    city_slug,
    city_table_name,
    display_city,
    place_slug,
    registry_update,
    table_name_from_city,
)

load_dotenv()


def _redact(message: str) -> str:
    text = re.sub(r"postgres(?:ql)?://\S+", "postgresql://redacted", message)
    text = re.sub(r"eyJ[A-Za-z0-9_\-]{10,}", "[redacted]", text)
    return text[:300]


class SupabaseUploader:
    def __init__(self, url: str | None = None, service_role_key: str | None = None):
        self.url = url or os.getenv("SUPABASE_URL")
        self.service_role_key = service_role_key or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        if not self.url:
            raise ValueError("SUPABASE_URL is not configured")
        if not self.service_role_key:
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY is not configured")
        self.client: Client = create_client(self.url, self.service_role_key)

    @staticmethod
    def transform(place: dict[str, Any], city: str) -> dict[str, Any]:
        google = place.get("google") or place.get("google_maps") or {}
        stats = place.get("review_stats") or {}
        delivery = place.get("delivery") or {}
        reviews = place.get("reviews") or {}
        label = display_city(city)
        name = place.get("name") or ""
        address = place.get("address") or ""
        app_id = app_id_for(label, name, address)
        place_id = google.get("place_id")
        if not place_id and name and address:
            place_id = "csv:" + hashlib.sha256(app_id.encode("utf-8")).hexdigest()[:32]

        def as_list(value: Any) -> list[Any]:
            if value is None:
                return []
            if isinstance(value, list):
                return value
            if isinstance(value, str):
                return [part.strip() for part in re.split(r"[;,]", value) if part.strip()]
            return []

        rating = google.get("rating")
        try:
            rating = None if rating in (None, "") else round(min(5, max(0, float(rating))), 1)
        except (TypeError, ValueError):
            rating = None
        review_count = google.get("review_count")
        try:
            review_count = None if review_count in (None, "") else max(0, int(float(review_count)))
        except (TypeError, ValueError):
            review_count = None

        return {
            "app_id": app_id,
            "slug": place_slug(name, app_id),
            "google_place_id": place_id,
            "name": name,
            "category": normalize_category(place.get("category") if isinstance(place.get("category"), str) else None),
            "cuisine_types": as_list(place.get("cuisine_types")),
            "address": address,
            "phone": place.get("phone"),
            "email": place.get("email"),
            "website": place.get("website"),
            "delivery_available": delivery.get("available"),
            "delivery_platforms": as_list(delivery.get("platforms")),
            "offers": place.get("offers") or [],
            "google_maps_url": google.get("maps_url") or google.get("url"),
            "google_rating": rating,
            "google_review_count": review_count,
            "analyzed_review_count": stats.get("analyzed_review_count", stats.get("sample_size", 0)) or 0,
            "analyzed_average": stats.get("analyzed_average", stats.get("average_review_rating")),
            "overview_review": place.get("overview_review"),
            "highest_reviews": reviews.get("highest") or [],
            "lowest_reviews": reviews.get("lowest") or [],
            "recent_reviews": reviews.get("recent") or [],
            "google_review_summary": google.get("review_summary") or place.get("google_review_summary"),
            "raw_google_data": place,
            "city": label,
        }

    def ensure_table(self, city: str) -> str:
        slug = city_slug(display_city(city))
        last_error: Exception | None = None
        for attempt in range(4):
            try:
                self.client.rpc("create_city_table", {"city_slug": slug}).execute()
                return f"food_places_{slug}"
            except Exception as exc:
                last_error = exc
                time.sleep(1 + attempt)
        raise RuntimeError(f"create_city_table failed for {slug}: {_redact(str(last_error))}") from last_error

    def reload_schema(self) -> None:
        try:
            self.client.rpc("reload_api_schema", {}).execute()
        except Exception as exc:
            print(f"[WARN] schema reload failed: {_redact(str(exc))}")

    def refresh_view(self) -> None:
        self._call_with_reload(lambda: self.client.rpc("refresh_food_city_view", {}).execute(), "refresh view")
        self.reload_schema()

    def _call_with_reload(self, action, label: str):
        last_error: Exception | None = None
        for attempt in range(5):
            try:
                return action()
            except Exception as exc:
                last_error = exc
                message = str(exc).lower()
                if "schema cache" in message or "could not find" in message or "pgrst" in message:
                    self.reload_schema()
                    time.sleep(2 + attempt)
                    continue
                raise
        raise RuntimeError(f"{label} failed: {_redact(str(last_error))}") from last_error

    def _records(self, places: list[dict[str, Any]], city: str) -> list[dict[str, Any]]:
        label = display_city(city)
        records: list[dict[str, Any]] = []
        seen: set[str] = set()
        for place in places:
            row = self.transform(place, label)
            if not row.get("name") or not row.get("address") or not row.get("google_place_id"):
                continue
            if row["google_place_id"] in seen:
                row["google_place_id"] = "csv:" + hashlib.sha256(row["app_id"].encode("utf-8")).hexdigest()[:32]
            if row["google_place_id"] in seen:
                continue
            seen.add(row["google_place_id"])
            records.append(row)
        return records

    def _upsert(self, table: str, records: list[dict[str, Any]]) -> None:
        for index in range(0, len(records), 200):
            batch = records[index : index + 200]
            self._call_with_reload(
                lambda batch=batch: self.client.table(table).upsert(batch, on_conflict="google_place_id").execute(),
                table,
            )

    def _remember_city(self, city: str, table: str, count: int) -> None:
        label = display_city(city)
        existing = self._call_with_reload(
            lambda: self.client.table("food_city_tables").select("table_name").eq("city", label).limit(1).execute(),
            "food_city_tables",
        )
        current = (existing.data or [{}])[0].get("table_name")
        if not registry_update(current, table):
            print(f"{label} stays on {current}. Wrote {table} and left that registration unchanged.")
            return
        self._call_with_reload(
            lambda: self.client.table("food_city_tables").upsert(
                {
                    "city": label,
                    "table_name": table,
                    "place_count": count,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
                on_conflict="city",
            ).execute(),
            "food_city_tables",
        )

    def upsert_city_csv(self, places: list[dict[str, Any]], city: str) -> dict[str, Any]:
        """Create the city table only when it is missing, then insert or update rows."""
        table = table_name_from_city(city)
        self._call_with_reload(
            lambda: self.client.rpc("ensure_place_table", {"target_table": table}).execute(),
            table,
        )
        records = self._records(places, city)
        if records:
            self._upsert(table, records)
        counted = self._call_with_reload(
            lambda: self.client.table(table).select("id", count="exact", head=True).execute(),
            table,
        )
        total = counted.count if counted.count is not None else len(records)
        self._remember_city(city, table, total)
        return {
            "processed": len(places),
            "uploaded": len(records),
            "failed": len(places) - len(records),
            "table": table,
            "place_count": total,
        }

    def upload(self, places: list[dict[str, Any]], city: str) -> dict[str, int]:
        table = self.ensure_table(city)
        records = self._records(places, city)
        if records:
            self._upsert(table, records)
        self._remember_city(city, table, len(records))
        return {
            "processed": len(places),
            "uploaded": len(records),
            "failed": len(places) - len(records),
        }

    def replace_city(self, places: list[dict[str, Any]], city: str) -> dict[str, int]:
        """Upsert the city and delete rows from that city's table that are not in this batch."""
        result = self.upload(places, city)
        table = city_table_name(city)
        keep = {row["google_place_id"] for row in self._records(places, city)}
        existing: list[str] = []
        start = 0
        while True:
            response = self._call_with_reload(
                lambda start=start: self.client.table(table).select("google_place_id").range(start, start + 999).execute(),
                table,
            )
            batch = response.data or []
            existing.extend(row["google_place_id"] for row in batch)
            if len(batch) < 1000:
                break
            start += 1000
        stale = [place_id for place_id in existing if place_id not in keep]
        for index in range(0, len(stale), 100):
            chunk = stale[index : index + 100]
            self._call_with_reload(
                lambda chunk=chunk: self.client.table(table).delete().in_("google_place_id", chunk).execute(),
                table,
            )
        if stale:
            self._remember_city(city, table, result["uploaded"])
        return result

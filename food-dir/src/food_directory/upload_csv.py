"""Read a flat food-places CSV and upsert one Supabase table per city."""

from __future__ import annotations

import csv
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

from .categories import normalize_category
from .city_table import city_table_name, grouped_city
from .supabase_uploader import SupabaseUploader

LOCALITY_RE = re.compile(r"^(\d{5})\s+(.+)$")


def locality_of(address: str) -> str | None:
    for part in (piece.strip() for piece in address.split(",")):
        match = LOCALITY_RE.match(part)
        if match:
            return match.group(2).strip()
    return None


def _split_list(value: str) -> list[str]:
    return [part.strip() for part in re.split(r"[;,]", value) if part.strip()]


def load_csv_groups(path: Path) -> tuple[dict[str, list[dict[str, Any]]], dict[str, int]]:
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    seen: set[str] = set()
    stats = {"rows": 0, "skipped": 0, "cities": 0}
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        raw_rows = list(reader)
    localities = []
    parsed: list[tuple[dict[str, str], str]] = []
    for row in raw_rows:
        stats["rows"] += 1
        address = (row.get("address") or "").strip()
        name = (row.get("name") or "").strip()
        locality = locality_of(address) if address else None
        if not name or not address or not locality:
            stats["skipped"] += 1
            continue
        localities.append(locality)
        parsed.append((row, locality))
    bases = set(localities)
    for row, locality in parsed:
        city = grouped_city(locality, bases)
        name = (row.get("address") and (row.get("name") or "").strip()) or ""
        address = (row.get("address") or "").strip()
        key = f"{city}|{name}|{address}".lower()
        if key in seen:
            stats["skipped"] += 1
            continue
        seen.add(key)
        maps = (row.get("google_maps_url") or "").strip()
        cid = re.search(r"[?&]cid=(\d+)", maps)
        platforms = _split_list(row.get("delivery_platforms") or "")
        groups[city].append(
            {
                "name": (row.get("name") or "").strip(),
                "category": normalize_category(row.get("category")),
                "cuisine_types": _split_list(row.get("cuisine_types") or ""),
                "address": address,
                "phone": (row.get("phone") or "").strip() or None,
                "email": (row.get("email") or "").strip() or None,
                "website": (row.get("website") or "").strip() or None,
                "overview_review": (row.get("overview_review") or "").strip() or None,
                "delivery": {"available": bool(platforms), "platforms": platforms},
                "offers": [],
                "google": {
                    "place_id": f"cid:{cid.group(1)}" if cid else None,
                    "maps_url": maps or None,
                    "rating": (row.get("google_rating") or "").strip() or None,
                    "review_count": (row.get("review_count") or "").strip() or None,
                },
            }
        )
    stats["cities"] = len(groups)
    return groups, stats


def places_from_csv(path: Path) -> tuple[list[dict[str, Any]], int]:
    """Every data row in the file. The caller chooses the city table."""
    places: list[dict[str, Any]] = []
    skipped = 0
    with path.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            name = (row.get("name") or "").strip()
            address = (row.get("address") or "").strip()
            if not name or not address:
                skipped += 1
                continue
            maps = (row.get("google_maps_url") or "").strip()
            cid = re.search(r"[?&]cid=(\d+)", maps)
            platforms = _split_list(row.get("delivery_platforms") or "")
            places.append(
                {
                    "name": name,
                    "category": normalize_category(row.get("category")),
                    "cuisine_types": _split_list(row.get("cuisine_types") or ""),
                    "address": address,
                    "phone": (row.get("phone") or "").strip() or None,
                    "email": (row.get("email") or "").strip() or None,
                    "website": (row.get("website") or "").strip() or None,
                    "overview_review": (row.get("overview_review") or "").strip() or None,
                    "delivery": {"available": bool(platforms), "platforms": platforms},
                    "offers": [],
                    "google": {
                        "place_id": f"cid:{cid.group(1)}" if cid else None,
                        "maps_url": maps or None,
                        "rating": (row.get("google_rating") or "").strip() or None,
                        "review_count": (row.get("review_count") or "").strip() or None,
                    },
                }
            )
    return places, skipped


def upload_one_city(city: str, path: str) -> dict[str, Any]:
    source = Path(path)
    if not source.exists():
        raise FileNotFoundError(f"CSV not found: {source}")
    places, skipped = places_from_csv(source)
    uploader = SupabaseUploader()
    result = uploader.upsert_city_csv(places, city)
    uploader.refresh_view()
    result["skipped"] = skipped
    print(f"Table {result['table']}: uploaded {result['uploaded']}, {result['place_count']} rows in the table, {skipped} skipped.")
    return result


def upload_csv_file(path: str) -> dict[str, int]:
    source = Path(path)
    if not source.exists():
        raise FileNotFoundError(f"CSV not found: {source}")
    groups, stats = load_csv_groups(source)
    uploader = SupabaseUploader()
    for city in sorted(groups):
        uploader.ensure_table(city)
    uploader.reload_schema()
    uploaded = 0
    for city in sorted(groups):
        result = uploader.replace_city(groups[city], city)
        uploaded += result["uploaded"]
        print(f"{city}: {result['uploaded']}")
    desired = {city_table_name(city) for city in groups}
    listed = uploader.client.table("food_city_tables").select("table_name").execute()
    for row in listed.data or []:
        table_name = row["table_name"]
        if table_name in desired or not table_name.startswith("food_places_"):
            continue
        uploader.client.rpc("drop_city_table", {"city_slug": table_name.removeprefix("food_places_")}).execute()
        print(f"Removed {table_name}")
    uploader.refresh_view()
    summary = {
        "rows": stats["rows"],
        "cities": stats["cities"],
        "uploaded": uploaded,
        "skipped": stats["skipped"],
    }
    print(
        f"Uploaded {summary['uploaded']} places into {summary['cities']} city tables "
        f"({summary['skipped']} skipped, {summary['rows']} CSV rows)."
    )
    return summary

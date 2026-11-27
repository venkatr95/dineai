from __future__ import annotations

import argparse
import os
from datetime import datetime, timedelta, timezone
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

from .config import Settings
from .enrichment import CompositeEnricher, WebsiteEnricher
from .extractor import FoodDirectoryExtractor
from .google_places import GooglePlacesClient
from .categories import DEFAULT_CATEGORIES
from .supabase_uploader import SupabaseUploader


class SupabaseRefreshJob:
    """Discover new/changed Google Places for configured cities."""

    def __init__(self, supabase: Client, uploader: SupabaseUploader, days: int = 60):
        self.supabase = supabase
        self.uploader = uploader
        self.days = days

    def last_successful_scan(self, city: str) -> datetime | None:
        response = (
            self.supabase.table("food_scan_runs")
            .select("completed_at")
            .eq("city", city)
            .eq("status", "completed")
            .order("completed_at", desc=True)
            .limit(1)
            .execute()
        )
        if not response.data:
            return None
        value = response.data[0]["completed_at"]
        return datetime.fromisoformat(value.replace("Z", "+00:00"))

    def should_run(self, city: str, force: bool = False) -> bool:
        if force:
            return True
        last = self.last_successful_scan(city)
        if last is None:
            return True
        return datetime.now(timezone.utc) - last >= timedelta(days=self.days)

    def existing_place_ids(self, city: str) -> set[str]:
        table = self.uploader.ensure_table(city)
        found: set[str] = set()
        start = 0
        while True:
            response = (
                self.supabase.table(table)
                .select("google_place_id")
                .range(start, start + 999)
                .execute()
            )
            batch = response.data or []
            found.update(row["google_place_id"] for row in batch)
            if len(batch) < 1000:
                break
            start += 1000
        return found

    def start_run(self, city: str, categories: list[str]) -> str:
        response = (
            self.supabase.table("food_scan_runs")
            .insert({
                "city": city,
                "status": "running",
                "categories": categories,
                "started_at": datetime.now(timezone.utc).isoformat(),
            })
            .execute()
        )
        return response.data[0]["id"]

    def finish_run(
        self,
        run_id: str,
        status: str,
        stats: dict[str, Any],
        error: str | None = None,
    ) -> None:
        self.supabase.table("food_scan_runs").update({
            "status": status,
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "places_discovered": stats.get("discovered", 0),
            "new_places": stats.get("new", 0),
            "updated_places": stats.get("updated", 0),
            "failed_places": stats.get("failed", 0),
            "error": error,
        }).eq("id", run_id).execute()

    def run_city(
        self,
        city: str,
        extractor: FoodDirectoryExtractor,
        categories: list[str],
        force: bool = False,
    ) -> dict[str, Any]:
        if not self.should_run(city, force=force):
            return {
                "city": city,
                "status": "skipped",
                "reason": f"last successful scan is less than {self.days} days old",
            }

        existing = self.existing_place_ids(city)
        run_id = self.start_run(city, categories)

        try:
            places = extractor.extract(city, categories)
            discovered_ids = {place.google.place_id for place in places}
            new_ids = discovered_ids - existing
            updated_ids = discovered_ids & existing

            uploaded = 0
            failed = 0
            try:
                result = self.uploader.upload(
                    [place.model_dump(mode="json") for place in places],
                    city,
                )
                uploaded = result["uploaded"]
                failed = result["failed"]
            except Exception as exc:
                failed = len(places)
                print(f"[ERROR] {city}: {exc}")

            stats = {
                "discovered": len(discovered_ids),
                "new": len(new_ids),
                "updated": len(updated_ids),
                "failed": failed,
            }
            self.finish_run(run_id, "completed", stats)
            return {"city": city, "status": "completed", **stats}
        except Exception as exc:
            self.finish_run(run_id, "failed", {}, str(exc))
            raise


def build_job() -> tuple[SupabaseRefreshJob, FoodDirectoryExtractor]:
    load_dotenv()
    settings = Settings.from_env()
    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")

    supabase = create_client(url, key)
    uploader = SupabaseUploader(url, key)
    enricher = CompositeEnricher([WebsiteEnricher()])
    google = GooglePlacesClient(settings)
    extractor = FoodDirectoryExtractor(google, enricher, settings)
    return SupabaseRefreshJob(supabase, uploader, 60), extractor


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh food directory places in Supabase")
    parser.add_argument("--city", action="append", help="City to scan; repeat for multiple cities")
    parser.add_argument("--cities", help="Comma-separated cities")
    parser.add_argument("--categories", default=DEFAULT_CATEGORIES)
    parser.add_argument("--force", action="store_true", help="Ignore the 60-day freshness guard")
    args = parser.parse_args()

    cities = list(args.city or [])
    if args.cities:
        cities.extend(x.strip() for x in args.cities.split(",") if x.strip())
    if not cities:
        cities = [x.strip() for x in os.getenv("FOOD_DIRECTORY_CITIES", "").split(",") if x.strip()]
    if not cities:
        raise SystemExit("No cities configured. Use --city, --cities, or FOOD_DIRECTORY_CITIES.")

    categories = [x.strip() for x in args.categories.split(",") if x.strip()]
    job, extractor = build_job()

    try:
        for city in cities:
            result = job.run_city(city, extractor, categories, force=args.force)
            print(result)
    finally:
        job.supabase.postgrest.session.close()
        extractor.google.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

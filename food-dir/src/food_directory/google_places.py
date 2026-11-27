from __future__ import annotations

from datetime import datetime
from typing import Any
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

from .config import Settings
from .models import GoogleInfo, Review


BASE_URL = "https://places.googleapis.com/v1"

SEARCH_FIELDS = ",".join([
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.primaryType",
    "places.types",
    "places.googleMapsUri",
    "places.rating",
    "places.userRatingCount",
])

DETAIL_FIELDS = ",".join([
    "id",
    "displayName",
    "formattedAddress",
    "internationalPhoneNumber",
    "nationalPhoneNumber",
    "websiteUri",
    "googleMapsUri",
    "types",
    "primaryType",
    "rating",
    "userRatingCount",
    "reviews",
    "reviewSummary",
    "delivery",
])


class GooglePlacesError(RuntimeError):
    pass


class GooglePlacesClient:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.client = httpx.Client(
            timeout=settings.timeout_seconds,
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": settings.google_api_key,
            },
        )

    def close(self) -> None:
        self.client.close()

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.close()

    @retry(
        stop=stop_after_attempt(4),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=8),
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
        reraise=True,
    )
    def _request(self, method: str, url: str, **kwargs) -> httpx.Response:
        response = self.client.request(method, url, **kwargs)
        if response.status_code >= 500:
            response.raise_for_status()
        return response

    def search_text(self, city: str, query: str, max_results: int = 60) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        token = None
        page_count = 0

        while len(results) < max_results and page_count < 3:
            body: dict[str, Any] = {
                "textQuery": f"{query} in {city} within 40 km",
                "languageCode": self.settings.language,
                "regionCode": self.settings.country,
                "pageSize": min(20, max_results - len(results)),
            }
            if token:
                body["pageToken"] = token

            response = self._request(
                "POST",
                f"{BASE_URL}/places:searchText",
                json=body,
                headers={"X-Goog-FieldMask": SEARCH_FIELDS + ",nextPageToken"},
            )
            if response.is_error:
                raise GooglePlacesError(f"Text Search failed: {response.status_code}: {response.text}")
            data = response.json()
            results.extend(data.get("places", []))
            token = data.get("nextPageToken")
            page_count += 1
            if not token:
                break
        return results[:max_results]

    def details(self, place_id: str) -> dict[str, Any]:
        response = self._request(
            "GET",
            f"{BASE_URL}/places/{place_id}",
            headers={"X-Goog-FieldMask": DETAIL_FIELDS},
        )
        if response.is_error:
            raise GooglePlacesError(f"Place Details failed: {response.status_code}: {response.text}")
        return response.json()

    @staticmethod
    def parse_review(raw: dict[str, Any]) -> Review | None:
        rating = raw.get("rating")
        if rating is None:
            return None
        author = (raw.get("authorAttribution") or {}).get("displayName")
        text_obj = raw.get("text") or raw.get("originalText") or {}
        text = text_obj.get("text", "")
        published = raw.get("publishTime")
        dt = None
        if published:
            try:
                dt = datetime.fromisoformat(published.replace("Z", "+00:00"))
            except ValueError:
                pass
        return Review(
            rating=float(rating),
            text=text.strip(),
            author=author,
            published_at=dt,
            relative_time=raw.get("relativePublishTimeDescription"),
            google_maps_url=raw.get("googleMapsUri"),
        )

    def extract_reviews(self, details: dict[str, Any]) -> list[Review]:
        reviews: list[Review] = []
        for raw in details.get("reviews", []) or []:
            review = self.parse_review(raw)
            if review:
                reviews.append(review)
        return reviews

    @staticmethod
    def google_info(details: dict[str, Any]) -> GoogleInfo:
        summary = details.get("reviewSummary") or {}
        summary_text = (summary.get("text") or {}).get("text")
        return GoogleInfo(
            place_id=details.get("id", "").removeprefix("places/"),
            maps_url=details.get("googleMapsUri"),
            reviews_url=details.get("reviewsUri") or summary.get("reviewsUri"),
            rating=details.get("rating"),
            review_count=details.get("userRatingCount"),
            review_summary=summary_text,
        )

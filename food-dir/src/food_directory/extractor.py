from __future__ import annotations

import time
from .config import Settings
from .enrichment import Enricher
from .google_places import GooglePlacesClient
from .categories import CATEGORIES
from .models import Place, Delivery, Source
from .reviews import select_reviews, overview_review

CUISINES = {
    "italian_restaurant": "Italian", "pizza_restaurant": "Pizza", "indian_restaurant": "Indian",
    "chinese_restaurant": "Chinese", "japanese_restaurant": "Japanese", "thai_restaurant": "Thai",
    "mexican_restaurant": "Mexican", "french_restaurant": "French", "greek_restaurant": "Greek",
    "korean_restaurant": "Korean", "turkish_restaurant": "Turkish", "vietnamese_restaurant": "Vietnamese",
    "mediterranean_restaurant": "Mediterranean", "seafood_restaurant": "Seafood", "steak_house": "Steakhouse",
    "vegan_restaurant": "Vegan", "vegetarian_restaurant": "Vegetarian", "hamburger_restaurant": "Burgers",
    "sushi_restaurant": "Sushi", "bakery": "Bakery", "cafe": "Cafe",
}


class FoodDirectoryExtractor:
    def __init__(self, google: GooglePlacesClient, enricher: Enricher, settings: Settings):
        self.google = google
        self.enricher = enricher
        self.settings = settings

    def extract(self, city: str, categories: list[str] | None = None) -> list[Place]:
        categories = categories or list(CATEGORIES)
        found: dict[str, Place] = {}
        for category in categories:
            if category not in CATEGORIES:
                raise ValueError(f"Unknown category: {category}")
            for query in CATEGORIES[category]:
                for hit in self.google.search_text(city, query, self.settings.max_results_per_query):
                    place_id = hit.get("id", "").removeprefix("places/")
                    if not place_id or place_id in found:
                        continue
                    details = self.google.details(place_id)
                    raw_types = details.get("types", []) or []
                    cuisines = sorted({CUISINES[t] for t in raw_types if t in CUISINES})
                    reviews = self.google.extract_reviews(details)
                    selected = select_reviews(reviews)
                    g = self.google.google_info(details)
                    summary, avg = overview_review(reviews, g.review_summary)
                    delivery_value = details.get("delivery")
                    delivery_available = delivery_value if isinstance(delivery_value, bool) else None
                    place = Place(
                        name=(details.get("displayName") or {}).get("text", "").strip(),
                        category=category,
                        cuisine_types=cuisines,
                        address=details.get("formattedAddress"),
                        phone=details.get("internationalPhoneNumber") or details.get("nationalPhoneNumber"),
                        website=details.get("websiteUri"),
                        delivery=Delivery(available=delivery_available),
                        google=g,
                        reviews=selected,
                        review_stats={"analyzed_review_count": len(reviews), "analyzed_average": avg},
                        overview_review=summary,
                        sources=[Source(name="Google Places", url=g.maps_url)],
                    )
                    place = self.enricher.enrich(place)
                    found[place_id] = place
                    time.sleep(self.settings.delay_seconds)
        return list(found.values())

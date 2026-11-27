"""Place kinds shared with the DineAI tabs.

Keep these ids aligned with PLACE_CATEGORIES in packages/config/src/index.ts.
"""

from __future__ import annotations

PLACE_CATEGORIES: list[tuple[str, str]] = [
    ("restaurant", "Restaurants"),
    ("cafe", "Cafes"),
    ("bar", "Bars"),
    ("bakery", "Bakeries"),
    ("eats", "Eats"),
    ("buffet", "Buffets"),
    ("breakfast", "Breakfast"),
]

CATEGORIES = {
    "restaurant": ["restaurants", "restaurants with delivery"],
    "cafe": ["cafes", "coffee shops"],
    "bar": ["bars", "pubs", "cocktail bars"],
    "bakery": ["bakeries", "pastry shops"],
    "eats": ["best eats", "local eats", "food places"],
    "buffet": ["buffet restaurants", "all you can eat restaurants", "buffet offers"],
    "breakfast": ["breakfast places", "breakfast restaurants", "brunch restaurants"],
}

DEFAULT_CATEGORIES = ",".join(category_id for category_id, _label in PLACE_CATEGORIES)
PAGE_SIZES = (10, 20, 30, 50, 100)
KNOWN = {category_id for category_id, _label in PLACE_CATEGORIES}

ALIASES = {
    "restaurants": "restaurant",
    "cafe": "cafe",
    "cafes": "cafe",
    "café": "cafe",
    "cafés": "cafe",
    "coffee": "cafe",
    "coffee shop": "cafe",
    "coffee shops": "cafe",
    "bar": "bar",
    "bars": "bar",
    "pub": "bar",
    "pubs": "bar",
    "cocktail bar": "bar",
    "cocktail bars": "bar",
    "bakery": "bakery",
    "bakeries": "bakery",
    "pastry shop": "bakery",
    "pastry shops": "bakery",
    "eats": "eats",
    "buffet": "buffet",
    "buffets": "buffet",
    "breakfast": "breakfast",
    "brunch": "breakfast",
}


def normalize_category(value: str | None) -> str:
    raw = " ".join((value or "").strip().lower().replace("_", " ").replace("-", " ").split())
    if not raw:
        return "restaurant"
    if raw in ALIASES:
        return ALIASES[raw]
    if raw in KNOWN:
        return raw
    slug = raw.replace(" ", "-")
    if slug in KNOWN:
        return slug
    return slug


def paginate(items: list, page: int, page_size: int) -> dict:
    size = page_size if page_size in PAGE_SIZES else 10
    total = len(items)
    pages = max(1, (total + size - 1) // size)
    current = min(pages, max(1, page))
    start = (current - 1) * size
    end = min(total, start + size)
    return {
        "page": current,
        "page_size": size,
        "pages": pages,
        "total": total,
        "start": start,
        "end": end,
        "items": items[start:end],
    }

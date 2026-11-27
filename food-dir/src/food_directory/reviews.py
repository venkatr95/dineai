from __future__ import annotations

import re
from collections import Counter
from .models import Review


def _dedupe(reviews: list[Review]) -> list[Review]:
    seen = set()
    result = []
    for r in reviews:
        key = (r.author, r.published_at.isoformat() if r.published_at else None, r.text)
        if key in seen:
            continue
        seen.add(key)
        result.append(r)
    return result


def select_reviews(reviews: list[Review]) -> dict[str, list[Review]]:
    reviews = _dedupe(reviews)
    highest = sorted(reviews, key=lambda r: (-r.rating, -(r.published_at.timestamp() if r.published_at else 0)))[:3]
    lowest = sorted(reviews, key=lambda r: (r.rating, -(r.published_at.timestamp() if r.published_at else 0)))[:3]
    recent = sorted(reviews, key=lambda r: r.published_at.timestamp() if r.published_at else 0, reverse=True)[:3]
    return {"highest": highest, "lowest": lowest, "recent": recent}


def _topics(texts: list[str]) -> list[str]:
    rules = {
        "food": r"\b(food|dish|meal|taste|flavou?r|menu|portion)\b",
        "service": r"\b(service|staff|waiter|waitress|server)\b",
        "atmosphere": r"\b(atmosphere|ambience|ambiance|vibe|decor)\b",
        "price/value": r"\b(price|expensive|cheap|value|cost)\b",
        "coffee": r"\b(coffee|espresso|latte|cappuccino)\b",
        "breakfast/brunch": r"\b(breakfast|brunch)\b",
        "delivery": r"\b(delivery|deliver|takeaway|takeout)\b",
    }
    joined = " ".join(texts).lower()
    return [name for name, pattern in rules.items() if re.search(pattern, joined)]


def overview_review(reviews: list[Review], google_summary: str | None) -> tuple[str | None, float | None]:
    if not reviews:
        return google_summary, None
    average = round(sum(r.rating for r in reviews) / len(reviews), 2)
    positive = [r.text for r in reviews if r.rating >= 4 and r.text]
    negative = [r.text for r in reviews if r.rating <= 2 and r.text]
    neutral = [r.text for r in reviews if r.rating == 3 and r.text]
    parts = [f"Available review sample average: {average:.1f}/5."]
    topics = _topics([r.text for r in reviews if r.text])
    if topics:
        parts.append("Common themes include " + ", ".join(topics) + ".")
    if positive:
        parts.append(f"{len(positive)} of the analyzed reviews are strongly positive.")
    if neutral:
        parts.append(f"{len(neutral)} analyzed reviews are mixed or neutral.")
    if negative:
        parts.append(f"{len(negative)} analyzed reviews are strongly critical.")
    if google_summary:
        parts.append("Google's review summary: " + google_summary)
    return " ".join(parts), average

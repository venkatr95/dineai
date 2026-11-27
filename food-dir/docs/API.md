# Data contract

## Place

`category` is one of `restaurant`, `cafe`, `bar`, `bakery`, `eats`, `buffet`, `breakfast`. DineAI shows those as tabs.

```json
{
  "name": "Example",
  "category": "restaurant",
  "cuisine_types": ["Italian", "Pizza"],
  "address": "...",
  "phone": "...",
  "email": null,
  "website": "...",
  "delivery": {
    "available": true,
    "platforms": ["Wolt"],
    "evidence": []
  },
  "offers": [],
  "google": {
    "place_id": "...",
    "maps_url": "...",
    "reviews_url": "...",
    "rating": 4.6,
    "review_count": 2836,
    "review_summary": "..."
  },
  "reviews": {
    "highest": [],
    "lowest": [],
    "recent": []
  },
  "review_stats": {
    "analyzed_review_count": 5,
    "analyzed_average": 4.4
  },
  "overview_review": "...",
  "sources": []
}
```

## Review ranking

- `highest`: descending rating, then newest publish time; first 3.
- `lowest`: ascending rating, then newest publish time; first 3.
- `recent`: descending publish time; first 3.
- duplicates are allowed across these buckets because each answers a different question.

## Empty values

Use `null` for unavailable scalar values and `[]` for unavailable collections. Never synthesize email addresses, delivery providers or reviews.

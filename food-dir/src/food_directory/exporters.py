from __future__ import annotations
import csv
import json
import sqlite3
from pathlib import Path
from .models import Place


def write_json(places: list[Place], path: str) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps([p.model_dump(mode="json") for p in places], ensure_ascii=False, indent=2), encoding="utf-8")


def write_csv(places: list[Place], path: str) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    fields = ["name", "category", "cuisine_types", "address", "phone", "email", "website", "delivery_platforms", "google_rating", "review_count", "overview_review", "google_maps_url", "reviews_url"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for p in places:
            writer.writerow({
                "name": p.name, "category": p.category, "cuisine_types": "; ".join(p.cuisine_types),
                "address": p.address or "", "phone": p.phone or "", "email": p.email or "", "website": p.website or "",
                "delivery_platforms": "; ".join(p.delivery.platforms), "google_rating": p.google.rating or "",
                "review_count": p.google.review_count or "", "overview_review": p.overview_review or "",
                "google_maps_url": p.google.maps_url or "", "reviews_url": p.google.reviews_url or "",
            })


def write_sqlite(places: list[Place], path: str) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS places (place_id TEXT PRIMARY KEY, name TEXT, category TEXT, cuisine_types TEXT, address TEXT, phone TEXT, email TEXT, website TEXT, delivery_platforms TEXT, google_rating REAL, review_count INTEGER, overview_review TEXT, payload_json TEXT NOT NULL)")
        for p in places:
            payload = json.dumps(p.model_dump(mode="json"), ensure_ascii=False)
            db.execute("INSERT OR REPLACE INTO places VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (
                p.google.place_id, p.name, p.category, ", ".join(p.cuisine_types), p.address, p.phone, p.email, p.website,
                ", ".join(p.delivery.platforms), p.google.rating, p.google.review_count, p.overview_review, payload,
            ))

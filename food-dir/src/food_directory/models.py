from __future__ import annotations

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class Review(BaseModel):
    rating: float
    text: str = ""
    author: Optional[str] = None
    published_at: Optional[datetime] = None
    relative_time: Optional[str] = None
    google_maps_url: Optional[str] = None


class Delivery(BaseModel):
    available: Optional[bool] = None
    platforms: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)


class Offer(BaseModel):
    title: str
    description: Optional[str] = None
    url: Optional[str] = None
    source: Optional[str] = None


class GoogleInfo(BaseModel):
    place_id: str
    maps_url: Optional[str] = None
    reviews_url: Optional[str] = None
    rating: Optional[float] = None
    review_count: Optional[int] = None
    review_summary: Optional[str] = None


class ReviewStats(BaseModel):
    analyzed_review_count: int = 0
    analyzed_average: Optional[float] = None


class Source(BaseModel):
    name: str
    url: Optional[str] = None


class Place(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str
    category: str
    cuisine_types: list[str] = Field(default_factory=list)
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    delivery: Delivery = Field(default_factory=Delivery)
    offers: list[Offer] = Field(default_factory=list)
    google: GoogleInfo
    reviews: dict[str, list[Review]] = Field(default_factory=lambda: {"highest": [], "lowest": [], "recent": []})
    review_stats: ReviewStats = Field(default_factory=ReviewStats)
    overview_review: Optional[str] = None
    sources: list[Source] = Field(default_factory=list)

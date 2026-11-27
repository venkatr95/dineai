from __future__ import annotations

import os
from dataclasses import dataclass
from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    google_api_key: str
    language: str = "en"
    country: str = "DE"
    max_results_per_query: int = 60
    delay_seconds: float = 0.10
    timeout_seconds: float = 30.0

    @classmethod
    def from_env(cls) -> "Settings":
        load_dotenv()
        key = os.getenv("GOOGLE_MAPS_API_KEY", "").strip()
        if not key:
            raise ValueError("GOOGLE_MAPS_API_KEY is required")
        return cls(
            google_api_key=key,
            language=os.getenv("FOOD_DIRECTORY_LANGUAGE", "en"),
            country=os.getenv("FOOD_DIRECTORY_COUNTRY", "DE"),
            max_results_per_query=int(os.getenv("FOOD_DIRECTORY_MAX_RESULTS_PER_QUERY", "60")),
            delay_seconds=float(os.getenv("FOOD_DIRECTORY_DELAY_SECONDS", "0.10")),
            timeout_seconds=float(os.getenv("FOOD_DIRECTORY_TIMEOUT_SECONDS", "30")),
        )

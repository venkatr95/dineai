from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
import re
from urllib.parse import urljoin, urlparse
import httpx
from bs4 import BeautifulSoup

from .models import Place, Offer

PLATFORMS = {
    "wolt": "Wolt",
    "lieferando": "Lieferando",
    "ubereats": "Uber Eats",
    "uber eats": "Uber Eats",
    "deliveroo": "Deliveroo",
    "foodora": "Foodora",
    "doordash": "DoorDash",
    "just eat": "Just Eat",
    "glovo": "Glovo",
}


class Enricher(ABC):
    @abstractmethod
    def enrich(self, place: Place) -> Place:
        raise NotImplementedError


@dataclass
class WebsiteEnricher(Enricher):
    timeout: float = 15

    def enrich(self, place: Place) -> Place:
        if not place.website:
            return place
        try:
            r = httpx.get(place.website, timeout=self.timeout, follow_redirects=True, headers={"User-Agent": "FoodDirectory/0.1"})
            r.raise_for_status()
        except httpx.HTTPError:
            return place

        soup = BeautifulSoup(r.text, "html.parser")
        text = soup.get_text(" ", strip=True).lower()
        links = [(a.get_text(" ", strip=True), urljoin(str(r.url), a.get("href", ""))) for a in soup.find_all("a", href=True)]

        for key, name in PLATFORMS.items():
            if key in text or any(key in href.lower() for _, href in links):
                if name not in place.delivery.platforms:
                    place.delivery.platforms.append(name)
                    place.delivery.evidence.append(str(r.url))

        if place.delivery.available is None and place.delivery.platforms:
            place.delivery.available = True

        if not place.email:
            for href in soup.select('a[href^="mailto:"]'):
                email = href.get("href", "")[7:].split("?", 1)[0].strip()
                if re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                    place.email = email.lower()
                    break

        # Conservative offer detection: only record explicit offer/deal pages/links.
        for label, href in links:
            blob = f"{label} {href}".lower()
            if any(word in blob for word in ("offer", "offers", "deal", "deals", "special", "buffet")):
                if href.startswith("http"):
                    place.offers.append(Offer(title=label or "Offer", url=href, source="business website"))
        return place


@dataclass
class CompositeEnricher(Enricher):
    enrichers: list[Enricher]

    def enrich(self, place: Place) -> Place:
        for enricher in self.enrichers:
            place = enricher.enrich(place)
        place.delivery.platforms = sorted(set(place.delivery.platforms))
        # Deduplicate offers by URL.
        seen = set()
        offers = []
        for offer in place.offers:
            key = offer.url or offer.title
            if key not in seen:
                seen.add(key)
                offers.append(offer)
        place.offers = offers
        return place

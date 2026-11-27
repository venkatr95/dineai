"""City table names and stable place ids.

Keep this in sync with apps/web/src/server/food-city.ts.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata

MUNICH_RE = re.compile(r"^(munchen|munich)\b")
SLUG_RE = re.compile(r"^[a-z][a-z0-9_]{0,31}$")


def fold_text(value: str) -> str:
    text = value.strip().replace("ß", "ss").replace("ẞ", "ss")
    normalized = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return stripped.lower()


def is_munich_locality(locality: str) -> bool:
    return bool(re.match(r"^(münchen|munchen|munich)\b", locality.strip(), flags=re.IGNORECASE))


def city_slug(label: str) -> str:
    folded = fold_text(label)
    if MUNICH_RE.match(folded):
        return "munich"
    slug = re.sub(r"[^a-z0-9]+", "_", folded).strip("_")[:32].strip("_")
    if not slug:
        raise ValueError("empty city slug")
    if not slug[0].isalpha():
        slug = f"c_{slug}"[:32]
    if not SLUG_RE.match(slug):
        raise ValueError(f"invalid city slug: {slug}")
    return slug


def display_city(label: str) -> str:
    if is_munich_locality(label):
        return "Munich"
    return label.strip()


def city_table_name(label: str) -> str:
    return f"food_places_{city_slug(display_city(label))}"


def table_name_from_city(city: str) -> str:
    """The city argument is the table name, folded into a safe SQL identifier.

    Munich, München, and München-Maxvorstadt all use the table `munich`.
    """
    return city_slug(display_city(city))


def registry_update(existing_table: str | None, target_table: str) -> bool:
    """Keep a city on its current table when this script would point it elsewhere."""
    return not existing_table or existing_table == target_table


def app_id_for(city: str, name: str, address: str) -> str:
    key = f"{city_slug(city)}:{name}|{address}".lower()
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:32]
    return f"{digest[:8]}-{digest[8:12]}-4{digest[13:16]}-a{digest[17:20]}-{digest[20:32]}"


def place_slug(name: str, app_id: str) -> str:
    base = unicodedata.normalize("NFKD", name)
    base = "".join(ch for ch in base if not unicodedata.combining(ch)).lower()
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:48]
    return f"{base or 'place'}-{app_id[:8]}"


def grouped_city(locality: str, bases: set[str]) -> str:
    """Roll City-District into City when that city is its own locality. München* is Munich."""
    if is_munich_locality(locality):
        return "Munich"
    best = ""
    for base in bases:
        if base == locality:
            continue
        if locality.startswith(base + "-") or locality.startswith(base + " "):
            if len(base) > len(best):
                best = base
    if not best:
        return locality.strip()
    if is_munich_locality(best):
        return "Munich"
    return best

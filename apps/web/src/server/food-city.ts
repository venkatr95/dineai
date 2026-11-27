import { createHash } from "node:crypto";

export const CATALOG_STAMP = "2026-10-11T00:00:00.000Z";

const TABLE_NAME = /^food_places_[a-z][a-z0-9_]{0,31}$/;

/** Approximate district centers so Munich map pins sit in the right part of the city. */
const PLZ: Record<string, { latitude: number; longitude: number }> = {
  "80331": { latitude: 48.137, longitude: 11.575 },
  "80333": { latitude: 48.151, longitude: 11.568 },
  "80335": { latitude: 48.14, longitude: 11.558 },
  "80336": { latitude: 48.132, longitude: 11.558 },
  "80337": { latitude: 48.128, longitude: 11.558 },
  "80339": { latitude: 48.138, longitude: 11.538 },
  "80469": { latitude: 48.128, longitude: 11.575 },
  "80538": { latitude: 48.142, longitude: 11.59 },
  "80539": { latitude: 48.148, longitude: 11.59 },
  "80634": { latitude: 48.152, longitude: 11.538 },
  "80636": { latitude: 48.158, longitude: 11.53 },
  "80637": { latitude: 48.155, longitude: 11.51 },
  "80638": { latitude: 48.16, longitude: 11.5 },
  "80639": { latitude: 48.145, longitude: 11.5 },
  "80796": { latitude: 48.165, longitude: 11.568 },
  "80797": { latitude: 48.16, longitude: 11.56 },
  "80798": { latitude: 48.155, longitude: 11.568 },
  "80799": { latitude: 48.158, longitude: 11.58 },
  "80801": { latitude: 48.165, longitude: 11.585 },
  "80802": { latitude: 48.162, longitude: 11.59 },
  "80803": { latitude: 48.17, longitude: 11.585 },
  "80804": { latitude: 48.175, longitude: 11.585 },
  "80805": { latitude: 48.175, longitude: 11.6 },
  "80807": { latitude: 48.185, longitude: 11.57 },
  "80809": { latitude: 48.19, longitude: 11.56 },
  "80933": { latitude: 48.185, longitude: 11.52 },
  "80935": { latitude: 48.2, longitude: 11.54 },
  "80937": { latitude: 48.205, longitude: 11.57 },
  "80939": { latitude: 48.195, longitude: 11.61 },
  "80992": { latitude: 48.18, longitude: 11.51 },
  "80993": { latitude: 48.185, longitude: 11.49 },
  "80995": { latitude: 48.19, longitude: 11.47 },
  "80997": { latitude: 48.195, longitude: 11.45 },
  "80999": { latitude: 48.18, longitude: 11.42 },
  "81241": { latitude: 48.148, longitude: 11.46 },
  "81243": { latitude: 48.155, longitude: 11.45 },
  "81245": { latitude: 48.15, longitude: 11.43 },
  "81247": { latitude: 48.16, longitude: 11.42 },
  "81249": { latitude: 48.165, longitude: 11.4 },
  "81369": { latitude: 48.118, longitude: 11.54 },
  "81371": { latitude: 48.115, longitude: 11.555 },
  "81373": { latitude: 48.118, longitude: 11.53 },
  "81375": { latitude: 48.11, longitude: 11.52 },
  "81377": { latitude: 48.1, longitude: 11.51 },
  "81379": { latitude: 48.095, longitude: 11.545 },
  "81475": { latitude: 48.09, longitude: 11.5 },
  "81476": { latitude: 48.085, longitude: 11.52 },
  "81477": { latitude: 48.09, longitude: 11.49 },
  "81479": { latitude: 48.08, longitude: 11.52 },
  "81539": { latitude: 48.12, longitude: 11.59 },
  "81541": { latitude: 48.122, longitude: 11.585 },
  "81543": { latitude: 48.115, longitude: 11.58 },
  "81545": { latitude: 48.105, longitude: 11.58 },
  "81547": { latitude: 48.1, longitude: 11.575 },
  "81549": { latitude: 48.095, longitude: 11.59 },
  "81667": { latitude: 48.13, longitude: 11.595 },
  "81669": { latitude: 48.125, longitude: 11.6 },
  "81671": { latitude: 48.125, longitude: 11.62 },
  "81673": { latitude: 48.12, longitude: 11.63 },
  "81675": { latitude: 48.14, longitude: 11.61 },
  "81677": { latitude: 48.145, longitude: 11.63 },
  "81679": { latitude: 48.15, longitude: 11.62 },
  "81735": { latitude: 48.115, longitude: 11.62 },
  "81737": { latitude: 48.11, longitude: 11.64 },
  "81739": { latitude: 48.1, longitude: 11.65 },
  "81825": { latitude: 48.115, longitude: 11.67 },
  "81827": { latitude: 48.12, longitude: 11.69 },
  "81829": { latitude: 48.13, longitude: 11.7 },
  "81925": { latitude: 48.155, longitude: 11.63 },
  "81927": { latitude: 48.16, longitude: 11.65 },
  "81929": { latitude: 48.165, longitude: 11.67 },
};

const CITY_CENTERS: Record<string, { latitude: number; longitude: number }> = {
  berlin: { latitude: 52.52, longitude: 13.405 },
  hamburg: { latitude: 53.551, longitude: 9.994 },
  koln: { latitude: 50.9375, longitude: 6.9603 },
  leipzig: { latitude: 51.3397, longitude: 12.3731 },
  stuttgart: { latitude: 48.7758, longitude: 9.1829 },
  dusseldorf: { latitude: 51.2277, longitude: 6.7735 },
  dortmund: { latitude: 51.5136, longitude: 7.4653 },
  frankfurt: { latitude: 50.1109, longitude: 8.6821 },
  frankfurt_am_main: { latitude: 50.1109, longitude: 8.6821 },
  munich: { latitude: 48.13715, longitude: 11.57612 },
};

const CUISINE_IDS: Record<string, string> = {
  italian: "italian",
  pizza: "italian",
  japanese: "japanese",
  sushi: "japanese",
  french: "french",
  spanish: "spanish",
  tapas: "spanish",
  steak: "steak",
  grill: "steak",
  mexican: "mexican",
  vegetarian: "vegetarian",
  vegan: "vegetarian",
  indian: "indian",
  bavarian: "bavarian",
  german: "bavarian",
  asian: "asian",
  chinese: "asian",
  thai: "asian",
  vietnamese: "asian",
  korean: "asian",
  seafood: "seafood",
  fish: "seafood",
  "wine bar": "wine-bar",
  wine: "wine-bar",
};

export function foldCity(value: string): string {
  return value
    .trim()
    .replace(/ß/g, "ss")
    .replace(/ẞ/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** The address locality is München, including districts such as München-Maxvorstadt. */
export function isMunichLocality(locality: string): boolean {
  return /^(münchen|munchen|munich)\b/i.test(locality.trim());
}

/** Table suffix. München and München-Maxvorstadt both use `munich`. Keep this in sync with food-dir `city_slug`. */
export function citySlug(label: string): string {
  const folded = foldCity(label);
  if (/^(munchen|munich)\b/.test(folded)) return "munich";
  let slug = folded.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
  if (!slug) throw new Error("empty city slug");
  if (!/^[a-z]/.test(slug)) slug = `c_${slug}`.slice(0, 32);
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(slug)) throw new Error("invalid city slug");
  return slug;
}

export function cityTableName(label: string): string {
  const table = `food_places_${citySlug(label)}`;
  if (!TABLE_NAME.test(table)) throw new Error("invalid city table");
  return table;
}

export function displayCity(label: string): string {
  return isMunichLocality(label) ? "Munich" : label.trim();
}

export function foodPlaceId(city: string, name: string, address: string): string {
  const key = `${citySlug(city)}:${name}|${address}`.toLowerCase();
  const hex = createHash("sha256").update(key).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function foodPlaceSlug(name: string, id: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `${base || "place"}-${id.slice(0, 8)}`;
}

export function localityOf(address: string): { plz: string; locality: string } | null {
  for (const part of address.split(",").map((item) => item.trim())) {
    const match = part.match(/^(\d{5})\s+(.+)$/);
    if (match?.[1] && match[2]) return { plz: match[1], locality: match[2] };
  }
  return null;
}

export function neighborhoodOf(address: string, city: string): string {
  const where = localityOf(address);
  if (!where) return "";
  if (isMunichLocality(where.locality)) {
    return where.locality.replace(/^(münchen|munchen|munich)\b/i, "").replace(/^[-–,\s]+/, "").trim();
  }
  const prefix = city.trim();
  if (where.locality.toLowerCase().startsWith(`${prefix.toLowerCase()}-`)) {
    return where.locality.slice(prefix.length).replace(/^[-–,\s]+/, "").trim();
  }
  return "";
}

export function cuisinesFromLabels(value: string | string[] | null | undefined): string[] {
  const text = Array.isArray(value) ? value.join(";") : (value ?? "");
  const ids = new Set<string>();
  for (const part of text.split(/[;,]/).map((item) => item.trim().toLowerCase()).filter(Boolean)) {
    const mapped = CUISINE_IDS[part];
    if (mapped) ids.add(mapped);
  }
  return [...ids];
}

export function websiteOf(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function coordinatesFor(plz: string, city: string, key: string): { latitude: number; longitude: number } {
  const slug = citySlug(city);
  const base =
    slug === "munich"
      ? (PLZ[plz] ?? { latitude: 48.13715, longitude: 11.57612 })
      : (CITY_CENTERS[slug] ?? hashedCenter(slug));
  let hash = 0;
  for (const char of key) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  const latitude = base.latitude + ((hash % 80) - 40) / 25000;
  const longitude = base.longitude + (((hash >> 8) % 80) - 40) / 16000;
  return { latitude: Math.round(latitude * 1e5) / 1e5, longitude: Math.round(longitude * 1e5) / 1e5 };
}

function hashedCenter(slug: string): { latitude: number; longitude: number } {
  let hash = 0;
  for (const char of slug) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return {
    latitude: 47.4 + (hash % 7000) / 1000,
    longitude: 6.2 + ((hash >> 10) % 8000) / 1000,
  };
}

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { normalizePlaceCategory } from "@dineai/config";
import type { Restaurant } from "@dineai/types";
import {
  CATALOG_STAMP,
  coordinatesFor,
  cuisinesFromLabels,
  foodPlaceId,
  foodPlaceSlug,
  isMunichLocality,
  localityOf,
  neighborhoodOf,
  websiteOf,
} from "./food-city";

export { isMunichLocality } from "./food-city";

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((item) => item.some((cell) => cell.trim()));
}

const OPEN = [{ open: "11:30", close: "23:00" }];

/** Places whose address city is München. The app city name stays Munich. */
export function placesFromCsv(text: string): Restaurant[] {
  const rows = parseCsv(text);
  const header = rows[0] ?? [];
  const column = Object.fromEntries(header.map((name, index) => [name.trim(), index])) as Record<string, number>;
  const places: Restaurant[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1)) {
    const cell = (colName: string): string => {
      const i = column[colName];
      return (i !== undefined ? row[i] : undefined) ?? "";
    };
    const name = cell("name").trim();
    const address = cell("address").trim();
    if (!name || !address) continue;
    const where = localityOf(address);
    if (!where || !isMunichLocality(where.locality)) continue;
    const key = `${name}|${address}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const id = foodPlaceId("Munich", name, address);
    const category = normalizePlaceCategory(cell("category"));
    const overview = cell("overview_review").trim();
    const rating = Number(cell("google_rating"));
    const reviews = Number(cell("review_count"));
    const maps = cell("google_maps_url");
    const cid = maps.match(/[?&]cid=(\d+)/)?.[1] ?? null;
    const coords = coordinatesFor(where.plz, "Munich", key);
    places.push({
      id,
      slug: foodPlaceSlug(name, id),
      externalId: cid,
      name,
      description: overview || `${name} in Munich.`,
      latitude: coords.latitude,
      longitude: coords.longitude,
      address,
      city: "Munich",
      neighborhood: neighborhoodOf(address, "Munich"),
      priceLevel: category === "bakery" || category === "cafe" || category === "breakfast" ? 1 : 2,
      typicalSpendMin: category === "bakery" || category === "cafe" ? 8 : 18,
      typicalSpendMax: category === "bakery" || category === "cafe" ? 25 : 55,
      cuisines: cuisinesFromLabels(cell("cuisine_types")),
      features: category !== "restaurant" ? [category] : [],
      category,
      atmospheres: [],
      dietary: [],
      rating: Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0,
      reviewCount: Number.isFinite(reviews) ? Math.max(0, Math.round(reviews)) : 0,
      openingHours: {
        mon: OPEN,
        tue: OPEN,
        wed: OPEN,
        thu: OPEN,
        fri: OPEN,
        sat: OPEN,
        sun: OPEN,
        holidayPolicy: "unknown",
      },
      photos: [],
      menuHighlights: [],
      bookingProvider: "dineai",
      bookingUrl: null,
      phone: cell("phone").trim() || null,
      website: websiteOf(cell("website")),
      published: true,
      dataSource: "food-places",
      managerUserId: null,
      createdAt: CATALOG_STAMP,
      updatedAt: CATALOG_STAMP,
    });
  }
  return places;
}

export function munichCsvPath(): string | null {
  const candidates = [
    path.join(process.cwd(), "food_places_germany.csv"),
    path.join(process.cwd(), "..", "food_places_germany.csv"),
    path.join(process.cwd(), "..", "..", "food_places_germany.csv"),
  ];
  return candidates.find((file) => existsSync(file)) ?? null;
}

let cached: Restaurant[] | null = null;

export function loadMunichPlaces(): Restaurant[] {
  if (cached) return cached;
  const file = munichCsvPath();
  if (!file) return [];
  cached = placesFromCsv(readFileSync(file, "utf8"));
  return cached;
}

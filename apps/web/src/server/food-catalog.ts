import { normalizePlaceCategory, placeCategory } from "@dineai/config";
import type { Restaurant } from "@dineai/types";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RestaurantContact } from "./domain";
import {
  CATALOG_STAMP,
  cityTableName,
  coordinatesFor,
  cuisinesFromLabels,
  foodPlaceSlug,
  localityOf,
  neighborhoodOf,
  websiteOf,
} from "./food-city";
import type { Store } from "./store/types";

const OPEN = [{ open: "11:30", close: "23:00" }];
const CACHE_MS = 60_000;

type RestaurantFilter = { city?: string; published?: boolean; ids?: string[]; managerUserId?: string };
type SearchFilter = { q?: string; city?: string; published?: boolean; category?: string; limit: number; offset: number };
type FoodRow = Record<string, unknown>;

let client: SupabaseClient | null = null;
let cache: { at: number; rows: Restaurant[] } | null = null;
let directoryById = new Map<string, DirectoryContact>();

export function foodCatalogConfigured(): boolean {
  return Boolean(process.env.FOOD_DIRECTORY_SUPABASE_URL?.trim() && process.env.FOOD_DIRECTORY_SERVICE_ROLE_KEY?.trim());
}

function catalogClient(): SupabaseClient | null {
  if (process.env.NODE_ENV === "test") return null;
  const url = process.env.FOOD_DIRECTORY_SUPABASE_URL?.trim();
  const key = process.env.FOOD_DIRECTORY_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function clearFoodCatalogCache(): void {
  cache = null;
  directoryById = new Map();
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function directoryEmail(value: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

export type DirectoryContact = { phone: string | null; email: string | null; website: string | null };

/** Phone, email, and website for one place. Uses the catalog load when that place was already read. */
export async function directoryContactFor(appId: string): Promise<DirectoryContact | null> {
  if (!appId) return null;
  if (cache && Date.now() - cache.at < CACHE_MS) return directoryById.get(appId) ?? null;
  const hit = directoryById.get(appId);
  if (hit) return hit;
  return foodPlaceDirectoryContact(appId);
}

/** Phone, email, and website stored on the food-directory row. WhatsApp uses the phone. */
export async function foodPlaceDirectoryContact(appId: string): Promise<DirectoryContact | null> {
  const db = catalogClient();
  if (!db || !appId) return null;
  const { data, error } = await db.from("food_places_all").select("phone,email,website").eq("app_id", appId).maybeSingle();
  if (error || !data) return null;
  const row = data as FoodRow;
  return {
    phone: text(row.phone) || null,
    email: directoryEmail(text(row.email)),
    website: websiteOf(text(row.website)),
  };
}

function ownValue(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** A saved desk contact wins field by field. Blank fields fall back to the food-directory row. */
export function mergeDirectoryContact(
  restaurantId: string,
  stored: RestaurantContact | null,
  food: DirectoryContact | null,
): RestaurantContact | null {
  if (!food) return stored;
  const phone = ownValue(stored?.phone) ?? food.phone;
  const email = ownValue(stored?.email) ?? food.email;
  const website = ownValue(stored?.website) ?? food.website;
  const whatsappNumber = ownValue(stored?.whatsappNumber) ?? food.phone;
  if (!stored && !phone && !email && !website && !whatsappNumber) return null;
  const now = new Date().toISOString();
  return {
    restaurantId,
    phone,
    whatsappNumber,
    email,
    website,
    contactSource: stored?.contactSource || "food-places",
    bookingAvailable: stored?.bookingAvailable ?? true,
    whatsappAvailable: ownValue(stored?.whatsappNumber) ? Boolean(stored?.whatsappAvailable) : Boolean(whatsappNumber),
    emailAvailable: ownValue(stored?.email) ? Boolean(stored?.emailAvailable) : Boolean(email),
    phoneAvailable: ownValue(stored?.phone) ? Boolean(stored?.phoneAvailable) : Boolean(phone),
    verifiedAt: stored?.verifiedAt ?? null,
    createdAt: stored?.createdAt ?? now,
    updatedAt: stored?.updatedAt ?? now,
  };
}

function restaurantFromFoodRow(row: FoodRow): Restaurant | null {
  const name = text(row.name);
  const address = text(row.address);
  const city = text(row.city);
  const id = text(row.app_id);
  if (!name || !address || !city || !id) return null;
  const category = normalizePlaceCategory(text(row.category));
  const where = localityOf(address);
  const rating = Number(row.google_rating);
  const reviews = Number(row.google_review_count);
  const placeId = text(row.google_place_id);
  const cid = placeId.startsWith("cid:") ? placeId.slice(4) : (text(row.google_maps_url).match(/[?&]cid=(\d+)/)?.[1] ?? null);
  const overview = text(row.overview_review);
  const cuisines = Array.isArray(row.cuisine_types) ? row.cuisine_types.map((item) => String(item)) : text(row.cuisine_types);
  const coords = coordinatesFor(where?.plz ?? "", city, `${name}|${address}`.toLowerCase());
  return {
    id,
    slug: text(row.slug) || foodPlaceSlug(name, id),
    externalId: cid,
    name,
    description: overview || `${name} in ${city}.`,
    latitude: coords.latitude,
    longitude: coords.longitude,
    address,
    city,
    neighborhood: neighborhoodOf(address, city),
    priceLevel: category === "bakery" || category === "cafe" || category === "breakfast" ? 1 : 2,
    typicalSpendMin: category === "bakery" || category === "cafe" ? 8 : 18,
    typicalSpendMax: category === "bakery" || category === "cafe" ? 25 : 55,
    cuisines: cuisinesFromLabels(cuisines),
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
    phone: text(row.phone) || null,
    website: websiteOf(text(row.website)),
    published: true,
    dataSource: "food-places",
    managerUserId: null,
    createdAt: CATALOG_STAMP,
    updatedAt: CATALOG_STAMP,
  };
}

async function fetchPages(db: SupabaseClient): Promise<{ rows: Restaurant[]; contacts: Map<string, DirectoryContact> }> {
  const pageSize = 1000;
  const rows: Restaurant[] = [];
  const contacts = new Map<string, DirectoryContact>();
  for (let from = 0; from < 20000; from += pageSize) {
    const { data, error } = await db.from("food_places_all").select("*").order("app_id").range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as FoodRow[];
    for (const row of batch) {
      const place = restaurantFromFoodRow(row);
      if (!place) continue;
      rows.push(place);
      contacts.set(place.id, {
        phone: text(row.phone) || null,
        email: directoryEmail(text(row.email)),
        website: websiteOf(text(row.website)),
      });
    }
    if (batch.length < pageSize) break;
  }
  return { rows, contacts };
}

/** All places in the food-directory city tables, or null when that database is not ready. */
export async function loadFoodCatalog(): Promise<Restaurant[] | null> {
  const db = catalogClient();
  if (!db) return null;
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  try {
    let loaded = await fetchPages(db);
    if (loaded.rows.length === 0) {
      const registry = await db.from("food_city_tables").select("city", { count: "exact", head: true });
      if (registry.error || !registry.count) return null;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      loaded = await fetchPages(db);
      if (loaded.rows.length === 0) return null;
    }
    directoryById = loaded.contacts;
    cache = { at: Date.now(), rows: loaded.rows };
    return loaded.rows;
  } catch (error) {
    const message = error instanceof Error ? error.message : "food catalog unavailable";
    console.error(`Food directory catalog unavailable: ${message.slice(0, 180)}`);
    return null;
  }
}

export function isCatalogOverride(row: Restaurant): boolean {
  return row.dataSource === "admin" || row.updatedAt !== CATALOG_STAMP;
}

function matches(row: Restaurant, filter?: RestaurantFilter): boolean {
  if (!filter) return true;
  if (filter.city && row.city.toLowerCase() !== filter.city.toLowerCase()) return false;
  if (filter.published !== undefined && row.published !== filter.published) return false;
  if (filter.ids && !filter.ids.includes(row.id)) return false;
  if (filter.managerUserId && row.managerUserId !== filter.managerUserId) return false;
  return true;
}

export function mergeCatalog(local: Restaurant[], remote: Restaurant[], filter?: RestaurantFilter): Restaurant[] {
  const overrides = local.filter((row) => isCatalogOverride(row) && matches(row, filter));
  const overrideIds = new Set(overrides.map((row) => row.id));
  const fromRemote = remote.filter((row) => matches(row, filter) && !overrideIds.has(row.id));
  return [...fromRemote, ...overrides];
}

async function deleteFoodPlace(id: string): Promise<void> {
  const db = catalogClient();
  const rows = await loadFoodCatalog();
  const place = rows?.find((row) => row.id === id);
  if (!db || !place) return;
  const table = cityTableName(place.city);
  const { error } = await db.from(table).delete().eq("app_id", id);
  if (error) throw new Error(error.message);
  clearFoodCatalogCache();
}

export function withFoodCatalog(inner: Store): Store {
  if (process.env.NODE_ENV === "test" || !foodCatalogConfigured()) return inner;
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (prop === "listRestaurants") {
        return async (filter?: RestaurantFilter) => {
          if (filter?.managerUserId) return target.listRestaurants(filter);
          const remote = await loadFoodCatalog();
          if (remote === null) return target.listRestaurants(filter);
          const local = await target.listRestaurants();
          return mergeCatalog(local, remote, filter);
        };
      }
      if (prop === "getRestaurant") {
        return async (id: string) => {
          const local = await target.getRestaurant(id);
          if (local && isCatalogOverride(local)) return local;
          const remote = await loadFoodCatalog();
          if (remote === null) return local;
          return remote.find((row) => row.id === id) ?? local;
        };
      }
      if (prop === "getRestaurantBySlug") {
        return async (city: string, slug: string) => {
          const local = await target.getRestaurantBySlug(city, slug);
          if (local && isCatalogOverride(local)) return local;
          const remote = await loadFoodCatalog();
          if (remote === null) return local;
          return remote.find((row) => row.slug === slug && row.city.toLowerCase() === city.toLowerCase()) ?? local;
        };
      }
      if (prop === "searchRestaurants") {
        return async (filter: SearchFilter) => {
          const remote = await loadFoodCatalog();
          if (remote === null) return target.searchRestaurants(filter);
          const local = await target.listRestaurants();
          const q = filter.q?.trim().toLowerCase() ?? "";
          let rows = mergeCatalog(local, remote, { city: filter.city, published: filter.published });
          if (q) {
            rows = rows.filter((row) => `${row.name} ${row.city} ${row.neighborhood} ${row.slug}`.toLowerCase().includes(q));
          }
          if (filter.category) {
            const category = filter.category;
            rows = rows.filter((row) => placeCategory(row) === category);
          }
          rows.sort((a, b) => a.name.localeCompare(b.name));
          return { rows: rows.slice(filter.offset, filter.offset + filter.limit), total: rows.length };
        };
      }
      if (prop === "getRestaurantContact") {
        return async (id: string) => {
          const stored = await target.getRestaurantContact(id);
          const food = await directoryContactFor(id);
          return mergeDirectoryContact(id, stored, food);
        };
      }
      if (prop === "deleteRestaurant") {
        return async (id: string) => {
          await target.deleteRestaurant(id);
          await deleteFoodPlace(id).catch((error: unknown) => {
            const message = error instanceof Error ? error.message : "delete failed";
            console.error(`Food directory delete failed: ${message.slice(0, 180)}`);
          });
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

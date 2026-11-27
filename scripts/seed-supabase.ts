import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getSeedRestaurants } from "@dineai/catalog";
import { FEATURE_FLAGS, SCORE_WEIGHTS } from "@dineai/config";

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (!key || process.env[key]) continue;
    const raw = match[2] ?? "";
    process.env[key] = raw.replace(/^["']|["']$/g, "");
  }
}

loadEnv(path.join(process.cwd(), "apps", "web", ".env.local"));
loadEnv(path.join(process.cwd(), ".env.local"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in apps/web/.env.local");
  process.exit(1);
}

async function main() {
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const restaurants = getSeedRestaurants().map((restaurant) => ({
  id: restaurant.id,
  slug: restaurant.slug,
  external_id: restaurant.externalId,
  name: restaurant.name,
  description: restaurant.description,
  latitude: restaurant.latitude,
  longitude: restaurant.longitude,
  address: restaurant.address,
  city: restaurant.city,
  neighborhood: restaurant.neighborhood,
  price_level: restaurant.priceLevel,
  typical_spend_min: restaurant.typicalSpendMin,
  typical_spend_max: restaurant.typicalSpendMax,
  cuisines: restaurant.cuisines,
  features: restaurant.features,
  atmospheres: restaurant.atmospheres,
  dietary: restaurant.dietary,
  rating: restaurant.rating,
  review_count: restaurant.reviewCount,
  opening_hours: restaurant.openingHours,
  photos: restaurant.photos,
  menu_highlights: restaurant.menuHighlights,
  booking_provider: restaurant.bookingProvider,
  booking_url: restaurant.bookingUrl,
  phone: restaurant.phone,
  website: restaurant.website,
  published: restaurant.published,
  data_source: restaurant.dataSource,
  manager_user_id: restaurant.managerUserId,
  created_at: restaurant.createdAt,
  updated_at: restaurant.updatedAt,
}));

const { error: restaurantError } = await db.from("restaurants").upsert(restaurants);
if (restaurantError) {
  console.error(restaurantError.message);
  process.exit(1);
}

const now = new Date().toISOString();
const { error: flagError } = await db.from("feature_flags").upsert(
  FEATURE_FLAGS.map((flag) => ({ ...flag, updated_at: now })),
);
if (flagError) {
  console.error(flagError.message);
  process.exit(1);
}

const { error: weightError } = await db.from("app_settings").upsert({ id: "ranking", weights: SCORE_WEIGHTS });
if (weightError) {
  console.error(weightError.message);
  process.exit(1);
}

console.log(`Upserted ${restaurants.length} restaurants, flags, and ranking weights.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

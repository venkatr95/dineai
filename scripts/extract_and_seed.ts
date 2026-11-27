import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { CITIES } from "@dineai/config";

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

function parseHours(dayHours: any) {
  if (!dayHours || dayHours.length === 0) return null;
  return dayHours.map((h: any) => ({
    open: h.open,
    close: h.close
  }));
}

async function main() {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log(`Will extract and push data for ${CITIES.length} cities...`);

  // To not overload the API or take forever, we'll process them sequentially
  for (let i = 0; i < CITIES.length; i++) {
    const cityObj = CITIES[i];
    const city = cityObj.name;
    const slug = cityObj.slug;
    console.log(`\n--- [${i + 1}/${CITIES.length}] Processing ${city} ---`);
    const outputPath = path.join(process.cwd(), "food-dir", "outputs", `${slug}.json`);
    
    try {
      if (existsSync(outputPath)) {
        console.log(`Skipping extraction for ${city} (output already exists).`);
      } else {
        // Run the python extractor using execFileSync to avoid quoting issues
        execFileSync(
          ".venv\\Scripts\\python.exe",
          ["-m", "food_directory.cli", city, "--format", "json", "--output", outputPath, "--max-results", "10"],
          { cwd: path.join(process.cwd(), "food-dir"), stdio: 'inherit' }
        );
      }
      
      if (!existsSync(outputPath)) {
        console.log(`Failed to generate output for ${city}. Skipping.`);
        continue;
      }

      const places = JSON.parse(readFileSync(outputPath, "utf8"));
      if (!places || places.length === 0) {
        console.log(`No places found for ${city}. Skipping.`);
        continue;
      }

      console.log(`Mapping ${places.length} places for ${city}...`);
      const restaurants = places.map((place: any, index: number) => {
        const placeId = place.id || place.google?.place_id || `fake-id-${Date.now()}-${index}`;
        // Generate a deterministic UUID based on place_id or fallback
        const hex = Buffer.from(placeId).toString('hex').padEnd(32, '0').substring(0, 32);
        const uuid = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;

        return {
          id: uuid,
          slug: (place.slug || place.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')) + "-" + placeId.slice(0, 4),
          external_id: place.google?.place_id || null,
          name: place.name,
          description: place.description || place.overview_review || '',
          latitude: place.location?.latitude || cityObj.latitude,
          longitude: place.location?.longitude || cityObj.longitude,
          address: place.location?.address || place.location?.street || city,
          city: city,
          neighborhood: place.location?.neighborhood || '',
          price_level: place.price?.level || 2,
          typical_spend_min: 20,
          typical_spend_max: 50,
          cuisines: place.categories || [],
          features: place.features?.map((f: any) => f.id) || [],
          atmospheres: place.atmospheres?.map((a: any) => a.id) || [],
          dietary: place.dietary || [],
          rating: place.google?.rating || 0,
          review_count: place.google?.review_count || 0,
          opening_hours: {
            mon: parseHours(place.hours?.mon),
            tue: parseHours(place.hours?.tue),
            wed: parseHours(place.hours?.wed),
            thu: parseHours(place.hours?.thu),
            fri: parseHours(place.hours?.fri),
            sat: parseHours(place.hours?.sat),
            sun: parseHours(place.hours?.sun),
          },
          photos: place.photos?.map((p: any) => ({ url: p.url, alt: p.alt })) || [],
          menu_highlights: place.menu_highlights || [],
          booking_provider: 'dineai',
          booking_url: null,
          phone: place.contact?.phone || null,
          website: place.contact?.website || null,
          published: true,
          data_source: 'food-dir',
          manager_user_id: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
      });

      console.log(`Upserting to Supabase...`);
      const { error } = await db.from("restaurants").upsert(restaurants);
      if (error) {
        console.error(`Error upserting ${city}:`, error.message);
      } else {
        console.log(`Successfully pushed ${restaurants.length} places for ${city}.`);
      }
    } catch (err: any) {
      console.error(`Exception while processing ${city}:`, err.message);
    }
  }

  console.log("Finished pushing all cities.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

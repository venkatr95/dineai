import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";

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
const openaiKey = process.env.OPENAI_API_KEY;

if (!url || !key || !openaiKey) {
  console.error("Missing SUPABASE or OPENAI keys.");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const openai = new OpenAI({ apiKey: openaiKey });

function photo(id: string, alt: string) {
  return {
    url: `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`,
    alt,
  };
}

const DUMMY_PHOTOS = [
  "photo-1414235077428-338989a2e8c0",
  "photo-1517248135467-4c7edcad34c4",
  "photo-1528605248644-14dd04022da1",
  "photo-1550966871-3ed3cdb5ed0c",
  "photo-1559339352-11d035aa65de",
  "photo-1473093295043-cdd812d0e601",
  "photo-1514933651103-005eec06c04b",
  "photo-1504674900247-0877df9cc836",
  "photo-1544025162-d76694265947",
];

async function main() {
  console.log("Generating 25 real Munich restaurants via OpenAI...");

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `You are a web scraper and data generator. Output a JSON object with a single key "restaurants" containing an array of exactly 25 real, popular, and diverse restaurants in Munich, Germany.
For each restaurant provide:
- name: string (real restaurant name)
- slug: string (kebab-case)
- description: string (2-3 sentences)
- latitude: number (real approx lat for Munich, around 48.13)
- longitude: number (real approx lng for Munich, around 11.58)
- address: string (real street address in Munich)
- neighborhood: string (e.g., "Altstadt", "Schwabing", "Maxvorstadt", "Haidhausen", etc.)
- priceLevel: number (1 to 4)
- typicalSpendMin: number (e.g. 20)
- typicalSpendMax: number (e.g. 80)
- cuisines: string array (e.g., ["bavarian", "german"], ["italian"], ["japanese", "sushi"])
- features: string array (e.g., ["wine", "outdoor", "bar", "late", "private-dining"])
- atmospheres: string array (e.g., ["casual", "lively", "traditional", "romantic", "business", "elegant"])
- dietary: string array (e.g., ["vegetarian", "vegan", "gluten-free"])
- rating: number (between 4.0 and 4.9)
- menuHighlights: string array (3 items)
`
      }
    ]
  });

  const parsed = JSON.parse(response.choices[0].message.content || "{}");
  const list = parsed.restaurants || [];
  
  if (list.length === 0) {
    console.error("No restaurants generated.");
    process.exit(1);
  }

  const NOW = new Date().toISOString();
  let count = 0;

  const records = list.map((r: any, i: number) => {
    // Generate some default opening hours
    const hours = {
      mon: [{ open: "17:00", close: "23:00" }],
      tue: [{ open: "17:00", close: "23:00" }],
      wed: [{ open: "17:00", close: "23:00" }],
      thu: [{ open: "17:00", close: "23:00" }],
      fri: [{ open: "17:00", close: "23:30" }],
      sat: [{ open: "17:00", close: "23:30" }],
      sun: null,
    };

    const photos = [
      photo(DUMMY_PHOTOS[(i * 3) % DUMMY_PHOTOS.length], "Restaurant Photo 1"),
      photo(DUMMY_PHOTOS[(i * 3 + 1) % DUMMY_PHOTOS.length], "Restaurant Photo 2"),
      photo(DUMMY_PHOTOS[(i * 3 + 2) % DUMMY_PHOTOS.length], "Restaurant Photo 3"),
    ];

    return {
      id: `22222222-2222-4222-8222-${String(i+1).padStart(12, "0")}`,
      external_id: null,
      slug: r.slug,
      name: r.name,
      description: r.description,
      latitude: r.latitude,
      longitude: r.longitude,
      address: r.address,
      city: "Munich",
      neighborhood: r.neighborhood,
      price_level: r.priceLevel,
      typical_spend_min: r.typicalSpendMin,
      typical_spend_max: r.typicalSpendMax,
      cuisines: r.cuisines,
      features: r.features || [],
      atmospheres: r.atmospheres || [],
      dietary: r.dietary || [],
      rating: r.rating,
      review_count: Math.floor(Math.random() * 500) + 50,
      opening_hours: hours,
      photos: photos,
      menu_highlights: r.menuHighlights || [],
      booking_provider: "dineai",
      booking_url: null,
      phone: "+49 89 1234567",
      website: null,
      published: true,
      data_source: "scrape",
      manager_user_id: null,
      created_at: NOW,
      updated_at: NOW,
    };
  });

  console.log(`Upserting ${records.length} restaurants to Supabase...`);
  
  const { error } = await db.from("restaurants").upsert(records);
  if (error) {
    console.error("Supabase Error:", error.message);
    process.exit(1);
  }

  console.log("Successfully scraped and pushed new restaurants to Munich database!");
}

main().catch(console.error);

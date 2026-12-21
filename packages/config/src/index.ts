export const colors = {
  plum: "#321B35",
  coral: "#FF6B5F",
  ivory: "#FFF9F4",
  peach: "#FFE7DC",
  ink: "#211F22",
  sage: "#7BAE8A",
  muted: "#6E6570",
  line: "#E8DCD4",
  white: "#FFFFFF",
} as const;

export const fonts = {
  serif: "DM Serif Display",
  sans: "Inter",
} as const;

export const SCORE_WEIGHTS = {
  intent: 0.25,
  personal: 0.2,
  cuisine: 0.15,
  price: 0.1,
  atmosphere: 0.1,
  distance: 0.1,
  availability: 0.1,
} as const;

export type ScoreWeightKey = keyof typeof SCORE_WEIGHTS;

export const FREE_SEARCHES_PER_MONTH = 15;
export const PLUS_PRICE_EUR = 2.99;
export const LAUNCH_CITY = "Munich";
export const LAUNCH_TIMEZONE = "Europe/Berlin";
export const MUNICH_CENTER = { latitude: 48.137154, longitude: 11.576124 };

import { City } from 'country-state-city';

const buildCities = (countryCode: string, countryName: string) => {
  return (City.getCitiesOfCountry(countryCode) || []).slice(0, 50).map(c => ({
    slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: c.name,
    country: countryName,
    launched: true,
    latitude: Number(c.latitude),
    longitude: Number(c.longitude)
  }));
};

const LAUNCH_CITIES = [
  { slug: "munich", name: LAUNCH_CITY, country: "Germany", launched: true, latitude: MUNICH_CENTER.latitude, longitude: MUNICH_CENTER.longitude },
];

export const CITIES = [
  ...LAUNCH_CITIES,
  ...buildCities('DE', 'Germany'),
  ...buildCities('FR', 'France'),
  ...buildCities('IT', 'Italy'),
  ...buildCities('ES', 'Spain'),
  { slug: "london", name: "London", country: "United Kingdom", launched: true, latitude: 51.5074, longitude: -0.1278 },
  { slug: "new-york", name: "New York", country: "United States", launched: true, latitude: 40.7128, longitude: -74.0060 },
  { slug: "san-francisco", name: "San Francisco", country: "United States", launched: true, latitude: 37.7749, longitude: -122.4194 },
  { slug: "tokyo", name: "Tokyo", country: "Japan", launched: true, latitude: 35.6762, longitude: 139.6503 },
  { slug: "sydney", name: "Sydney", country: "Australia", launched: true, latitude: -33.8688, longitude: 151.2093 },
  { slug: "dubai", name: "Dubai", country: "United Arab Emirates", launched: true, latitude: 25.2048, longitude: 55.2708 },
  { slug: "toronto", name: "Toronto", country: "Canada", launched: true, latitude: 43.6510, longitude: -79.3470 },
  { slug: "singapore", name: "Singapore", country: "Singapore", launched: true, latitude: 1.3521, longitude: 103.8198 },
].filter((city, index, list) => list.findIndex((item) => item.slug === city.slug) === index);

/** Food-place kinds. The same ids are stored on food-directory rows and shown as tabs. */
export const PLACE_CATEGORIES = [
  { id: "restaurant", label: "Restaurants" },
  { id: "cafe", label: "Cafes" },
  { id: "bar", label: "Bars" },
  { id: "bakery", label: "Bakeries" },
  { id: "eats", label: "Eats" },
  { id: "buffet", label: "Buffets" },
  { id: "breakfast", label: "Breakfast" },
] as const;

export type PlaceCategoryId = (typeof PLACE_CATEGORIES)[number]["id"];

/** Pill colors for a place-type tag. Light and dark pairs stay readable on both surfaces. */
export type CategoryTone = {
  lightBg: string;
  lightText: string;
  darkBg: string;
  darkText: string;
};

export const CATEGORY_TONES: Record<PlaceCategoryId, CategoryTone> = {
  restaurant: { lightBg: "#FFE7DC", lightText: "#321B35", darkBg: "#6B3E4E", darkText: "#FFE7DC" },
  cafe: { lightBg: "#F6E2C4", lightText: "#5A3410", darkBg: "#6A4A22", darkText: "#F8E3C4" },
  bar: { lightBg: "#E6D6F5", lightText: "#3B2156", darkBg: "#4A3268", darkText: "#F0E4FF" },
  bakery: { lightBg: "#FBE8A8", lightText: "#5C4308", darkBg: "#6A5420", darkText: "#FFF1C2" },
  eats: { lightBg: "#D7F0DC", lightText: "#145232", darkBg: "#1E4A34", darkText: "#D7F0DC" },
  buffet: { lightBg: "#FFD6D0", lightText: "#7A261E", darkBg: "#6A322C", darkText: "#FFD6D0" },
  breakfast: { lightBg: "#D9E6FF", lightText: "#1A3A72", darkBg: "#243E68", darkText: "#D9E6FF" },
};

const FALLBACK_TONE: CategoryTone = {
  lightBg: "#EADFD6",
  lightText: "#321B35",
  darkBg: "#3C3144",
  darkText: "#FFE7DC",
};

export function categoryTone(id: string): CategoryTone {
  return CATEGORY_TONES[id as PlaceCategoryId] ?? FALLBACK_TONE;
}

export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

const CATEGORY_ALIASES: Record<string, PlaceCategoryId> = {
  restaurants: "restaurant",
  cafe: "cafe",
  cafes: "cafe",
  café: "cafe",
  cafés: "cafe",
  coffee: "cafe",
  "coffee shop": "cafe",
  "coffee shops": "cafe",
  bar: "bar",
  bars: "bar",
  pub: "bar",
  pubs: "bar",
  "cocktail bar": "bar",
  "cocktail bars": "bar",
  bakery: "bakery",
  bakeries: "bakery",
  "pastry shop": "bakery",
  "pastry shops": "bakery",
  eats: "eats",
  buffet: "buffet",
  buffets: "buffet",
  breakfast: "breakfast",
  brunch: "breakfast",
};

const KNOWN_CATEGORIES = new Set<string>(PLACE_CATEGORIES.map((item) => item.id));

/** Map a raw directory label onto a tab id. Unknown labels stay as a slug so they can still be a tab. */
export function normalizePlaceCategory(value: string | null | undefined): string {
  const raw = (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return "restaurant";
  const alias = CATEGORY_ALIASES[raw];
  if (alias) return alias;
  if (KNOWN_CATEGORIES.has(raw)) return raw;
  const slug = raw.replace(/\s+/g, "-");
  if (KNOWN_CATEGORIES.has(slug)) return slug;
  return slug;
}

/** Category tab for a place. A stored category wins. Otherwise a known id in features is used. */
export function placeCategory(place: { category?: string | null; features?: readonly string[] | null }): string {
  const direct = place.category?.trim();
  if (direct) return normalizePlaceCategory(direct);
  for (const feature of place.features ?? []) {
    const normalized = normalizePlaceCategory(feature);
    if (KNOWN_CATEGORIES.has(normalized) && normalized !== "restaurant") return normalized;
  }
  return "restaurant";
}

/** Drop other place-kind tags and keep the chosen category beside amenity tags such as wine. */
export function featuresForCategory(features: readonly string[], category: string): string[] {
  const next = features.filter((feature) => !KNOWN_CATEGORIES.has(feature));
  if (category !== "restaurant" && !next.includes(category)) next.push(category);
  return next;
}

export const CUISINES = [
  { id: "italian", label: "Italian", emoji: "🍝" },
  { id: "japanese", label: "Japanese", emoji: "🍣" },
  { id: "french", label: "French", emoji: "🥐" },
  { id: "spanish", label: "Spanish", emoji: "🥘" },
  { id: "steak", label: "Steak", emoji: "🥩" },
  { id: "mexican", label: "Mexican", emoji: "🌮" },
  { id: "vegetarian", label: "Vegetarian", emoji: "🥗" },
  { id: "indian", label: "Indian", emoji: "🍛" },
  { id: "bavarian", label: "Bavarian", emoji: "🥨" },
  { id: "asian", label: "Asian", emoji: "🍜" },
  { id: "seafood", label: "Seafood", emoji: "🦪" },
  { id: "wine-bar", label: "Wine bar", emoji: "🍷" },
] as const;

export const ATMOSPHERES = [
  { id: "romantic", label: "Romantic", emoji: "❤️" },
  { id: "wine-focused", label: "Wine-focused", emoji: "🍷" },
  { id: "quiet", label: "Quiet", emoji: "🤫" },
  { id: "lively", label: "Lively", emoji: "🎉" },
  { id: "business", label: "Business", emoji: "💼" },
  { id: "elegant", label: "Elegant", emoji: "✨" },
  { id: "casual", label: "Casual", emoji: "🌿" },
  { id: "intimate", label: "Intimate", emoji: "🕯️" },
  { id: "traditional", label: "Traditional", emoji: "🏛️" },
] as const;

export const DIETS = [
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "gluten-free", label: "Gluten-free" },
  { id: "pescatarian", label: "Pescatarian" },
  { id: "halal", label: "Halal" },
] as const;

export const BUDGET_TIERS = [
  { id: 1, label: "€", hint: "Under €25" },
  { id: 2, label: "€€", hint: "€25–45" },
  { id: 3, label: "€€€", hint: "€45–85" },
  { id: 4, label: "€€€€", hint: "€85 and up" },
] as const;

export const QUICK_PROMPTS = [
  {
    id: "date",
    label: "Date night",
    emoji: "✨",
    query: "Romantic dinner for two tonight, quiet, somewhere special",
  },
  {
    id: "wine",
    label: "Great wine",
    emoji: "🍷",
    query: "Wine-focused dinner tonight with a serious bottle list, not a loud bar",
  },
  {
    id: "sushi",
    label: "Sushi",
    emoji: "🍣",
    query: "Excellent sushi tonight, calm room, not a conveyor belt",
  },
  {
    id: "business",
    label: "Business dinner",
    emoji: "💼",
    query: "Polished business dinner for four tomorrow evening, quiet enough to talk",
  },
  {
    id: "budget",
    label: "Under €30",
    emoji: "💰",
    query: "Casual dinner tonight under €30 a person",
  },
  {
    id: "late",
    label: "Open late",
    emoji: "🌙",
    query: "Somewhere good that is still serving late tonight",
  },
] as const;

export const FEATURE_FLAGS = [
  {
    key: "premium_limits",
    enabled: false,
    description: "Limit free accounts to 15 concierge searches a month. Plus is unlimited.",
  },
  {
    key: "voice_search",
    enabled: true,
    description: "Microphone on the concierge composer. A development build uses the phone recognizer.",
  },
  {
    key: "menu_scanner",
    enabled: true,
    description: "Read a menu photo on the phone or in the browser. Typed lines stay available. Plus when the free-search cap is on.",
  },
  {
    key: "travel_planner",
    enabled: true,
    description: "Multi-night dining planner.",
  },
  {
    key: "referrals",
    enabled: true,
    description: "Referral codes and Plus credit.",
  },
  {
    key: "membership_deals",
    enabled: true,
    description: "Dining deals, staff redemption, and the loyalty ledger.",
  },
  {
    key: "llm_intent",
    enabled: true,
    description: "Parse natural language with SpaceXAI when XAI_API_KEY is set. Heuristics always run.",
  },
  {
    key: "llm_explanations",
    enabled: true,
    description: "Polish explanations with SpaceXAI. Facts stay grounded in the ranking breakdown.",
  },
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[number]["key"];

export const NEIGHBORHOODS = [
  "Altstadt",
  "Lehel",
  "Maxvorstadt",
  "Schwabing",
  "Glockenbach",
  "Gärtnerplatz",
  "Haidhausen",
  "Au",
  "Bogenhausen",
  "Westend",
  "Sendling",
  "Hauptbahnhof",
] as const;

export function priceLabel(level: number): string {
  return "€".repeat(Math.min(4, Math.max(1, level)));
}

export function cuisineLabel(id: string): string {
  return CUISINES.find((c) => c.id === id)?.label ?? titleCase(id);
}

export function atmosphereLabel(id: string): string {
  return ATMOSPHERES.find((c) => c.id === id)?.label ?? titleCase(id);
}

export function categoryLabel(id: string): string {
  return PLACE_CATEGORIES.find((item) => item.id === id)?.label ?? titleCase(id);
}

function titleCase(value: string): string {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
export * from './i18n';
export * from './i18n';

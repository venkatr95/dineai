import { ATMOSPHERES, CUISINES, NEIGHBORHOODS } from "@dineai/config";
import type { Intent } from "@dineai/types";
import { addDays, zonedParts } from "@dineai/utils";

const CUISINE_TERMS: Record<string, string[]> = {
  italian: ["italian", "pasta", "pizza", "trattoria", "osteria"],
  japanese: ["japanese", "sushi", "omakase", "ramen", "izakaya"],
  french: ["french", "bistro", "brasserie"],
  spanish: ["spanish", "tapas", "iberian"],
  steak: ["steak", "steakhouse", "grill"],
  mexican: ["mexican", "taco", "tacos", "taqueria"],
  vegetarian: ["vegetarian", "veggie", "plant based", "plant-based"],
  indian: ["indian", "curry", "tandoori"],
  bavarian: ["bavarian", "beer hall", "schnitzel", "german", "bier"],
  asian: ["asian", "noodle", "noodles", "thai", "vietnamese"],
  seafood: ["seafood", "oyster", "fish", "crudo"],
  "wine-bar": ["wine bar", "enoteca"],
};

const ATMOSPHERE_TERMS: Record<string, string[]> = {
  romantic: ["romantic", "date", "date night", "anniversary"],
  "wine-focused": ["wine", "bottle list", "sommelier", "natural wine"],
  quiet: ["quiet", "calm", "intimate", "not loud", "somewhere quiet"],
  lively: ["lively", "buzzing", "fun", "loud", "party"],
  business: ["business", "client", "meeting", "work dinner"],
  elegant: ["elegant", "polished", "special", "fine dining", "upscale"],
  casual: ["casual", "relaxed", "easy", "low key", "low-key"],
  intimate: ["intimate", "cozy", "cosy", "small room"],
  traditional: ["traditional", "classic", "old school"],
};

const DIET_TERMS: Record<string, string[]> = {
  vegan: ["vegan"],
  vegetarian: ["vegetarian", "veggie", "meatless"],
  "gluten-free": ["gluten free", "gluten-free", "celiac"],
  pescatarian: ["pescatarian"],
  halal: ["halal"],
};

export function parseIntentHeuristic(query: string, now = new Date()): Intent {
  const text = query.toLowerCase();
  const zone = zonedParts(now);
  let date: string | null = null;
  if (/\btomorrow\b/.test(text)) date = addDays(zone.isoDate, 1);
  else if (/\btonight\b|\btoday\b|\bthis evening\b/.test(text)) date = zone.isoDate;
  else {
    const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const found = weekdays.findIndex((day) => text.includes(day));
    if (found >= 0) {
      const current = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(zone.weekday);
      const delta = (found - current + 7) % 7 || 7;
      date = addDays(zone.isoDate, delta);
    }
  }

  let time: string | null = null;
  const clock = text.match(/\b(\d{1,2})[:.](\d{2})\b/);
  const ampm = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (clock) {
    time = `${clock[1]!.padStart(2, "0")}:${clock[2]}`;
  } else if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] ?? "00";
    if (ampm[3] === "pm" && hour < 12) hour += 12;
    if (ampm[3] === "am" && hour === 12) hour = 0;
    time = `${String(hour).padStart(2, "0")}:${minute}`;
  }

  let meal: Intent["meal"] = null;
  if (/breakfast|brunch/.test(text)) meal = "breakfast";
  else if (/\blunch\b/.test(text)) meal = "lunch";
  else if (/late night|open late|still serving|after 10|after 22/.test(text)) meal = "late";
  else if (/\bdinner\b|\btonight\b|\bevening\b/.test(text)) meal = "dinner";
  if (!time && meal === "dinner") time = "19:30";
  if (!time && meal === "lunch") time = "12:30";
  if (!time && meal === "breakfast") time = "09:30";
  if (!time && meal === "late") time = "22:00";
  if (!date && (meal || time)) date = zone.isoDate;

  if (date === zone.isoDate && time) {
    const [th, tm] = time.split(":").map(Number);
    const nowMinutes = zone.hour * 60 + zone.minute;
    const ask = (th ?? 0) * 60 + (tm ?? 0);
    if (ask + 30 < nowMinutes) date = addDays(zone.isoDate, 1);
  }

  let budgetMin: number | null = null;
  let budgetMax: number | null = null;
  const under = text.match(/\b(?:under|below|less than|max(?:imum)?)\s*€?\s*(\d{2,3})\b/);
  const around = text.match(
    /\b(?:around|about|roughly|~|approx(?:imately)?)\s*€?\s*(\d{2,3})\b|€\s*(\d{2,3})\s*(?:each|a person|per person|pp)?|\b(\d{2,3})\s*(?:euros?|€)\s*(?:each|a person|per person|pp)?/,
  );
  if (under?.[1]) {
    budgetMax = Number(under[1]);
  } else if (around) {
    const amount = Number(around[1] || around[2] || around[3]);
    if (amount) {
      budgetMin = Math.round(amount * 0.75);
      budgetMax = Math.round(amount * 1.15);
    }
  } else if (/€€€€|fine dining/.test(text)) {
    budgetMin = 85;
    budgetMax = 160;
  } else if (/€€€/.test(text)) {
    budgetMin = 45;
    budgetMax = 90;
  } else if (/€€/.test(text)) {
    budgetMin = 25;
    budgetMax = 50;
  }

  const cuisines = CUISINES.map((c) => c.id).filter((id) =>
    (CUISINE_TERMS[id] ?? [id]).some((term) => text.includes(term)),
  );
  const atmospheres = ATMOSPHERES.map((a) => a.id).filter((id) =>
    (ATMOSPHERE_TERMS[id] ?? [id]).some((term) => text.includes(term)),
  );
  const dietary = Object.entries(DIET_TERMS)
    .filter(([, terms]) => terms.some((term) => text.includes(term)))
    .map(([id]) => id);
  if (cuisines.includes("vegetarian") && !dietary.includes("vegetarian")) dietary.push("vegetarian");

  const excludeCuisines: string[] = [];
  for (const id of Object.keys(CUISINE_TERMS)) {
    const terms = CUISINE_TERMS[id] ?? [];
    if (terms.some((term) => new RegExp(`\\b(?:no|not|without)\\s+${term}\\b`).test(text))) {
      excludeCuisines.push(id);
    }
  }

  let partySize: number | null = null;
  const party = text.match(/\b(?:for|party of|table for)\s+(\d{1,2}|two|three|four|five|six)\b/);
  const words: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };
  if (party?.[1]) partySize = words[party[1]] ?? Number(party[1]);
  if (!partySize && /date night|for two|anniversary|romantic/.test(text)) partySize = 2;
  if (!partySize && /business/.test(text) && /four/.test(text)) partySize = 4;

  const neighborhood =
    NEIGHBORHOODS.find((name) => text.includes(name.toLowerCase())) ?? null;

  const features: string[] = [];
  if (/wine/.test(text)) features.push("wine");
  if (/outdoor|terrace|garden/.test(text)) features.push("outdoor");
  if (/tasting menu|omakase/.test(text)) features.push("tasting-menu");
  if (/private dining|private room/.test(text)) features.push("private-dining");

  let occasion: string | null = null;
  if (atmospheres.includes("romantic")) occasion = "romantic";
  else if (atmospheres.includes("business")) occasion = "business";
  else if (/celebration|birthday/.test(text)) occasion = "celebration";

  let maxDistanceKm: number | null = null;
  const km = text.match(/\b(?:within|under)\s+(\d+(?:\.\d+)?)\s*km\b/);
  if (km?.[1]) maxDistanceKm = Number(km[1]);
  else if (/walking|nearby|near me|close by/.test(text)) maxDistanceKm = 1.8;

  const cuisineHard = /\bonly\b|\bmust be\b|\bstrictly\b/.test(text) && cuisines.length > 0;

  return {
    rawQuery: query.trim(),
    occasion,
    partySize,
    date,
    time,
    meal,
    budgetMin,
    budgetMax,
    cuisines: cuisines.filter((id) => !excludeCuisines.includes(id)),
    excludeCuisines,
    atmospheres,
    dietary,
    features,
    neighborhood,
    openLate: meal === "late" || /open late|late night/.test(text),
    maxDistanceKm,
    cuisineHard,
  };
}

import type { EventType, LearnedTaste, Preferences, Restaurant } from "@dineai/types";
import { emptyTaste } from "@dineai/types";

export interface TasteEvent {
  eventType: EventType;
  restaurantId: string;
  metadata?: Record<string, unknown>;
}

const WEIGHTS: Partial<Record<EventType, number>> = {
  liked: 1.2,
  saved: 1,
  booked: 1.5,
  visited: 1,
  disliked: -1.4,
  hidden: -1.2,
  skipped: -0.3,
  feedback_yes: 0.6,
  feedback_no: -0.6,
};

function tanh(value: number): number {
  const e = Math.exp(2 * value);
  return (e - 1) / (e + 1);
}

export function learnTaste(
  events: TasteEvent[],
  restaurants: Map<string, Restaurant>,
): LearnedTaste {
  const cuisines = new Map<string, number>();
  const atmospheres = new Map<string, number>();
  const neighborhoods = new Map<string, number>();
  const spends: number[] = [];
  let sampleSize = 0;

  const add = (map: Map<string, number>, key: string, weight: number) => {
    map.set(key, (map.get(key) ?? 0) + weight);
  };

  for (const event of events) {
    const restaurant = restaurants.get(event.restaurantId);
    if (!restaurant) continue;
    let weight = WEIGHTS[event.eventType] ?? 0;
    if (event.eventType === "rated") {
      const rating = Number(event.metadata?.rating ?? 0);
      if (!rating) continue;
      weight = (rating - 3) / 2;
    }
    if (!weight) continue;
    sampleSize += 1;
    for (const cuisine of restaurant.cuisines) add(cuisines, cuisine, weight);
    for (const atmosphere of restaurant.atmospheres) add(atmospheres, atmosphere, weight);
    add(neighborhoods, restaurant.neighborhood, weight);
    if (weight > 0) {
      spends.push((restaurant.typicalSpendMin + restaurant.typicalSpendMax) / 2);
    }
  }

  const normalize = (map: Map<string, number>) => {
    const out: Record<string, number> = {};
    for (const [key, value] of map) out[key] = Math.round(tanh(value / 3) * 100) / 100;
    return out;
  };

  const average =
    spends.length > 0 ? Math.round(spends.reduce((a, b) => a + b, 0) / spends.length) : null;

  return {
    cuisines: normalize(cuisines),
    atmospheres: normalize(atmospheres),
    neighborhoods: normalize(neighborhoods),
    priceMin: average === null ? null : Math.round(average * 0.8),
    priceMax: average === null ? null : Math.round(average * 1.2),
    averageSpend: average,
    sampleSize,
  };
}

export function statedPreferences(preferences: Preferences | null): LearnedTaste {
  if (!preferences) return emptyTaste();
  const cuisines: Record<string, number> = {};
  for (const id of preferences.preferredCuisines) cuisines[id] = 0.65;
  for (const id of preferences.dislikedCuisines) cuisines[id] = -0.8;
  const atmospheres: Record<string, number> = {};
  for (const id of preferences.preferredAtmospheres) atmospheres[id] = 0.6;
  if (preferences.noisePreference === "quiet") atmospheres.quiet = Math.max(atmospheres.quiet ?? 0, 0.7);
  if (preferences.noisePreference === "lively") atmospheres.lively = Math.max(atmospheres.lively ?? 0, 0.7);
  return {
    cuisines,
    atmospheres,
    neighborhoods: {},
    priceMin: preferences.budgetMin,
    priceMax: preferences.budgetMax,
    averageSpend:
      preferences.budgetMin != null && preferences.budgetMax != null
        ? Math.round((preferences.budgetMin + preferences.budgetMax) / 2)
        : preferences.budgetMax,
    sampleSize: 0,
  };
}

/** Learned behaviour wins when it has evidence. Stated onboarding fills the gaps. */
export function mergeTaste(learned: LearnedTaste, stated: LearnedTaste): LearnedTaste {
  const mergeMaps = (a: Record<string, number>, b: Record<string, number>) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const out: Record<string, number> = {};
    for (const key of keys) {
      const learnedValue = a[key];
      const statedValue = b[key];
      if (learnedValue != null && statedValue != null) out[key] = learnedValue * 0.7 + statedValue * 0.3;
      else out[key] = learnedValue ?? statedValue ?? 0;
    }
    return out;
  };
  return {
    cuisines: mergeMaps(learned.cuisines, stated.cuisines),
    atmospheres: mergeMaps(learned.atmospheres, stated.atmospheres),
    neighborhoods: mergeMaps(learned.neighborhoods, stated.neighborhoods),
    priceMin: learned.priceMin ?? stated.priceMin,
    priceMax: learned.priceMax ?? stated.priceMax,
    averageSpend: learned.averageSpend ?? stated.averageSpend,
    sampleSize: learned.sampleSize,
  };
}

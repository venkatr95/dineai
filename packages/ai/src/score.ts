import { SCORE_WEIGHTS, type ScoreWeightKey } from "@dineai/config";
import type { Intent, LearnedTaste, Restaurant, ScoreBreakdown, Slot } from "@dineai/types";
import { clamp, minutesOf } from "@dineai/utils";

export interface Rankable {
  restaurant: Restaurant;
  distanceKm: number;
  slots: Slot[];
  relaxed: boolean;
}

function overlap(wanted: string[], owned: string[]): number {
  if (wanted.length === 0) return 0;
  const set = new Set(owned);
  return wanted.filter((item) => set.has(item)).length / wanted.length;
}

function affinity(keys: string[], table: Record<string, number>): number | null {
  const values = keys.map((key) => table[key]).filter((value): value is number => value != null);
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function unitToScore(value: number): number {
  return clamp(Math.round(50 + value * 50), 0, 100);
}

export function scoreCandidate(
  item: Rankable,
  intent: Intent,
  taste: LearnedTaste,
  weights: Record<ScoreWeightKey, number> = SCORE_WEIGHTS,
): { matchScore: number; breakdown: ScoreBreakdown } {
  const { restaurant } = item;
  const cuisineHit = overlap(intent.cuisines, restaurant.cuisines);
  const atmosphereHit = overlap(intent.atmospheres, restaurant.atmospheres);
  const featureHit = overlap(intent.features, restaurant.features);

  let intentScore = 62;
  const intentParts: number[] = [];
  if (intent.cuisines.length) intentParts.push(cuisineHit * 100);
  if (intent.atmospheres.length) intentParts.push(atmosphereHit * 100);
  if (intent.features.length) intentParts.push(featureHit * 100);
  if (intent.neighborhood) {
    intentParts.push(restaurant.neighborhood.toLowerCase() === intent.neighborhood.toLowerCase() ? 100 : 25);
  }
  if (intentParts.length) intentScore = intentParts.reduce((a, b) => a + b, 0) / intentParts.length;

  const cuisineAffinity = affinity(restaurant.cuisines, taste.cuisines);
  const atmosphereAffinity = affinity(restaurant.atmospheres, taste.atmospheres);
  const personalParts = [cuisineAffinity, atmosphereAffinity].filter((v): v is number => v != null);
  const personalScore = personalParts.length
    ? personalParts.reduce((sum, value) => sum + unitToScore(value), 0) / personalParts.length
    : 55;

  let cuisineScore = 70;
  if (intent.cuisines.length) cuisineScore = cuisineHit * 100;
  else if (Object.keys(taste.cuisines).length) {
    cuisineScore = cuisineAffinity == null ? 50 : unitToScore(cuisineAffinity);
  }

  const budgetMax = intent.budgetMax ?? taste.priceMax;
  const budgetMin = intent.budgetMin ?? taste.priceMin;
  let priceScore = 68;
  const mid = (restaurant.typicalSpendMin + restaurant.typicalSpendMax) / 2;
  if (budgetMax != null || budgetMin != null) {
    const low = budgetMin ?? 0;
    const high = budgetMax ?? budgetMin ?? mid;
    if (mid >= low && mid <= high) priceScore = 100;
    else {
      const gap = mid < low ? low - mid : mid - high;
      priceScore = clamp(100 - gap * 2.2, 15, 100);
    }
  }

  let atmosphereScore = 68;
  if (intent.atmospheres.length) atmosphereScore = atmosphereHit * 100;
  else if (Object.keys(taste.atmospheres).length) {
    atmosphereScore = atmosphereAffinity == null ? 55 : unitToScore(atmosphereAffinity);
  }

  const distanceCap = intent.maxDistanceKm ?? 8;
  const distanceScore = clamp(100 - (item.distanceKm / distanceCap) * 100, 0, 100);

  let availabilityScore = 40;
  const available = item.slots.filter((slot) => slot.available);
  if (intent.time && available.length) {
    const target = minutesOf(intent.time);
    const best = Math.min(...available.map((slot) => Math.abs(minutesOf(slot.time) - target)));
    availabilityScore = best <= 15 ? 100 : best <= 30 ? 88 : best <= 60 ? 74 : 58;
    if (item.relaxed) availabilityScore = Math.min(availabilityScore, 64);
  } else if (available.length) {
    availabilityScore = 80;
  }

  const breakdown: ScoreBreakdown = {
    intent: Math.round(intentScore),
    personal: Math.round(personalScore),
    cuisine: Math.round(cuisineScore),
    price: Math.round(priceScore),
    atmosphere: Math.round(atmosphereScore),
    distance: Math.round(distanceScore),
    availability: Math.round(availabilityScore),
  };

  const weightSum = Object.values(weights).reduce((sum, value) => sum + value, 0) || 1;
  const matchScore =
    (breakdown.intent * weights.intent +
      breakdown.personal * weights.personal +
      breakdown.cuisine * weights.cuisine +
      breakdown.price * weights.price +
      breakdown.atmosphere * weights.atmosphere +
      breakdown.distance * weights.distance +
      breakdown.availability * weights.availability) /
    weightSum;

  return { matchScore: Math.round(clamp(matchScore, 0, 100)), breakdown };
}

import { SCORE_WEIGHTS, type ScoreWeightKey } from "@dineai/config";
import type { Intent, LearnedTaste, Preferences, Recommendation, Restaurant, Slot } from "@dineai/types";
import { emptyTaste } from "@dineai/types";
import {
  generateSlots,
  haversineKm,
  isOpenAt,
  mealWindow,
  nearestSlots,
  round1,
  slotsInRange,
  type BookingHold,
} from "@dineai/utils";
import { explainMatch, type Explanation } from "./explain";
import { scoreCandidate } from "./score";
import { mergeTaste, statedPreferences, type TasteEvent, learnTaste } from "./taste";

export interface PipelineInput {
  query?: string;
  intent: Intent;
  restaurants: Restaurant[];
  preferences: Preferences | null;
  events: TasteEvent[];
  origin: { latitude: number; longitude: number };
  holds?: BookingHold[];
  weights?: Record<ScoreWeightKey, number>;
  hiddenRestaurantIds?: string[];
  limit?: number;
}

export interface PipelineResult {
  recommendations: Array<Recommendation & { restaurant: Restaurant; explanation: Explanation }>;
  taste: LearnedTaste;
  relaxed: boolean;
  candidateCount: number;
}

interface Prepared {
  restaurant: Restaurant;
  distanceKm: number;
  slots: Slot[];
  relaxed: boolean;
}

function dietaryOk(restaurant: Restaurant, dietary: string[]): boolean {
  return dietary.every((need) => restaurant.dietary.includes(need));
}

function budgetOk(restaurant: Restaurant, intent: Intent): boolean {
  if (intent.budgetMax == null) return true;
  return restaurant.typicalSpendMin <= intent.budgetMax * 1.05;
}

function prepare(
  restaurants: Restaurant[],
  intent: Intent,
  origin: PipelineInput["origin"],
  holds: BookingHold[],
  hidden: Set<string>,
  windowMinutes: number,
): Prepared[] {
  const prepared: Prepared[] = [];
  for (const restaurant of restaurants) {
    if (!restaurant.published) continue;
    if (hidden.has(restaurant.id)) continue;
    if (intent.excludeCuisines.some((id) => restaurant.cuisines.includes(id))) continue;
    if (intent.cuisineHard && intent.cuisines.length) {
      if (!intent.cuisines.some((id) => restaurant.cuisines.includes(id))) continue;
    }
    if (!dietaryOk(restaurant, intent.dietary)) continue;
    if (!budgetOk(restaurant, intent)) continue;
    if (intent.neighborhood && restaurant.neighborhood.toLowerCase() !== intent.neighborhood.toLowerCase()) {
      continue;
    }
    const distanceKm = haversineKm(origin, restaurant);
    if (intent.maxDistanceKm != null && distanceKm > intent.maxDistanceKm) continue;

    let slots: Slot[] = [];
    let relaxed = false;
    if (intent.date) {
      if (intent.time && !isOpenAt(restaurant.openingHours, intent.date, intent.time) && windowMinutes <= 60) {
        const slotsAll = generateSlots({
          restaurantId: restaurant.id,
          hours: restaurant.openingHours,
          date: intent.date,
          partySize: intent.partySize ?? 2,
          holds,
        });
        const near = nearestSlots(slotsAll, intent.time, windowMinutes);
        if (near.length === 0) continue;
        slots = near.slice(0, 4);
        relaxed = windowMinutes > 60;
      } else {
        const slotsAll = generateSlots({
          restaurantId: restaurant.id,
          hours: restaurant.openingHours,
          date: intent.date,
          partySize: intent.partySize ?? 2,
          holds,
        });
        if (intent.time) {
          const near = nearestSlots(slotsAll, intent.time, windowMinutes);
          if (near.length === 0) continue;
          slots = near.slice(0, 4);
          relaxed = windowMinutes > 60 || !isOpenAt(restaurant.openingHours, intent.date, intent.time);
        } else if (intent.meal) {
          const window = mealWindow(intent.meal);
          slots = slotsInRange(slotsAll, window.start, window.end).slice(0, 4);
          if (slots.length === 0) continue;
        } else {
          slots = slotsAll.filter((slot) => slot.available).slice(0, 4);
          if (slots.length === 0) continue;
        }
      }
      if (intent.openLate) {
        const late = slots.some((slot) => slot.time >= "22:00");
        const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
        const closesLate = weekdays.some((day) =>
          (restaurant.openingHours[day] ?? []).some((range) => range.close >= "23:30" || range.close < "06:00"),
        );
        if (!late && !closesLate) continue;
      }
    }

    prepared.push({ restaurant, distanceKm: round1(distanceKm), slots, relaxed });
  }
  return prepared;
}

export function runRecommendationPipeline(input: PipelineInput): PipelineResult {
  const learned = learnTaste(input.events, new Map(input.restaurants.map((r) => [r.id, r])));
  const taste = mergeTaste(learned, statedPreferences(input.preferences));
  const hidden = new Set(input.hiddenRestaurantIds ?? []);
  const holds = input.holds ?? [];

  let pool = prepare(input.restaurants, input.intent, input.origin, holds, hidden, 60);
  let relaxed = false;
  if (pool.length < 3 && input.intent.time) {
    const wider = prepare(input.restaurants, input.intent, input.origin, holds, hidden, 120);
    if (wider.length > pool.length) {
      pool = wider;
      relaxed = true;
    }
  }
  if (pool.length < 3 && input.intent.maxDistanceKm != null) {
    const widerIntent = { ...input.intent, maxDistanceKm: input.intent.maxDistanceKm * 1.8 };
    const wider = prepare(input.restaurants, widerIntent, input.origin, holds, hidden, 120);
    if (wider.length > pool.length) {
      pool = wider;
      relaxed = true;
    }
  }

  const ranked = pool
    .map((item) => {
      const scored = scoreCandidate(item, input.intent, taste, input.weights ?? SCORE_WEIGHTS);
      const explanation = explainMatch({
        restaurant: item.restaurant,
        intent: input.intent,
        taste,
        breakdown: scored.breakdown,
        slots: item.slots,
        distanceKm: item.distanceKm,
      });
      return { item, scored, explanation };
    })
    .sort((a, b) => b.scored.matchScore - a.scored.matchScore || a.item.distanceKm - b.item.distanceKm);

  const limit = input.limit ?? 5;
  const recommendations = ranked.slice(0, Math.min(limit, 5)).map((row, index) => ({
    restaurantId: row.item.restaurant.id,
    restaurant: row.item.restaurant,
    matchScore: row.scored.matchScore,
    reasons: row.explanation.reasons,
    tradeoffs: row.explanation.tradeoffs,
    summary: row.explanation.summary,
    scoreBreakdown: row.scored.breakdown,
    slots: row.item.slots,
    distanceKm: row.item.distanceKm,
    relaxed: row.item.relaxed || relaxed,
    position: index + 1,
    explanation: row.explanation,
  }));

  return {
    recommendations,
    taste,
    relaxed,
    candidateCount: pool.length,
  };
}

export function emptyLearnedTaste(): LearnedTaste {
  return emptyTaste();
}

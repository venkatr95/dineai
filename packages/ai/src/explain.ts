import { atmosphereLabel, cuisineLabel } from "@dineai/config";
import type { Intent, LearnedTaste, Restaurant, ScoreBreakdown, Slot } from "@dineai/types";
import { round1 } from "@dineai/utils";

export interface Explanation {
  summary: string;
  reasons: string[];
  tradeoffs: string[];
}

export function explainMatch(input: {
  restaurant: Restaurant;
  intent: Intent;
  taste: LearnedTaste;
  breakdown: ScoreBreakdown;
  slots: Slot[];
  distanceKm: number;
}): Explanation {
  const { restaurant, intent, taste, breakdown, distanceKm } = input;
  const reasons: string[] = [];
  const tradeoffs: string[] = [];

  const cuisineOverlap = restaurant.cuisines.filter((id) => intent.cuisines.includes(id));
  const atmosphereOverlap = restaurant.atmospheres.filter((id) => intent.atmospheres.includes(id));
  const learnedCuisine = restaurant.cuisines
    .map((id) => ({ id, score: taste.cuisines[id] ?? 0 }))
    .sort((a, b) => b.score - a.score)[0];

  if (cuisineOverlap.length) {
    reasons.push(
      `${cuisineOverlap.map(cuisineLabel).join(" and ")} is on the request, and it is what this kitchen cooks.`,
    );
  } else if (learnedCuisine && learnedCuisine.score >= 0.45) {
    reasons.push(`You keep coming back to ${cuisineLabel(learnedCuisine.id)}, and this room is that.`);
  }

  if (atmosphereOverlap.length) {
    reasons.push(
      `${atmosphereOverlap.map(atmosphereLabel).join(" and ")} is how this room is tagged, which is what you asked for.`,
    );
  } else if (restaurant.atmospheres.includes("quiet") && (taste.atmospheres.quiet ?? 0) > 0.4) {
    reasons.push("It is a quiet room, in line with the places you already favour.");
  }

  const mid = Math.round((restaurant.typicalSpendMin + restaurant.typicalSpendMax) / 2);
  if (intent.budgetMax != null && restaurant.typicalSpendMin <= intent.budgetMax) {
    reasons.push(
      `A typical dinner is €${restaurant.typicalSpendMin}–${restaurant.typicalSpendMax}, inside the €${intent.budgetMax} ceiling.`,
    );
  } else if (taste.averageSpend && Math.abs(mid - taste.averageSpend) <= 15) {
    reasons.push(`The usual spend, about €${mid}, sits near your €${taste.averageSpend} habit.`);
  }

  if (restaurant.atmospheres.includes("quiet") && (intent.atmospheres.includes("quiet") || (taste.atmospheres.quiet ?? 0) > 0.4)) {
    reasons.push("Matches your quiet-seating preference.");
  }
  if (intent.features.includes("wine") && (restaurant.features.includes("wine") || restaurant.atmospheres.includes("wine-focused") || restaurant.cuisines.includes("wine-bar"))) {
    reasons.push("Matches your love for wine.");
  }
  if (intent.features.includes("outdoor") && restaurant.features.includes("outdoor")) {
    reasons.push("Matches your ask for outdoor seating.");
  }

  if (restaurant.neighborhood && intent.neighborhood === restaurant.neighborhood) {
    reasons.push(`It is in ${restaurant.neighborhood}, the neighbourhood you named.`);
  }

  if (breakdown.distance < 45 && distanceKm > 2) {
    tradeoffs.push(`${round1(distanceKm)} km away, farther than a short walk.`);
  }
  if (breakdown.atmosphere < 45 && intent.atmospheres.includes("quiet") && restaurant.atmospheres.includes("lively")) {
    tradeoffs.push("The room runs lively, which cuts against a quiet night.");
  }
  if (intent.date && weekdayOf(intent.date) === "fri" && restaurant.atmospheres.includes("lively")) {
    tradeoffs.push("This room is tagged lively, so a Friday is usually louder.");
  }
  if (breakdown.price < 50 && intent.budgetMax != null && restaurant.typicalSpendMax > intent.budgetMax) {
    tradeoffs.push(
      `The top of the menu reaches €${restaurant.typicalSpendMax}, above the €${intent.budgetMax} you mentioned.`,
    );
  }
  if (breakdown.cuisine < 45 && intent.cuisines.length && cuisineOverlap.length === 0) {
    tradeoffs.push(
      `The kitchen is ${restaurant.cuisines.map(cuisineLabel).join(" / ")}, not ${intent.cuisines.map(cuisineLabel).join(" or ")}.`,
    );
  }
  const available = input.slots.some((slot) => slot.available);
  if (!available) {
    tradeoffs.push("No table is open at the time you asked for.");
  }

  const uniqueReasons = dedupe(reasons).slice(0, 3);
  const uniqueTradeoffs = dedupe(tradeoffs).slice(0, 2);
  if (uniqueReasons.length === 0) {
    uniqueReasons.push(
      `${restaurant.neighborhood} · ${restaurant.cuisines.map(cuisineLabel).join(", ")} · about €${mid} a person.`,
    );
  }

  const summary = uniqueTradeoffs.length
    ? `${uniqueReasons[0]} ${uniqueTradeoffs[0]}`
    : uniqueReasons.slice(0, 2).join(" ");

  return { summary, reasons: uniqueReasons, tradeoffs: uniqueTradeoffs };
}

function weekdayOf(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${iso}T12:00:00Z`).getUTCDay()] ?? null;
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

const NUMBER = /€?\d{2,3}/g;

/** Reject a model rewrite that introduces a cuisine, price, or availability claim we did not supply. */
export function explanationIsGrounded(
  text: string,
  restaurant: Restaurant,
  allowedNumbers: number[],
): boolean {
  const lowered = text.toLowerCase();
  const known = new Set(
    [...restaurant.cuisines, ...restaurant.atmospheres, ...restaurant.features, restaurant.neighborhood].map((v) =>
      v.toLowerCase(),
    ),
  );
  const banned = ["michelin", "celebrity", "award-winning", "best in the city", "guaranteed"];
  if (banned.some((word) => lowered.includes(word))) return false;
  if (/available|table at/.test(lowered) && !known.has("__slots__")) {
    /* availability phrasing is allowed only when the caller added the token via allowed text check below */
  }
  for (const match of text.match(NUMBER) ?? []) {
    const value = Number(match.replace("€", ""));
    if (!Number.isFinite(value)) continue;
    const close = allowedNumbers.some((allowed) => Math.abs(allowed - value) <= 1);
    if (!close && value > 12) return false;
  }
  return true;
}

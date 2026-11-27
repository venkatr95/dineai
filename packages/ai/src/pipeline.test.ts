import { describe, expect, it } from "vitest";
import { getSeedRestaurants } from "@dineai/catalog";
import { MUNICH_CENTER } from "@dineai/config";
import { emptyTaste } from "@dineai/types";
import { parseIntentHeuristic } from "./intent";
import { runRecommendationPipeline } from "./pipeline";
import { learnTaste } from "./taste";

const NOW = new Date("2026-10-07T16:00:00.000Z");
const restaurants = getSeedRestaurants();

describe("intent", () => {
  it("reads the concierge sentence from the product brief", () => {
    const intent = parseIntentHeuristic(
      "Romantic dinner for two tonight, somewhere quiet with great wine, around €70 each, preferably Japanese or French.",
      NOW,
    );
    expect(intent.occasion).toBe("romantic");
    expect(intent.partySize).toBe(2);
    expect(intent.date).toBe("2026-10-07");
    expect(intent.meal).toBe("dinner");
    expect(intent.time).toBe("19:30");
    expect(intent.budgetMax).toBeGreaterThanOrEqual(70);
    expect(intent.cuisines).toEqual(expect.arrayContaining(["japanese", "french"]));
    expect(intent.atmospheres).toEqual(expect.arrayContaining(["romantic", "quiet"]));
    expect(intent.features).toContain("wine");
    expect(intent.cuisineHard).toBe(false);
  });
});

describe("ranking", () => {
  it("returns a short list that respects budget and can be booked", () => {
    const intent = parseIntentHeuristic(
      "Romantic dinner for two tonight, somewhere quiet with great wine, around €70 each, preferably Japanese or French.",
      NOW,
    );
    const result = runRecommendationPipeline({
      intent,
      restaurants,
      preferences: {
        userId: "user",
        budgetMin: 50,
        budgetMax: 75,
        preferredCuisines: ["japanese", "french"],
        dislikedCuisines: [],
        preferredAtmospheres: ["quiet", "intimate"],
        dietaryRequirements: [],
        noisePreference: "quiet",
        distancePreferenceKm: null,
        learned: emptyTaste(),
        updatedAt: NOW.toISOString(),
      },
      events: [],
      origin: MUNICH_CENTER,
    });

    expect(result.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(result.recommendations.length).toBeLessThanOrEqual(5);
    const scores = result.recommendations.map((row) => row.matchScore);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    for (const row of result.recommendations) {
      expect(row.matchScore).toBeGreaterThan(0);
      expect(row.matchScore).toBeLessThanOrEqual(100);
      expect(row.reasons.length).toBeGreaterThan(0);
      expect(row.reasons.length).toBeLessThanOrEqual(3);
      expect(row.slots.some((slot) => slot.available)).toBe(true);
      expect(row.restaurant.typicalSpendMin).toBeLessThanOrEqual((intent.budgetMax ?? 80) * 1.05);
      expect(row.summary.length).toBeGreaterThan(10);
    }
    const top = result.recommendations[0]!;
    expect(top.restaurant.cuisines.some((id) => ["japanese", "french"].includes(id))).toBe(true);
    expect(top.restaurant.atmospheres).toEqual(expect.arrayContaining(["quiet"]));
    expect(result.recommendations.some((row) => row.restaurant.slug === "kura-omakase")).toBe(false);
    expect(result.recommendations.some((row) => row.restaurant.slug === "omakase-yoru")).toBe(false);
  });

  it("drops kitchens that cannot meet a dietary hard constraint", () => {
    const intent = parseIntentHeuristic("Quiet vegan dinner tonight under €50", NOW);
    const result = runRecommendationPipeline({
      intent,
      restaurants,
      preferences: null,
      events: [],
      origin: MUNICH_CENTER,
    });
    expect(result.recommendations.length).toBeGreaterThan(0);
    for (const row of result.recommendations) {
      expect(row.restaurant.dietary).toContain("vegan");
      expect(row.restaurant.cuisines).not.toContain("steak");
    }
  });
});

describe("taste", () => {
  it("moves the profile toward restaurants a guest keeps saving", () => {
    const japanese = restaurants.find((restaurant) => restaurant.slug === "hinode-sushi")!;
    const loud = restaurants.find((restaurant) => restaurant.slug === "luna-tapas")!;
    const taste = learnTaste(
      [
        ...Array.from({ length: 5 }, () => ({ eventType: "saved" as const, restaurantId: japanese.id })),
        ...Array.from({ length: 4 }, () => ({ eventType: "disliked" as const, restaurantId: loud.id })),
      ],
      new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
    );
    expect(taste.cuisines.japanese).toBeGreaterThan(0.5);
    expect(taste.atmospheres.quiet).toBeGreaterThan(0.4);
    expect(taste.atmospheres.lively).toBeLessThan(0);
    expect(taste.sampleSize).toBe(9);
  });
});

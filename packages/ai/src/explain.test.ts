import { describe, expect, it } from "vitest";
import { getSeedRestaurants } from "@dineai/catalog";
import { emptyTaste, type Intent } from "@dineai/types";
import { explainMatch } from "./explain";

const restaurants = getSeedRestaurants();
const jardin = restaurants.find((row) => row.slug === "le-jardin")!;
const luna = restaurants.find((row) => row.slug === "luna-tapas")!;
const breakdown = { intent: 80, personal: 80, cuisine: 80, price: 80, atmosphere: 80, distance: 80, availability: 80 };
const slots = [{ time: "19:30", available: true, partySize: 2 }];

function intent(patch: Partial<Intent>): Intent {
  return {
    rawQuery: "dinner",
    occasion: null,
    partySize: 2,
    date: "2026-10-08",
    time: "19:30",
    meal: "dinner",
    budgetMin: null,
    budgetMax: null,
    cuisines: [],
    excludeCuisines: [],
    atmospheres: [],
    dietary: [],
    features: [],
    neighborhood: null,
    openLate: false,
    maxDistanceKm: null,
    cuisineHard: false,
    ...patch,
  };
}

describe("explainMatch", () => {
  it("names quiet seating and wine when those are the ask", () => {
    const explained = explainMatch({
      restaurant: jardin,
      intent: intent({ atmospheres: ["quiet"], features: ["wine"] }),
      taste: emptyTaste(),
      breakdown,
      slots,
      distanceKm: 0.4,
    });
    expect(explained.reasons).toContain("Matches your quiet-seating preference.");
    expect(explained.reasons).toContain("Matches your love for wine.");
  });

  it("says a lively room is louder on Friday", () => {
    const explained = explainMatch({
      restaurant: luna,
      intent: intent({ date: "2026-10-09", cuisines: ["spanish"], atmospheres: ["lively"] }),
      taste: emptyTaste(),
      breakdown,
      slots,
      distanceKm: 0.4,
    });
    expect(explained.tradeoffs).toContain("This room is tagged lively, so a Friday is usually louder.");
  });
});

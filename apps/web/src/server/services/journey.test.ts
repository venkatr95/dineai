import { afterEach, describe, expect, it } from "vitest";
import { createMemoryStore } from "../store/demo";
import { login, saveOnboarding, signup, verifyEmailToken } from "./accounts";
import { createBooking } from "./booking";
import { createRecommendations, listSaved, recordEvent, tasteProfile } from "./concierge";
import { exportAccount } from "./ops";

const originalIntent = process.env.DINEAI_LLM_INTENT;
const originalExplain = process.env.DINEAI_LLM_EXPLANATIONS;

afterEach(() => {
  process.env.DINEAI_LLM_INTENT = originalIntent;
  process.env.DINEAI_LLM_EXPLANATIONS = originalExplain;
});

describe("guest journey", () => {
  it("verifies, learns a taste, and books a real slot", async () => {
    process.env.DINEAI_LLM_INTENT = "0";
    process.env.DINEAI_LLM_EXPLANATIONS = "0";
    const store = createMemoryStore();
    const signed = await signup(store, {
      email: "ada@example.com",
      password: "tablesplease1",
      fullName: "Ada Marin",
    });
    expect(signed.devLink).toContain("token=");
    const token = new URL(signed.devLink!).searchParams.get("token");
    const verified = await verifyEmailToken(store, token!);
    const loggedIn = await login(store, { email: "ada@example.com", password: "tablesplease1" });
    expect(loggedIn.id).toBe(verified.id);
    const actor = { id: loggedIn.id, role: "user" as const, emailVerified: true };
    await saveOnboarding(store, actor, {
      fullName: "Ada Marin",
      city: "Munich",
      budgetMin: 40,
      budgetMax: 80,
      preferredCuisines: ["french", "japanese"],
      dislikedCuisines: ["mexican"],
      preferredAtmospheres: ["quiet", "romantic"],
      dietaryRequirements: [],
      noisePreference: "quiet",
      distancePreferenceKm: null,
    });

    const first = await createRecommendations(store, actor, {
      query: "Romantic dinner for two tonight, somewhere quiet with great wine, around €70 each, preferably Japanese or French.",
    });
    expect(first.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(first.recommendations.length).toBeLessThanOrEqual(5);
    const scores = first.recommendations.map((row) => row.matchScore);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    const pick = first.recommendations[0]!;
    expect(pick.reasons.length).toBeGreaterThan(0);
    const slot = pick.slots.find((item) => item.available);
    expect(slot).toBeTruthy();
    const date = first.intent.date;
    expect(date).toBeTruthy();
    if (!date || !slot) throw new Error("Expected a dated, open slot.");

    const booking = await createBooking(store, actor, {
      restaurantId: pick.restaurant.id,
      date,
      time: slot.time,
      partySize: 2,
      notes: "Window, if they have one",
      searchId: first.searchId,
    });
    expect(booking.status).toBe("confirmed");
    expect(booking.referenceCode.startsWith("DN-")).toBe(true);

    await expect(
      createBooking(store, actor, {
        restaurantId: pick.restaurant.id,
        date,
        time: slot.time,
        partySize: 8,
      }),
    ).rejects.toMatchObject({ code: "duplicate" });

    await recordEvent(store, actor, { restaurantId: pick.restaurant.id, eventType: "saved" });
    const saved = await listSaved(store, actor);
    expect(saved.map((restaurant) => restaurant.id)).toContain(pick.restaurant.id);
    const taste = await tasteProfile(store, actor);
    expect(taste.learned.sampleSize).toBeGreaterThan(0);

    const exported = await exportAccount(store, actor);
    expect(exported.bookings).toHaveLength(1);
    expect(exported.user.email).toBe("ada@example.com");
    expect(JSON.stringify(exported)).not.toContain("passwordHash");
  });
});

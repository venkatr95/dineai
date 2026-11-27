import { randomUUID } from "node:crypto";
import {
  parseIntentHeuristic,
  polishExplanation,
  refineIntent,
  runRecommendationPipeline,
  learnTaste,
  type TasteEvent,
} from "@dineai/ai";
import { FREE_SEARCHES_PER_MONTH, LAUNCH_CITY, MUNICH_CENTER, type ScoreWeightKey } from "@dineai/config";
import {
  EventInputSchema,
  FeedbackInputSchema,
  RecommendRequestSchema,
  ReviewInputSchema,
  TravelInputSchema,
  type Intent,
  type Restaurant,
} from "@dineai/types";
import { addDays, generateSlots, tablePathOf, zonedParts } from "@dineai/utils";
import type { Actor, Booking, UserEvent } from "../domain";
import { HttpError } from "../errors";
import { directoryContactFor, mergeDirectoryContact } from "../food-catalog";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";

function publicRestaurant(restaurant: Restaurant): Restaurant {
  return { ...restaurant, managerUserId: null };
}

async function flag(store: Store, key: string): Promise<boolean> {
  const flags = await store.listFlags();
  return flags.find((item) => item.key === key)?.enabled ?? false;
}

function monthStartIso(): string {
  const parts = zonedParts(new Date());
  return `${parts.isoDate.slice(0, 8)}01T00:00:00.000Z`;
}

export async function createRecommendations(store: Store, actor: Actor | null, input: unknown) {
  const parsed = RecommendRequestSchema.parse(input);
  const user = actor ? await store.getUser(actor.id) : null;
  if (user && (await flag(store, "premium_limits")) && user.plan !== "plus") {
    const searches = await store.listSearches(user.id);
    const used = searches.filter((search) => search.createdAt >= monthStartIso()).length;
    if (used >= FREE_SEARCHES_PER_MONTH) {
      throw new HttpError(
        402,
        "upgrade_required",
        `Free includes ${FREE_SEARCHES_PER_MONTH} concierge searches a month. DineAI Plus removes the limit.`,
      );
    }
  }

  let intent = parsed.intent ?? parseIntentHeuristic(parsed.query);
  let intentSource: "heuristic" | "llm" = "heuristic";
  if (!parsed.intent && (await flag(store, "llm_intent"))) {
    const refined = await refineIntent(intent);
    intent = refined.intent;
    intentSource = refined.source;
  }
  if (parsed.partySize) intent = { ...intent, partySize: parsed.partySize };

  const preferences = user ? await store.getPreferences(user.id) : null;
  if (preferences) {
    const dietary = Array.from(new Set([...intent.dietary, ...preferences.dietaryRequirements]));
    intent = {
      ...intent,
      dietary,
      maxDistanceKm: intent.maxDistanceKm ?? preferences.distancePreferenceKm,
    };
  }

  const restaurants = await store.listRestaurants({ city: LAUNCH_CITY, published: true });
  const events = user ? await store.listEvents(user.id) : [];
  const hidden = events
    .filter((event) => event.eventType === "disliked" || event.eventType === "hidden")
    .map((event) => event.restaurantId);
  const bookings = await store.listBookings();
  const weights = await store.getWeights();
  const origin = parsed.location ?? MUNICH_CENTER;
  let result = runRecommendationPipeline({
    intent,
    restaurants,
    preferences,
    events: events.map(toTaste),
    origin,
    holds: bookings,
    weights,
    hiddenRestaurantIds: hidden,
  });

  if (await flag(store, "llm_explanations")) {
    result = {
      ...result,
      recommendations: await Promise.all(
        result.recommendations.map(async (row) => {
          const polished = await polishExplanation(
            row.restaurant,
            { summary: row.summary, reasons: row.reasons, tradeoffs: row.tradeoffs },
            row.slots.some((slot) => slot.available),
            (input as any).language || "en"
          );
          return { ...row, ...polished };
        }),
      ),
    };
  }

  const searchId = randomUUID();
  const now = new Date().toISOString();
  await store.addSearch({
    id: searchId,
    userId: user?.id ?? null,
    query: parsed.query,
    parsedIntent: intent,
    latitude: origin.latitude,
    longitude: origin.longitude,
    createdAt: now,
  });
  await store.addRecommendations(
    result.recommendations.map((row) => ({
      id: randomUUID(),
      searchId,
      userId: user?.id ?? null,
      restaurantId: row.restaurantId,
      matchScore: row.matchScore,
      scoreBreakdown: row.scoreBreakdown,
      explanation: row.summary,
      reasons: row.reasons,
      tradeoffs: row.tradeoffs,
      position: row.position,
      createdAt: now,
    })),
  );
  if (user) {
    await store.track({
      id: newId(),
      userId: user.id,
      name: "search",
      properties: { results: result.recommendations.length },
      createdAt: now,
    });
  }

  const contacts = await store.listRestaurantContacts();
  const contactById = new Map(contacts.map((contact) => [contact.restaurantId, contact]));
  const recommendations = [];
  for (const row of result.recommendations) {
    const food = await directoryContactFor(row.restaurant.id);
    const contact = mergeDirectoryContact(row.restaurant.id, contactById.get(row.restaurant.id) ?? null, food ?? {
      phone: row.restaurant.phone,
      email: null,
      website: row.restaurant.website,
    });
    recommendations.push({
      restaurant: publicRestaurant(row.restaurant),
      matchScore: row.matchScore,
      reasons: row.reasons,
      tradeoffs: row.tradeoffs,
      summary: row.summary,
      scoreBreakdown: row.scoreBreakdown,
      slots: row.slots,
      distanceKm: row.distanceKm,
      relaxed: row.relaxed,
      position: row.position,
      tablePath: tablePathOf(
        row.restaurant,
        contact,
        row.slots.some((slot) => slot.available),
      ),
    });
  }

  return {
    searchId,
    intent,
    intentSource,
    relaxed: result.relaxed,
    candidateCount: result.candidateCount,
    city: LAUNCH_CITY,
    recommendations,
  };
}

function toTaste(event: UserEvent): TasteEvent {
  return { eventType: event.eventType, restaurantId: event.restaurantId, metadata: event.metadata };
}

export async function recordEvent(store: Store, actor: Actor | null, input: unknown) {
  const user = requireUser(actor);
  const parsed = EventInputSchema.parse(input);
  const restaurant = await store.getRestaurant(parsed.restaurantId);
  if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
  const now = new Date().toISOString();
  if (parsed.eventType === "unsaved") {
    const events = await store.listEvents(user.id);
    const previous = [...events].reverse().find((event) => event.restaurantId === restaurant.id && event.eventType === "saved");
    if (previous) {
      await store.addEvent({
        id: randomUUID(),
        userId: user.id,
        restaurantId: restaurant.id,
        eventType: "unsaved",
        metadata: {},
        searchId: parsed.searchId ?? null,
        createdAt: now,
      });
    }
  } else {
    await store.addEvent({
      id: randomUUID(),
      userId: user.id,
      restaurantId: restaurant.id,
      eventType: parsed.eventType,
      metadata: parsed.metadata ?? {},
      searchId: parsed.searchId ?? null,
      createdAt: now,
    });
  }
  await refreshTaste(store, user.id);
  return { ok: true };
}

async function refreshTaste(store: Store, userId: string) {
  const events = await store.listEvents(userId);
  const ids = [...new Set(events.map((event) => event.restaurantId))];
  const [restaurants, preferences] = await Promise.all([
    store.listRestaurants({ ids }),
    store.getPreferences(userId),
  ]);
  const learned = learnTaste(
    events.map(toTaste),
    new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
  );
  if (!preferences) return learned;
  await store.savePreferences({ ...preferences, learned, updatedAt: new Date().toISOString() });
  return learned;
}

export async function tasteProfile(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const preferences = await store.getPreferences(user.id);
  const learned = await refreshTaste(store, user.id);
  return { preferences, learned };
}

export async function listSaved(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const events = await store.listEvents(user.id);
  const saved = new Set<string>();
  for (const event of events) {
    if (event.eventType === "saved") saved.add(event.restaurantId);
    if (event.eventType === "unsaved") saved.delete(event.restaurantId);
  }
  const restaurants = await store.listRestaurants({ ids: [...saved] });
  return restaurants.map(publicRestaurant);
}

export async function history(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const searches = (await store.listSearches(user.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
  const recommendations = await store.listRecommendations();
  const visible = recommendations.filter((row) => searches.some((search) => search.id === row.searchId));
  const restaurants = await store.listRestaurants({ ids: [...new Set(visible.map((row) => row.restaurantId))] });
  return searches.map((search) => ({
    ...search,
    recommendations: recommendations
      .filter((row) => row.searchId === search.id)
      .sort((a, b) => a.position - b.position)
      .map((row) => ({
        ...row,
        restaurantName: restaurants.find((restaurant) => restaurant.id === row.restaurantId)?.name ?? "Restaurant",
      })),
  }));
}

export async function availability(store: Store, input: {
  restaurantIds: string[];
  date: string;
  partySize: number;
}) {
  const bookings = await store.listBookings();
  const restaurants = await store.listRestaurants({ ids: input.restaurantIds });
  return input.restaurantIds.map((id) => {
    const restaurant = restaurants.find((row) => row.id === id);
    if (!restaurant) return { restaurantId: id, slots: [] };
    return {
      restaurantId: id,
      slots: generateSlots({
        restaurantId: id,
        hours: restaurant.openingHours,
        date: input.date,
        partySize: input.partySize,
        holds: bookings,
      }),
    };
  });
}

export async function leaveFeedback(store: Store, actor: Actor | null, input: unknown) {
  const user = requireUser(actor);
  const parsed = FeedbackInputSchema.parse(input);
  const now = new Date().toISOString();
  await store.addFeedback({
    id: randomUUID(),
    userId: user.id,
    restaurantId: parsed.restaurantId,
    searchId: parsed.searchId ?? null,
    useful: parsed.useful,
    reason: parsed.reason ?? "",
    createdAt: now,
  });
  await store.addEvent({
    id: randomUUID(),
    userId: user.id,
    restaurantId: parsed.restaurantId,
    eventType: parsed.useful ? "feedback_yes" : "feedback_no",
    metadata: { reason: parsed.reason ?? "" },
    searchId: parsed.searchId ?? null,
    createdAt: now,
  });
  await refreshTaste(store, user.id);
  return { ok: true };
}

export async function leaveReview(store: Store, actor: Actor | null, input: unknown) {
  const user = requireUser(actor);
  const parsed = ReviewInputSchema.parse(input);
  const now = new Date().toISOString();
  await store.addReview({
    id: randomUUID(),
    userId: user.id,
    restaurantId: parsed.restaurantId,
    bookingId: parsed.bookingId ?? null,
    rating: parsed.rating,
    body: parsed.body,
    createdAt: now,
  });
  await store.addEvent({
    id: randomUUID(),
    userId: user.id,
    restaurantId: parsed.restaurantId,
    eventType: "rated",
    metadata: { rating: parsed.rating },
    searchId: null,
    createdAt: now,
  });
  await refreshTaste(store, user.id);
  return { ok: true };
}

export async function planTravel(store: Store, actor: Actor | null, input: unknown) {
  const user = requireUser(actor);
  if (!(await flag(store, "travel_planner"))) {
    throw new HttpError(404, "disabled", "The travel planner is turned off.");
  }
  const account = await store.getUser(user.id);
  if ((await flag(store, "premium_limits")) && account?.plan !== "plus") {
    throw new HttpError(402, "upgrade_required", "The travel planner is part of DineAI Plus.");
  }
  const parsed = TravelInputSchema.parse(input);
  if (parsed.city.toLowerCase() !== "munich") {
    throw new HttpError(400, "city_unlaunched", "Munich is the live city. Berlin, Vienna, Zurich, and Amsterdam are next.");
  }
  const restaurants = await store.listRestaurants({ city: parsed.city || LAUNCH_CITY, published: true });
  const preferences = await store.getPreferences(user.id);
  const events = await store.listEvents(user.id);
  const bookings = await store.listBookings();
  const weights = await store.getWeights();
  const used = new Set<string>();
  const nights = [];
  for (let index = 0; index < parsed.nights; index += 1) {
    const date = addDays(parsed.startDate, index);
    const intent: Intent = {
      ...parseIntentHeuristic(parsed.notes || "A memorable dinner, varied from the night before"),
      date,
      time: "19:30",
      meal: "dinner",
      partySize: parsed.partySize,
    };
    const result = runRecommendationPipeline({
      intent,
      restaurants,
      preferences,
      events: events.map(toTaste),
      origin: MUNICH_CENTER,
      holds: bookings,
      weights,
      hiddenRestaurantIds: [...used],
    });
    const pick = result.recommendations[0] ?? null;
    if (pick) used.add(pick.restaurantId);
    nights.push({
      date,
      recommendation: pick
        ? {
            restaurant: publicRestaurant(pick.restaurant),
            matchScore: pick.matchScore,
            summary: pick.summary,
            slots: pick.slots,
            distanceKm: pick.distanceKm,
          }
        : null,
    });
  }
  return { city: "Munich", nights };
}

export function holdsFromBookings(bookings: Booking[]) {
  return bookings;
}

export async function rankingWeights(store: Store) {
  return store.getWeights();
}

export async function updateRankingWeights(store: Store, weights: Record<ScoreWeightKey, number>) {
  const sum = Object.values(weights).reduce((total, value) => total + value, 0);
  if (Math.abs(sum - 1) > 0.02) {
    throw new HttpError(400, "invalid_weights", "Ranking weights need to add up to 1.");
  }
  await store.setWeights(weights);
}

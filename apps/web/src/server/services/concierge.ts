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
import { addDays, generateSlots, haversineKm, tablePathOf, zonedParts } from "@dineai/utils";
import type { Actor, Booking, UserEvent } from "../domain";
import { HttpError } from "../errors";
import { directoryContactFor, mergeDirectoryContact } from "../food-catalog";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";
import { contextualOffer } from "./platform";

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
  const deals = await store.listDeals().catch(() => []);
  const member = user?.plan === "plus";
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
      offer:
        deals
          .map((deal) =>
            contextualOffer({
              deal,
              restaurant: row.restaurant,
              intent,
              distanceKm: row.distanceKm,
              member: Boolean(member),
            }),
          )
          .find((offer) => offer != null) ?? null,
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
  const cities = (parsed.cities?.length ? parsed.cities : [parsed.city || LAUNCH_CITY]).map((city) => city.trim()).filter(Boolean).slice(0, 5);
  const preferences = await store.getPreferences(user.id);
  const events = await store.listEvents(user.id);
  const bookings = await store.listBookings();
  const weights = await store.getWeights();
  const used = new Set<string>();
  const usedCuisines = new Set<string>();
  const days = [];
  for (let index = 0; index < parsed.nights; index += 1) {
    const date = addDays(parsed.startDate, index);
    const city = cities[index % cities.length] ?? LAUNCH_CITY;
    const restaurants = await store.listRestaurants({ city, published: true });
    const origin = restaurants[0] ? { latitude: restaurants[0].latitude, longitude: restaurants[0].longitude } : MUNICH_CENTER;
    const meals: Record<"breakfast" | "lunch" | "dinner", PlannedMeal> = {
      breakfast: null,
      lunch: null,
      dinner: null,
    };
    let anchor: { latitude: number; longitude: number } | null = null;
    for (const meal of ["breakfast", "lunch", "dinner"] as const) {
      const time = meal === "breakfast" ? "09:00" : meal === "lunch" ? "12:30" : "19:30";
      const intent: Intent = {
        ...parseIntentHeuristic(parsed.notes || `A good ${meal}, varied from the last one`),
        date,
        time,
        meal,
        partySize: parsed.partySize,
      };
      const result = runRecommendationPipeline({
        intent,
        restaurants,
        preferences,
        events: events.map(toTaste),
        origin,
        holds: bookings,
        weights,
        hiddenRestaurantIds: [...used],
      });
      const pick: (typeof result.recommendations)[number] | null = chooseMeal(result.recommendations, anchor, usedCuisines);
      if (pick) {
        used.add(pick.restaurantId);
        for (const cuisine of pick.restaurant.cuisines) usedCuisines.add(cuisine);
        anchor = { latitude: pick.restaurant.latitude, longitude: pick.restaurant.longitude };
      }
      meals[meal] = pick
        ? {
            restaurant: publicRestaurant(pick.restaurant),
            matchScore: pick.matchScore,
            summary: pick.summary,
            slots: pick.slots,
            distanceKm: pick.distanceKm,
            time,
          }
        : null;
    }
    days.push({
      date,
      city,
      note: restaurants.length ? null : `No houses in ${city} yet.`,
      meals,
    });
  }
  return {
    cities,
    days,
    nights: days.map((day) => ({ date: day.date, recommendation: day.meals.dinner })),
  };
}

type PlannedMeal = {
  restaurant: Restaurant;
  matchScore: number;
  summary: string;
  slots: { time: string; available: boolean }[];
  distanceKm: number;
  time: string;
} | null;

function chooseMeal<T extends { restaurantId: string; restaurant: Restaurant; matchScore: number }>(
  rows: T[],
  anchor: { latitude: number; longitude: number } | null,
  usedCuisines: Set<string>,
): T | null {
  const fresh = rows.find((row) => !row.restaurant.cuisines.some((cuisine) => usedCuisines.has(cuisine)));
  const pool = fresh ? [fresh, ...rows.filter((row) => row !== fresh)] : rows;
  if (!anchor) return pool[0] ?? null;
  const near = pool.slice(0, 8).find((row) => haversineKm(anchor, row.restaurant) <= 1.2);
  return near ?? pool[0] ?? null;
}

export function holdsFromBookings(bookings: Booking[]) {
  return bookings;
}

export async function pendingVisits(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const [bookings, events] = await Promise.all([store.listBookings({ userId: user.id }), store.listEvents(user.id)]);
  const answered = new Set(
    events
      .filter((event) => event.metadata.prompt === "remember" && typeof event.metadata.bookingId === "string")
      .map((event) => String(event.metadata.bookingId)),
  );
  const now = Date.now();
  const prompts = bookings
    .filter((booking) => (booking.status === "confirmed" || booking.status === "completed") && new Date(booking.reservationAt).getTime() < now && !answered.has(booking.id))
    .map((booking) => ({
      bookingId: booking.id,
      restaurantId: booking.restaurantId,
      restaurantName: booking.restaurantName,
      date: booking.date,
      time: booking.time,
    }));
  return { prompts };
}

export async function nearbyVisit(store: Store, actor: Actor | null, latitude: number, longitude: number) {
  const pending = await pendingVisits(store, actor);
  const restaurants = await store.listRestaurants({ ids: pending.prompts.map((row) => row.restaurantId) });
  const byId = new Map(restaurants.map((row) => [row.id, row]));
  const prompt = pending.prompts.find((row) => {
    const house = byId.get(row.restaurantId);
    if (!house) return false;
    return haversineKm({ latitude, longitude }, house) <= 0.25;
  });
  return { prompt: prompt ?? null };
}

export async function rememberVisit(store: Store, actor: Actor | null, input: { bookingId?: string; keep?: boolean }) {
  const user = requireUser(actor);
  const booking = await store.getBooking(String(input.bookingId || ""));
  if (!booking || booking.userId !== user.id) throw new HttpError(404, "not_found", "Booking not found.");
  if (new Date(booking.reservationAt).getTime() > Date.now()) {
    throw new HttpError(400, "early", "Ask after the visit. The table has not happened yet.");
  }
  const keep = Boolean(input.keep);
  const now = new Date().toISOString();
  await store.addEvent({
    id: randomUUID(),
    userId: user.id,
    restaurantId: booking.restaurantId,
    eventType: keep ? "liked" : "skipped",
    metadata: { prompt: "remember", bookingId: booking.id },
    searchId: null,
    createdAt: now,
  });
  let points = 0;
  if (keep) {
    const existing = await store.listLoyalty(user.id);
    if (!existing.some((row) => row.bookingId === booking.id && row.rule === "visit_remembered")) {
      points = 5;
      await store.addLoyalty({
        id: newId(),
        userId: user.id,
        source: "adjustment",
        rule: "visit_remembered",
        points,
        bookingId: booking.id,
        redemptionId: null,
        reversalOf: null,
        note: "Remembered after the visit",
        actorId: user.id,
        createdAt: now,
      });
    }
  }
  await store.track({
    id: newId(),
    userId: user.id,
    name: "visit_remembered",
    properties: { schema: 1, platform: "api", bookingId: booking.id, kept: keep },
    createdAt: now,
  });
  await refreshTaste(store, user.id);
  return { ok: true, points, kept: keep };
}

export async function nextTableWidget(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const now = Date.now();
  const next = (await store.listBookings({ userId: user.id }))
    .filter((booking) => (booking.status === "confirmed" || booking.status === "handoff") && new Date(booking.reservationAt).getTime() > now)
    .sort((a, b) => a.reservationAt.localeCompare(b.reservationAt))[0];
  if (!next) return { booking: null };
  return {
    booking: {
      id: next.id,
      restaurantName: next.restaurantName,
      date: next.date,
      time: next.time,
      referenceCode: next.referenceCode,
      status: next.status,
      secondsLeft: Math.max(0, Math.round((new Date(next.reservationAt).getTime() - now) / 1000)),
    },
  };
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

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getSeedRestaurants } from "@dineai/catalog";
import { PLUS_PRICE_EUR, SCORE_WEIGHTS, featuresForCategory, normalizePlaceCategory, placeCategory, type ScoreWeightKey } from "@dineai/config";
import { RestaurantSchema } from "@dineai/types";
import { addDays, generateSlots, slugify, zonedParts } from "@dineai/utils";
import type { Actor, AvailabilityCacheRow, RestaurantContact, Review, StoredUser } from "../domain";
import { appUrl } from "../env";
import { HttpError } from "../errors";
import { log } from "../log";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { toPublicUser } from "./accounts";

export async function exportAccount(store: Store, actor: Actor) {
  const user = await store.getUser(actor.id);
  if (!user) throw new HttpError(404, "not_found", "Account not found.");
  const [preferences, bookings, events, searches, reviews, feedback, referrals, notifications, loyalty, redemptions, collections, gifts, reservationRequests, slotWatches, connections, groups] = await Promise.all([
    store.getPreferences(actor.id),
    store.listBookings({ userId: actor.id }),
    store.listEvents(actor.id),
    store.listSearches(actor.id),
    store.listReviews(),
    store.listFeedback(),
    store.listReferrals(actor.id),
    store.listNotifications(actor.id),
    store.listLoyalty(actor.id),
    store.listRedemptions({ userId: actor.id }),
    store.listCollections({ ownerId: actor.id }),
    store.listGifts({ purchaserId: actor.id }),
    store.listReservationRequests({ userId: actor.id }),
    store.listSlotWatches({ userId: actor.id }),
    store.listChannelConnections(actor.id),
    store.listDiningGroups(actor.id),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    user: toPublicUser(user),
    preferences,
    bookings,
    events,
    searches,
    reviews: reviews.filter((review) => review.userId === actor.id),
    feedback: feedback.filter((item) => item.userId === actor.id),
    referrals,
    notifications,
    loyalty,
    redemptions,
    collections,
    gifts,
    reservationRequests,
    slotWatches,
    channelConnections: connections.map((row) => ({ provider: row.provider, accountLabel: row.accountLabel, status: row.status })),
    diningGroups: groups,
  };
}

export async function deleteAccount(store: Store, actor: Actor) {
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: "account.delete",
    target: actor.id,
    metadata: {},
    createdAt: new Date().toISOString(),
  });
  await store.deleteUser(actor.id);
}

export async function adminOverview(store: Store) {
  const db = await store.snapshot();
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = (iso: string) => new Date(iso).getTime() >= weekAgo;
  const wau = new Set<string>();
  for (const search of db.searches) if (search.userId && recent(search.createdAt)) wau.add(search.userId);
  for (const event of db.events) if (recent(event.createdAt)) wau.add(event.userId);
  const success = db.events.filter(
    (event) => recent(event.createdAt) && ["saved", "booked", "feedback_yes"].includes(event.eventType),
  );
  const feedback = db.feedback.filter((item) => recent(item.createdAt));
  const yes = feedback.filter((item) => item.useful).length;
  const searches7 = db.searches.filter((search) => recent(search.createdAt)).length;
  const bookings7 = db.bookings.filter((booking) => recent(booking.createdAt) && booking.status !== "cancelled");
  const activated = new Set(db.recommendations.map((row) => row.userId).filter((id): id is string => Boolean(id)));
  return {
    users: db.users.length,
    signups7d: db.users.filter((user) => recent(user.createdAt)).length,
    wau: wau.size,
    searches7d: searches7,
    searchesPerActive: wau.size ? Math.round((searches7 / wau.size) * 10) / 10 : 0,
    activationRate: db.users.length ? Math.round((activated.size / db.users.length) * 100) : 0,
    bookingConversion: searches7 ? Math.round((bookings7.length / searches7) * 100) : 0,
    satisfaction: feedback.length ? Math.round((yes / feedback.length) * 100) : null,
    successfulMatches: success.length,
    northStar: wau.size ? Math.round((success.length / wau.size) * 100) / 100 : 0,
    saves: db.events.filter((event) => event.eventType === "saved").length,
    likes: db.events.filter((event) => event.eventType === "liked").length,
    dislikes: db.events.filter((event) => event.eventType === "disliked").length,
    bookings: db.bookings.filter((booking) => booking.status !== "cancelled").length,
    plus: db.users.filter((user) => user.plan === "plus").length,
    availabilityRows: db.availability.length,
    activeDeals: db.deals.filter((deal) => deal.status === "active").length,
    redemptions: db.redemptions.filter((row) => row.status === "succeeded").length,
    openDisputes: db.disputes.filter((row) => row.status === "open").length,
  };
}

export async function ingest(store: Store, source: "seed" | "feed") {
  const id = newId();
  const createdAt = new Date().toISOString();
  await store.addJob({
    id,
    source,
    status: "running",
    inserted: 0,
    updated: 0,
    message: "",
    createdAt,
    finishedAt: null,
  });
  try {
    let records = getSeedRestaurants();
    if (source === "feed") {
      if (!process.env.RESTAURANT_FEED_URL) {
        throw new HttpError(400, "feed_missing", "Set RESTAURANT_FEED_URL to a JSON catalog.");
      }
      const response = await fetch(process.env.RESTAURANT_FEED_URL);
      if (!response.ok) throw new HttpError(502, "feed_failed", "The restaurant feed did not respond.");
      records = RestaurantSchema.array().parse(await response.json());
    }
    let inserted = 0;
    let updated = 0;
    for (const restaurant of records) {
      const existing = await store.getRestaurant(restaurant.id);
      await store.saveRestaurant({ ...restaurant, updatedAt: new Date().toISOString() });
      if (existing) updated += 1;
      else inserted += 1;
    }
    await store.updateJob(id, {
      status: "succeeded",
      inserted,
      updated,
      message: `Synced ${records.length} restaurants.`,
      finishedAt: new Date().toISOString(),
    });
    return { id, inserted, updated };
  } catch (error) {
    await store.updateJob(id, {
      status: "failed",
      message: error instanceof Error ? error.message : "Ingestion failed",
      finishedAt: new Date().toISOString(),
    });
    throw error;
  }
}

/** Seven-day mirror of internal slots for a party of two. Live booking still computes from hours and holds. */
export async function refreshAvailabilityCache(store: Store) {
  const [restaurants, bookings] = await Promise.all([store.listRestaurants(), store.listBookings()]);
  const today = zonedParts(new Date()).isoDate;
  const updatedAt = new Date().toISOString();
  const rows: AvailabilityCacheRow[] = [];
  for (let day = 0; day < 7; day += 1) {
    const date = addDays(today, day);
    for (const restaurant of restaurants) {
      if (!restaurant.published || restaurant.bookingProvider !== "dineai") continue;
      const slots = generateSlots({
        restaurantId: restaurant.id,
        hours: restaurant.openingHours,
        date,
        partySize: 2,
        holds: bookings,
      });
      for (const slot of slots) {
        rows.push({
          restaurantId: restaurant.id,
          date,
          time: slot.time,
          partySize: 2,
          available: slot.available,
          updatedAt,
        });
      }
    }
  }
  await store.replaceAvailability(rows);
  return { rows: rows.length };
}

export async function saveRestaurantAdmin(store: Store, actor: Actor, input: unknown, existingId?: string) {
  const parsed = RestaurantSchema.partial().parse(input);
  const now = new Date().toISOString();
  const current = existingId ? await store.getRestaurant(existingId) : null;
  if (existingId && !current) throw new HttpError(404, "not_found", "Restaurant not found.");
  if (actor.role === "partner" && current && current.managerUserId !== actor.id) {
    throw new HttpError(403, "forbidden", "This restaurant is managed by someone else.");
  }
  const draft = RestaurantSchema.parse({
    ...current,
    ...parsed,
    id: current?.id ?? parsed.id ?? randomUUID(),
    slug: parsed.slug || current?.slug || slugify(parsed.name ?? current?.name ?? "restaurant"),
    reviewCount: current?.reviewCount ?? 0,
    rating: current?.rating ?? parsed.rating ?? 0,
    managerUserId: actor.role === "partner" ? actor.id : (parsed.managerUserId ?? current?.managerUserId ?? null),
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
    dataSource: current?.dataSource ?? "admin",
  });
  const category = normalizePlaceCategory(parsed.category ?? placeCategory(draft));
  const restaurant = { ...draft, category, features: featuresForCategory(draft.features, category) };
  await store.saveRestaurant(restaurant);
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: current ? "restaurant.update" : "restaurant.create",
    target: restaurant.id,
    metadata: { name: restaurant.name },
    createdAt: now,
  });
  return restaurant;
}

export async function searchRestaurantsAdmin(
  store: Store,
  input: { q?: string; city?: string; published?: boolean; category?: string; limit?: number; offset?: number },
) {
  const limit = Math.min(100, Math.max(1, input.limit ?? 10));
  const offset = Math.max(0, input.offset ?? 0);
  const category = input.category?.trim();
  return store.searchRestaurants({
    q: input.q?.slice(0, 80),
    city: input.city?.slice(0, 80),
    published: input.published,
    category: category && category !== "all" ? normalizePlaceCategory(category) : undefined,
    limit,
    offset,
  });
}

export async function deleteRestaurantAdmin(store: Store, actor: Actor, id: string) {
  const current = await store.getRestaurant(id);
  if (!current) throw new HttpError(404, "not_found", "Restaurant not found.");
  await store.deleteRestaurant(id);
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: "restaurant.delete",
    target: id,
    metadata: { name: current.name },
    createdAt: new Date().toISOString(),
  });
  return { id, name: current.name };
}

const ContactInput = z.object({
  phone: z.string().max(40).nullable().optional(),
  whatsappNumber: z.string().max(40).nullable().optional(),
  email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
  website: z.union([z.string().url(), z.literal(""), z.null()]).optional(),
  contactSource: z.string().max(80).optional(),
  bookingAvailable: z.boolean().optional(),
  whatsappAvailable: z.boolean().optional(),
  emailAvailable: z.boolean().optional(),
  phoneAvailable: z.boolean().optional(),
  verified: z.boolean().optional(),
});

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

export async function saveRestaurantContactAdmin(store: Store, actor: Actor, restaurantId: string, input: unknown) {
  const restaurant = await store.getRestaurant(restaurantId);
  if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
  const parsed = ContactInput.parse(input);
  const current = await store.getRestaurantContact(restaurantId);
  const now = new Date().toISOString();
  const contact: RestaurantContact = {
    restaurantId,
    phone: blankToNull(parsed.phone === undefined ? current?.phone : parsed.phone),
    whatsappNumber: blankToNull(parsed.whatsappNumber === undefined ? current?.whatsappNumber : parsed.whatsappNumber),
    email: blankToNull(parsed.email === undefined ? current?.email : parsed.email),
    website: blankToNull(parsed.website === undefined ? current?.website : parsed.website),
    contactSource: parsed.contactSource?.trim() || current?.contactSource || "admin",
    bookingAvailable: parsed.bookingAvailable ?? current?.bookingAvailable ?? false,
    whatsappAvailable: parsed.whatsappAvailable ?? current?.whatsappAvailable ?? false,
    emailAvailable: parsed.emailAvailable ?? current?.emailAvailable ?? false,
    phoneAvailable: parsed.phoneAvailable ?? current?.phoneAvailable ?? Boolean(blankToNull(parsed.phone === undefined ? current?.phone : parsed.phone)),
    verifiedAt: parsed.verified === true ? current?.verifiedAt ?? now : parsed.verified === false ? null : current?.verifiedAt ?? null,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };
  await store.saveRestaurantContact(contact);
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: "restaurant.contact",
    target: restaurantId,
    metadata: { verified: Boolean(contact.verifiedAt) },
    createdAt: now,
  });
  return contact;
}

const ReviewInput = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().min(2).max(1000),
});

export async function saveReviewAdmin(store: Store, actor: Actor, restaurantId: string, input: unknown, reviewId?: string) {
  const restaurant = await store.getRestaurant(restaurantId);
  if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
  const parsed = ReviewInput.parse(input);
  const existing = reviewId ? (await store.listReviews(restaurantId)).find((review) => review.id === reviewId) : null;
  if (reviewId && !existing) throw new HttpError(404, "not_found", "Review not found.");
  const review: Review = {
    id: existing?.id ?? randomUUID(),
    userId: existing?.userId ?? actor.id,
    restaurantId,
    bookingId: existing?.bookingId ?? null,
    rating: parsed.rating,
    body: parsed.body.trim(),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  await store.saveReview(review);
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: existing ? "review.update" : "review.create",
    target: review.id,
    metadata: { restaurantId, rating: review.rating },
    createdAt: new Date().toISOString(),
  });
  return review;
}

export async function deleteReviewAdmin(store: Store, actor: Actor, reviewId: string) {
  const removed = await store.deleteReview(reviewId);
  if (!removed) throw new HttpError(404, "not_found", "Review not found.");
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: "review.delete",
    target: reviewId,
    metadata: { restaurantId: removed.restaurantId },
    createdAt: new Date().toISOString(),
  });
  return removed;
}

export async function setUserRole(store: Store, actor: Actor, userId: string, role: StoredUser["role"]) {
  if (actor.id === userId && role !== "admin") {
    throw new HttpError(400, "last_admin", "You cannot remove your own admin access from this screen.");
  }
  const updated = await store.updateUser(userId, { role });
  await store.audit({
    id: newId(),
    actorId: actor.id,
    action: "user.role",
    target: userId,
    metadata: { role },
    createdAt: new Date().toISOString(),
  });
  return toPublicUser(updated);
}

export function defaultWeights(): Record<ScoreWeightKey, number> {
  return { ...SCORE_WEIGHTS };
}

function stripeSignature(payload: string, secret: string, header: string): boolean {
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=") as [string, string]));
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const digest = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const a = Buffer.from(digest);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function startCheckout(store: Store, actor: Actor) {
  const user = await store.getUser(actor.id);
  if (!user) throw new HttpError(401, "auth_required", "Sign in to continue.");
  const secret = process.env.STRIPE_SECRET_KEY;
  const price = process.env.STRIPE_PRICE_ID;
  if (!secret || !price) {
    throw new HttpError(503, "billing_unconfigured", "Stripe is not configured for this environment.");
  }
  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("line_items[0][price]", price);
  body.set("line_items[0][quantity]", "1");
  body.set("success_url", `${appUrl()}/app/settings/billing?status=success`);
  body.set("cancel_url", `${appUrl()}/app/settings/billing?status=cancel`);
  body.set("client_reference_id", user.id);
  body.set("customer_email", user.email);
  body.set("metadata[user_id]", user.id);
  if (user.plusCreditMonths > 0 && process.env.STRIPE_REFERRAL_COUPON) {
    body.set("discounts[0][coupon]", process.env.STRIPE_REFERRAL_COUPON);
  }
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as { url?: string; error?: { message?: string } };
  if (!response.ok || !payload.url) {
    throw new HttpError(502, "stripe", payload.error?.message ?? "Stripe could not start checkout.");
  }
  return { url: payload.url };
}

export async function activateDemoPlus(store: Store, actor: Actor) {
  if (store.mode !== "demo") {
    throw new HttpError(400, "not_demo", "Demo activation is only available before Stripe is connected.");
  }
  const renews = new Date();
  renews.setMonth(renews.getMonth() + 1);
  await store.saveSubscription({
    userId: actor.id,
    plan: "plus",
    status: "demo",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    renewsAt: renews.toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return store.getUser(actor.id);
}

export async function handleStripeWebhook(store: Store, raw: string, signature: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signature || !stripeSignature(raw, secret, signature)) {
    throw new HttpError(400, "invalid_signature", "Stripe signature did not match.");
  }
  const event = JSON.parse(raw) as {
    type: string;
    data: { object: Record<string, unknown> };
  };
  const object = event.data.object;
  if (event.type === "checkout.session.completed") {
    const userId = String(object.client_reference_id ?? (object.metadata as { user_id?: string } | undefined)?.user_id ?? "");
    if (!userId) return { ok: true };
    await store.saveSubscription({
      userId,
      plan: "plus",
      status: "active",
      stripeCustomerId: typeof object.customer === "string" ? object.customer : null,
      stripeSubscriptionId: typeof object.subscription === "string" ? object.subscription : null,
      renewsAt: null,
      updatedAt: new Date().toISOString(),
    });
    log("info", "billing.plus", { userId });
  }
  if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const customer = typeof object.customer === "string" ? object.customer : "";
    const users = await store.listUsers();
    const subs = await Promise.all(users.map((user) => store.getSubscription(user.id)));
    const match = subs.find((sub) => sub?.stripeCustomerId === customer);
    if (match) {
      const status = String(object.status ?? "");
      await store.saveSubscription({
        ...match,
        plan: status === "active" || status === "trialing" ? "plus" : "free",
        status: status === "canceled" ? "canceled" : "active",
        renewsAt:
          typeof object.current_period_end === "number"
            ? new Date(object.current_period_end * 1000).toISOString()
            : match.renewsAt,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  return { ok: true, price: PLUS_PRICE_EUR };
}

export async function openBillingPortal(actor: Actor, store: Store) {
  const subscription = await store.getSubscription(actor.id);
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !subscription?.stripeCustomerId) {
    throw new HttpError(503, "billing_unconfigured", "No Stripe customer exists for this account yet.");
  }
  const body = new URLSearchParams();
  body.set("customer", subscription.stripeCustomerId);
  body.set("return_url", process.env.STRIPE_PORTAL_RETURN_URL || `${appUrl()}/app/settings/billing`);
  const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as { url?: string };
  if (!payload.url) throw new HttpError(502, "stripe", "Stripe could not open the billing portal.");
  return { url: payload.url };
}

import { generateSlots, tablePathOf, zonedTimeToUtc, type TablePathKind } from "@dineai/utils";
import type { Actor, Booking, ReservationRequest, ReservationStatus, SlotWatch } from "../domain";
import { HttpError } from "../errors";
import { log } from "../log";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";

/**
 * Email, WhatsApp, and phone stay handoffs. This module never writes `sent`.
 * `sent` is reserved for a provider that reports delivery. `confirmed` on a
 * channel request is only what the restaurant desk recorded. A DineAI booking
 * is confirmed only when createBooking holds the table.
 */

const OPEN_REQUEST: ReadonlySet<ReservationStatus> = new Set([
  "draft",
  "awaiting_user_approval",
  "ready_to_send",
  "opened_in_channel",
  "awaiting_confirmation",
  "awaiting_restaurant_response",
  "sent",
]);

export interface TableFallback {
  restaurantId: string;
  restaurantName: string;
  position: number;
  matchScore: number;
  summary: string;
  date: string;
  time: string;
  requestedTime: string;
  partySize: number;
  occasion: string;
  searchId: string | null;
  sameTime: boolean;
  bookable: boolean;
  channel: TablePathKind;
  channelLabel: string;
  href: string;
}

export interface InboxItem {
  id: string;
  kind: "booking" | "request" | "watch";
  restaurantId: string;
  restaurantName: string;
  channel: string;
  status: string;
  label: string;
  detail: string;
  date: string | null;
  time: string | null;
  partySize: number | null;
  occasion: string;
  updatedAt: string;
  referenceCode: string | null;
  href: string | null;
  cancellable: boolean;
  fallback: TableFallback | null;
}

export interface FallbackInput {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  occasion?: string;
  searchId?: string | null;
}

interface RankedHouse {
  restaurantId: string;
  restaurantName: string;
  position: number;
  matchScore: number;
  summary: string;
  slots: { time: string; available: boolean }[];
}

export function pickNextMatch(input: {
  failedRestaurantId: string;
  requestedTime: string;
  ranked: RankedHouse[];
  skipRestaurantIds: string[];
}): { house: RankedHouse; time: string; sameTime: boolean } | null {
  const skip = new Set([input.failedRestaurantId, ...input.skipRestaurantIds]);
  const ordered = [...input.ranked].sort((a, b) => a.position - b.position || b.matchScore - a.matchScore);
  for (const house of ordered) {
    if (skip.has(house.restaurantId)) continue;
    const open = house.slots.filter((slot) => slot.available);
    if (open.length === 0) continue;
    const exact = open.find((slot) => slot.time === input.requestedTime);
    if (exact) return { house, time: exact.time, sameTime: true };
    const target = minutes(input.requestedTime);
    const nearest = [...open].sort((a, b) => Math.abs(minutes(a.time) - target) - Math.abs(minutes(b.time) - target))[0];
    if (!nearest) continue;
    return { house, time: nearest.time, sameTime: nearest.time === input.requestedTime };
  }
  return null;
}

export async function nextTable(store: Store, actor: Actor | null, input: FallbackInput): Promise<TableFallback | null> {
  const user = requireUser(actor);
  const date = input.date;
  const time = input.time;
  const partySize = clampParty(input.partySize);
  if (!isDate(date) || !isTime(time)) return null;

  const searches = (await store.listSearches(user.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const recommendations = await store.listRecommendations();
  const searchId = resolveSearchId(input.searchId ?? null, input.restaurantId, searches.map((row) => row.id), recommendations);
  if (!searchId) return null;

  const ranked = recommendations.filter((row) => row.searchId === searchId);
  const restaurants = await store.listRestaurants({ ids: ranked.map((row) => row.restaurantId) });
  const bookings = await store.listBookings();
  const requests = await store.listReservationRequests({ userId: user.id });
  const skip = new Set<string>();
  for (const booking of bookings) {
    if (booking.userId === user.id && booking.date === date && booking.status !== "cancelled" && booking.restaurantId !== input.restaurantId) {
      skip.add(booking.restaurantId);
    }
  }
  for (const request of requests) {
    if (request.status === "declined" && request.requestedDate === date && request.restaurantId !== input.restaurantId) {
      skip.add(request.restaurantId);
    }
  }

  const houses: RankedHouse[] = [];
  for (const row of ranked) {
    const restaurant = restaurants.find((item) => item.id === row.restaurantId);
    if (!restaurant?.published) continue;
    houses.push({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      position: row.position,
      matchScore: row.matchScore,
      summary: row.explanation,
      slots: generateSlots({
        restaurantId: restaurant.id,
        hours: restaurant.openingHours,
        date,
        partySize,
        holds: bookings,
      }),
    });
  }

  const pick = pickNextMatch({
    failedRestaurantId: input.restaurantId,
    requestedTime: time,
    ranked: houses,
    skipRestaurantIds: [...skip],
  });
  if (!pick) return null;

  const restaurant = restaurants.find((item) => item.id === pick.house.restaurantId);
  if (!restaurant) return null;
  const contact = await store.getRestaurantContact(restaurant.id);
  const path = tablePathOf(restaurant, contact, true);
  const occasion = (input.occasion ?? "").slice(0, 400);
  return {
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    position: pick.house.position,
    matchScore: pick.house.matchScore,
    summary: pick.house.summary,
    date,
    time: pick.time,
    requestedTime: time,
    partySize,
    occasion,
    searchId,
    sameTime: pick.sameTime,
    bookable: path.path === "direct",
    channel: path.path,
    channelLabel: path.label,
    href: houseHref({
      restaurantId: restaurant.id,
      date,
      time: pick.time,
      partySize,
      occasion,
      searchId,
      channel: path.path,
    }),
  };
}

/** Remember a direct-booking miss so the inbox can offer the next match later. */
export async function recordUnavailable(store: Store, actor: Actor | null, input: FallbackInput): Promise<TableFallback | null> {
  const user = requireUser(actor);
  const fallback = await nextTable(store, user, input);
  const restaurant = await store.getRestaurant(input.restaurantId);
  if (!restaurant) return fallback;
  const existing = await store.listReservationRequests({ userId: user.id });
  const duplicate = existing.find(
    (row) =>
      row.channel === "direct_booking" &&
      row.status === "failed" &&
      row.restaurantId === input.restaurantId &&
      row.requestedDate === input.date &&
      row.requestedTime === input.time,
  );
  if (!duplicate && isDate(input.date) && isTime(input.time)) {
    const now = new Date().toISOString();
    await store.addReservationRequest({
      id: newId(),
      userId: user.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      channel: "direct_booking",
      recipient: "",
      message: `No table at ${input.time}.`,
      subject: "",
      requestedDate: input.date,
      requestedTime: input.time,
      partySize: clampParty(input.partySize),
      specialRequests: (input.occasion ?? "").slice(0, 400),
      searchId: input.searchId ?? fallback?.searchId ?? null,
      status: "failed",
      externalReference: null,
      createdAt: now,
      updatedAt: now,
    });
    await store.track({
      id: newId(),
      userId: user.id,
      name: "table_fallback",
      properties: {
        schema: 1,
        platform: "api",
        from: restaurant.id,
        to: fallback?.restaurantId ?? null,
      },
      createdAt: now,
    });
  }
  return fallback;
}

export async function watchSlot(store: Store, actor: Actor | null, input: FallbackInput): Promise<SlotWatch> {
  const user = requireUser(actor);
  if (!isDate(input.date) || !isTime(input.time)) {
    throw new HttpError(400, "invalid", "Choose a date and a time to watch.");
  }
  const when = zonedTimeToUtc(input.date, input.time).getTime();
  if (when < Date.now()) throw new HttpError(400, "invalid", "That time has already passed.");
  const restaurant = await store.getRestaurant(input.restaurantId);
  if (!restaurant?.published) throw new HttpError(404, "not_found", "Restaurant not found.");
  const partySize = clampParty(input.partySize);
  const existing = await store.listSlotWatches({ userId: user.id, restaurantId: restaurant.id });
  const same = existing.find((row) => row.status === "watching" && row.date === input.date && row.time === input.time && row.partySize === partySize);
  if (same) return same;
  const now = new Date().toISOString();
  const watch: SlotWatch = {
    id: newId(),
    userId: user.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    date: input.date,
    time: input.time,
    partySize,
    occasion: (input.occasion ?? "").slice(0, 400),
    searchId: input.searchId ?? null,
    status: "watching",
    createdAt: now,
    updatedAt: now,
  };
  await store.addSlotWatch(watch);
  await store.track({
    id: newId(),
    userId: user.id,
    name: "slot_watch",
    properties: { schema: 1, platform: "api", restaurantId: restaurant.id },
    createdAt: now,
  });
  return watch;
}

export async function cancelWatch(store: Store, actor: Actor | null, id: string): Promise<void> {
  const user = requireUser(actor);
  const watch = await store.getSlotWatch(id);
  if (!watch || watch.userId !== user.id) throw new HttpError(404, "not_found", "Watch not found.");
  await store.updateSlotWatch(id, { status: "cancelled" });
}

export async function reservationInbox(store: Store, actor: Actor | null): Promise<InboxItem[]> {
  const user = requireUser(actor);
  await sweepReservationLoop(store, user.id);
  const [bookings, requests, watches] = await Promise.all([
    store.listBookings({ userId: user.id }),
    store.listReservationRequests({ userId: user.id }),
    store.listSlotWatches({ userId: user.id }).catch(() => [] as SlotWatch[]),
  ]);
  const items: InboxItem[] = [];
  for (const booking of bookings) items.push(bookingItem(booking));
  for (const request of requests) items.push(await requestItem(store, user, request));
  for (const watch of watches) items.push(watchItem(watch));
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function sweepReservationLoop(store: Store, userId?: string): Promise<{ expired: number; opened: number }> {
  let expired = 0;
  let opened = 0;
  const requests = await store.listReservationRequests(userId ? { userId } : undefined);
  for (const request of requests) {
    if (!OPEN_REQUEST.has(request.status) || !request.requestedDate) continue;
    if (!isPast(request.requestedDate, request.requestedTime)) continue;
    await store.updateReservationRequest(request.id, { status: "expired" });
    expired += 1;
  }

  let watches: SlotWatch[] = [];
  try {
    watches = await store.listSlotWatches(userId ? { userId } : undefined);
  } catch (error) {
    log("warn", "slot_watch.list_failed", { error: error instanceof Error ? error.message : String(error) });
    return { expired, opened };
  }
  const bookings = watches.length ? await store.listBookings() : [];
  for (const watch of watches) {
    if (watch.status !== "watching") continue;
    if (isPast(watch.date, watch.time)) {
      await store.updateSlotWatch(watch.id, { status: "expired" });
      expired += 1;
      continue;
    }
    const restaurant = await store.getRestaurant(watch.restaurantId);
    if (!restaurant?.published) continue;
    const slots = generateSlots({
      restaurantId: restaurant.id,
      hours: restaurant.openingHours,
      date: watch.date,
      partySize: watch.partySize,
      holds: bookings,
    });
    if (!slots.some((slot) => slot.available && slot.time === watch.time)) continue;
    await store.updateSlotWatch(watch.id, { status: "opened" });
    opened += 1;
    const now = new Date().toISOString();
    const href = houseHref({
      restaurantId: watch.restaurantId,
      date: watch.date,
      time: watch.time,
      partySize: watch.partySize,
      occasion: watch.occasion,
      searchId: watch.searchId,
      channel: "direct",
    });
    await store.addNotification({
      id: newId(),
      userId: watch.userId,
      title: "A table opened",
      body: `${watch.restaurantName} · ${watch.date} · ${watch.time}. Not held until you book.`,
      href,
      read: false,
      createdAt: now,
    });
    await pushNote(store, watch.userId, "A table opened", `${watch.restaurantName} · ${watch.time}. Not held until you book.`);
    await store.track({
      id: newId(),
      userId: watch.userId,
      name: "slot_opened",
      properties: { schema: 1, platform: "api", restaurantId: watch.restaurantId },
      createdAt: now,
    });
  }
  return { expired, opened };
}

function bookingItem(booking: Booking): InboxItem {
  const copy = bookingCopy(booking);
  return {
    id: booking.id,
    kind: "booking",
    restaurantId: booking.restaurantId,
    restaurantName: booking.restaurantName,
    channel: "direct_booking",
    status: copy.status,
    label: copy.label,
    detail: copy.detail,
    date: booking.date,
    time: booking.time,
    partySize: booking.partySize,
    occasion: booking.notes,
    updatedAt: booking.createdAt,
    referenceCode: booking.referenceCode,
    href: `/app/bookings/${booking.id}`,
    cancellable: false,
    fallback: null,
  };
}

async function requestItem(store: Store, user: Actor, request: ReservationRequest): Promise<InboxItem> {
  const copy = requestCopy(request.status);
  const ahead = !request.requestedDate || !isPast(request.requestedDate, request.requestedTime);
  const wantsPivot = (request.status === "declined" || request.status === "failed") && ahead && Boolean(request.requestedDate && request.requestedTime);
  const fallback = wantsPivot
    ? await nextTable(store, user, {
        restaurantId: request.restaurantId,
        date: request.requestedDate!,
        time: request.requestedTime!,
        partySize: request.partySize ?? 2,
        occasion: request.specialRequests,
        searchId: request.searchId,
      })
    : null;
  return {
    id: request.id,
    kind: "request",
    restaurantId: request.restaurantId,
    restaurantName: request.restaurantName,
    channel: request.channel,
    status: request.status,
    label: copy.label,
    detail: fallback ? copy.detail : copy.detail.replace(" The next AI Match is below.", ""),
    date: request.requestedDate,
    time: request.requestedTime,
    partySize: request.partySize,
    occasion: request.specialRequests,
    updatedAt: request.updatedAt,
    referenceCode: null,
    href: null,
    cancellable: !["confirmed", "declined", "cancelled", "expired"].includes(request.status),
    fallback,
  };
}

function watchItem(watch: SlotWatch): InboxItem {
  const copy =
    watch.status === "opened"
      ? { label: "A table opened", detail: `${watch.time} is open. It is not held until you book.` }
      : watch.status === "cancelled"
        ? { label: "Watch cancelled", detail: "You stopped watching this time." }
        : watch.status === "expired"
          ? { label: "Watch expired", detail: "That time passed without a free table." }
          : { label: "Watching for a table", detail: `We'll notify you if ${watch.time} opens. This is not a hold.` };
  return {
    id: watch.id,
    kind: "watch",
    restaurantId: watch.restaurantId,
    restaurantName: watch.restaurantName,
    channel: "watch",
    status: watch.status,
    label: copy.label,
    detail: copy.detail,
    date: watch.date,
    time: watch.time,
    partySize: watch.partySize,
    occasion: watch.occasion,
    updatedAt: watch.updatedAt,
    referenceCode: null,
    href:
      watch.status === "opened"
        ? houseHref({
            restaurantId: watch.restaurantId,
            date: watch.date,
            time: watch.time,
            partySize: watch.partySize,
            occasion: watch.occasion,
            searchId: watch.searchId,
            channel: "direct",
          })
        : null,
    cancellable: watch.status === "watching",
    fallback: null,
  };
}

function bookingCopy(booking: Booking): { status: string; label: string; detail: string } {
  if (booking.status === "confirmed") {
    return { status: "confirmed", label: "Table confirmed", detail: `DineAI holds this table. Reference ${booking.referenceCode}.` };
  }
  if (booking.status === "completed") {
    return { status: "completed", label: "Visit finished", detail: `This table was confirmed. Reference ${booking.referenceCode}.` };
  }
  if (booking.status === "handoff") {
    return {
      status: "opened_in_channel",
      label: "Continue on the restaurant site",
      detail: "DineAI did not confirm this table.",
    };
  }
  return { status: "cancelled", label: "Cancelled", detail: "This booking was cancelled." };
}

function requestCopy(status: string): { label: string; detail: string } {
  switch (status) {
    case "draft":
    case "awaiting_user_approval":
      return { label: "Draft", detail: "Not sent. You have not approved a handoff." };
    case "ready_to_send":
      return { label: "Ready to send", detail: "Waiting for you to confirm. Nothing has been sent." };
    case "opened_in_channel":
      return { label: "Composer opened", detail: "You opened your own WhatsApp, email, or phone. Delivery is not confirmed." };
    case "awaiting_confirmation":
    case "awaiting_restaurant_response":
      return { label: "Waiting for the restaurant", detail: "The desk has not confirmed this table." };
    case "sent":
      return { label: "Delivery verified", detail: "A provider reported delivery. The restaurant has not confirmed the table." };
    case "confirmed":
      return { label: "Restaurant confirmed", detail: "The restaurant recorded this table." };
    case "declined":
      return { label: "Declined", detail: "This house cannot take the table. The next AI Match is below." };
    case "failed":
      return { label: "No table", detail: "That time was not available. The next AI Match is below." };
    case "expired":
      return { label: "Expired", detail: "The requested time passed without a confirmation." };
    case "cancelled":
      return { label: "Cancelled", detail: "You cancelled this request." };
    default:
      return { label: status, detail: "" };
  }
}

function houseHref(input: {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  occasion: string;
  searchId: string | null;
  channel: string;
}): string {
  const query = new URLSearchParams();
  if (input.channel === "whatsapp" || input.channel === "email" || input.channel === "phone") query.set("channel", input.channel);
  query.set("date", input.date);
  query.set("time", input.time);
  query.set("party", String(input.partySize));
  if (input.occasion) query.set("occasion", input.occasion);
  if (input.searchId) query.set("searchId", input.searchId);
  return `/app/restaurants/${input.restaurantId}?${query.toString()}`;
}

function resolveSearchId(
  requested: string | null,
  restaurantId: string,
  searchIdsNewestFirst: string[],
  recommendations: { searchId: string; restaurantId: string }[],
): string | null {
  const known = new Set(searchIdsNewestFirst);
  if (requested && known.has(requested)) return requested;
  for (const searchId of searchIdsNewestFirst) {
    if (recommendations.some((row) => row.searchId === searchId && row.restaurantId === restaurantId)) return searchId;
  }
  return searchIdsNewestFirst[0] ?? null;
}

function isPast(date: string, time: string | null): boolean {
  if (!isDate(date)) return false;
  const clock = time && isTime(time) ? time : "23:59";
  return zonedTimeToUtc(date, clock).getTime() < Date.now();
}

function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isTime(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

function clampParty(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.max(1, Math.min(20, Math.round(value)));
}

function minutes(clock: string): number {
  const [hour, minute] = clock.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

async function pushNote(store: Store, userId: string, title: string, body: string) {
  const user = await store.getUser(userId);
  if (!user?.notificationPush) return;
  const tokens = await store.listPushTokens(userId);
  if (!tokens.length) return;
  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tokens.map((token) => ({ to: token.token, title, body }))),
  }).catch((error: unknown) => log("warn", "push.failed", { error: String(error) }));
}

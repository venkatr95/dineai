import { randomBytes, randomUUID } from "node:crypto";
import { BookingInputSchema } from "@dineai/types";
import { formatLongDate, generateSlots, nearestSlots, zonedTimeToUtc } from "@dineai/utils";
import type { Actor, Booking } from "../domain";
import { HttpError } from "../errors";
import { log } from "../log";
import { bookingEmail, reminderEmail, sendMail, restaurantBookingEmail } from "../mail";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";
import { assertBookableDeal } from "./commerce";

function reference(): string {
  return `DN-${randomBytes(3).toString("hex").toUpperCase()}`;
}

async function bookingForKey(
  store: Store,
  userId: string,
  key: string,
  expected: { restaurantId: string; date: string; time: string; partySize: number; dealId: string | null },
): Promise<Booking | null> {
  const prior = (await store.listBookings({ idempotencyKey: key }))[0];
  if (!prior) return null;
  const same =
    prior.userId === userId &&
    prior.restaurantId === expected.restaurantId &&
    prior.date === expected.date &&
    prior.time === expected.time &&
    prior.partySize === expected.partySize &&
    (prior.dealId ?? null) === expected.dealId;
  if (!same) {
    throw new HttpError(409, "duplicate", "That booking attempt was already used for a different reservation.");
  }
  return prior;
}

export async function createBooking(store: Store, actor: Actor | null, input: unknown): Promise<Booking> {
  const user = requireUser(actor);
  const account = await store.getUser(user.id);
  if (!account) throw new HttpError(401, "auth_required", "Sign in to continue.");
  const parsed = BookingInputSchema.parse(input);
  const restaurant = await store.getRestaurant(parsed.restaurantId);
  if (!restaurant || !restaurant.published) throw new HttpError(404, "not_found", "Restaurant not found.");
  const idempotencyKey = parsed.idempotencyKey ?? null;
  if (idempotencyKey) {
    const replay = await bookingForKey(store, user.id, idempotencyKey, {
      restaurantId: restaurant.id,
      date: parsed.date,
      time: parsed.time,
      partySize: parsed.partySize,
      dealId: parsed.dealId ?? null,
    });
    if (replay) return replay;
  }
  const existing = await store.listBookings({ restaurantId: restaurant.id });
  
  // Rule: Only one booking per day in the same restaurant
  const userBookings = existing.filter(b => b.userId === user.id && b.restaurantId === restaurant.id && b.date === parsed.date && b.status !== "cancelled");
  if (userBookings.length > 0) {
    throw new HttpError(409, "duplicate", "You already have a booking for this restaurant on this date. Only one booking per day is allowed.");
  }

  if (parsed.dealId) {
    await assertBookableDeal(store, account, restaurant.id, parsed.dealId, {
      date: parsed.date,
      time: parsed.time,
      partySize: parsed.partySize,
    });
  }

  const slots = generateSlots({
    restaurantId: restaurant.id,
    hours: restaurant.openingHours,
    date: parsed.date,
    partySize: parsed.partySize,
    holds: existing,
  });
  const slot = nearestSlots(slots, parsed.time, 0).find((item) => item.time === parsed.time);
  if (!slot?.available) {
    throw new HttpError(409, "unavailable", "That time was just taken. Pick another slot.");
  }

  let status: Booking["status"] = "confirmed";
  let externalBookingId: string | null = null;
  if (restaurant.bookingProvider === "external" && process.env.BOOKING_API_URL) {
    const response = await fetch(process.env.BOOKING_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.BOOKING_PROVIDER_SECRET ?? ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        restaurantId: restaurant.externalId ?? restaurant.id,
        date: parsed.date,
        time: parsed.time,
        partySize: parsed.partySize,
        guest: account.fullName,
      }),
    });
    if (!response.ok) throw new HttpError(502, "booking_provider", "The reservation desk could not confirm that table.");
    const payload = (await response.json()) as { id?: string };
    externalBookingId = payload.id ?? null;
  } else if (restaurant.bookingProvider === "external" && restaurant.bookingUrl) {
    status = "handoff";
  }

  let bookingType: Booking["bookingType"] = "table";
  let dealId: string | null = null;
  let dealVersion: number | null = null;
  let termsSnapshot: string | null = null;
  if (parsed.dealId) {
    const deal = await assertBookableDeal(store, account, restaurant.id, parsed.dealId, {
      date: parsed.date,
      time: parsed.time,
      partySize: parsed.partySize,
    });
    bookingType = "deal";
    dealId = deal.id;
    dealVersion = deal.version;
    termsSnapshot = deal.terms;
  }

  const now = new Date().toISOString();
  const booking: Booking = {
    id: randomUUID(),
    userId: user.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    bookingProvider: restaurant.bookingProvider,
    externalBookingId,
    partySize: parsed.partySize,
    date: parsed.date,
    time: parsed.time,
    reservationAt: zonedTimeToUtc(parsed.date, parsed.time).toISOString(),
    status,
    notes: parsed.notes ?? "",
    phone: parsed.phone ?? "",
    reminderSent: false,
    referenceCode: reference(),
    searchId: parsed.searchId ?? null,
    createdAt: now,
    bookingType,
    dealId,
    dealVersion,
    termsSnapshot,
    idempotencyKey,
  };
  try {
    await store.saveBooking(booking);
  } catch (error) {
    if (idempotencyKey) {
      const replay = await bookingForKey(store, user.id, idempotencyKey, {
        restaurantId: restaurant.id,
        date: parsed.date,
        time: parsed.time,
        partySize: parsed.partySize,
        dealId: parsed.dealId ?? null,
      });
      if (replay) return replay;
    }
    throw error;
  }
  await store.track({
    id: randomUUID(),
    userId: user.id,
    name: "booking_confirmed",
    properties: { schema: 1, platform: "api", bookingId: booking.id, bookingType, dealId },
    createdAt: now,
  });
  await store.addEvent({
    id: randomUUID(),
    userId: user.id,
    restaurantId: restaurant.id,
    eventType: "booked",
    metadata: { bookingId: booking.id },
    searchId: parsed.searchId ?? null,
    createdAt: now,
  });
  if (account.notificationEmail && status === "confirmed") {
    const when = `${formatLongDate(parsed.date)} at ${parsed.time}`;
    const message = bookingEmail({
      name: account.fullName,
      restaurant: restaurant.name,
      when,
      party: parsed.partySize,
      reference: booking.referenceCode,
      id: booking.id,
    });
    await sendMail({ to: account.email, ...message });
    
    // Also send an email to the restaurant if they have an email address configured
    const contact = await store.getRestaurantContact(restaurant.id);
    if (contact?.email) {
      const restMessage = restaurantBookingEmail({
        restaurant: restaurant.name,
        name: account.fullName,
        when,
        party: parsed.partySize,
        reference: booking.referenceCode,
      });
      await sendMail({ to: contact.email, ...restMessage });
    }
  }
  await store.addNotification({
    id: newId(),
    userId: user.id,
    title: status === "handoff" ? "Continue on the restaurant's site" : "Table confirmed",
    body: `${restaurant.name} · ${parsed.date} · ${parsed.time} · ${booking.referenceCode}`,
    href: `/app/bookings/${booking.id}`,
    read: false,
    createdAt: now,
  });
  await store.track({
    id: newId(),
    userId: user.id,
    name: "booking",
    properties: { status, restaurantId: restaurant.id },
    createdAt: now,
  });
  return booking;
}

export async function cancelBooking(store: Store, actor: Actor | null, id: string) {
  const user = requireUser(actor);
  const booking = await store.getBooking(id);
  if (!booking || (booking.userId !== user.id && user.role !== "admin")) {
    throw new HttpError(404, "not_found", "Booking not found.");
  }
  if (booking.status === "cancelled") return booking;
  const starts = new Date(booking.reservationAt).getTime();
  let nextNotes = booking.notes;
  if (user.role !== "admin") {
    const hoursBefore = (starts - Date.now()) / (60 * 60 * 1000);
    if (hoursBefore < 0) {
      throw new HttpError(409, "too_late", "Cannot cancel a booking that has already started.");
    }
    // Late cancellation up to 3 hrs before
    if (hoursBefore <= 3) {
      nextNotes = `[Cancel fee applied: 1 EUR] ` + nextNotes;
    }
  }
  if (booking.bookingProvider === "external" && booking.externalBookingId && process.env.BOOKING_API_URL) {
    await fetch(`${process.env.BOOKING_API_URL.replace(/\/$/, "")}/${booking.externalBookingId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${process.env.BOOKING_PROVIDER_SECRET ?? ""}` },
    });
  }
  const next = { ...booking, status: "cancelled" as const, notes: nextNotes };
  await store.saveBooking(next);
  return next;
}

export async function updateBooking(store: Store, actor: Actor | null, id: string, newTime: string) {
  const user = requireUser(actor);
  const booking = await store.getBooking(id);
  if (!booking || (booking.userId !== user.id && user.role !== "admin")) {
    throw new HttpError(404, "not_found", "Booking not found.");
  }
  if (booking.status === "cancelled") {
    throw new HttpError(409, "invalid_status", "Cannot update a cancelled booking.");
  }

  const restaurant = await store.getRestaurant(booking.restaurantId);
  if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
  
  const existing = await store.listBookings();
  const slots = generateSlots({
    restaurantId: restaurant.id,
    hours: restaurant.openingHours,
    date: booking.date,
    partySize: booking.partySize,
    holds: existing.filter(b => b.id !== booking.id),
  });
  
  const slot = nearestSlots(slots, newTime, 0).find((item) => item.time === newTime);
  if (!slot?.available) {
    throw new HttpError(409, "unavailable", "That time is not available. Pick another slot.");
  }

  const next = { 
    ...booking, 
    time: newTime, 
    reservationAt: zonedTimeToUtc(booking.date, newTime).toISOString() 
  };
  await store.saveBooking(next);
  return next;
}

export function calendarIcs(booking: Booking): string {
  const start = new Date(booking.reservationAt);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DineAI//Bookings//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@dineai.app`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:Dinner at ${booking.restaurantName}`,
    `DESCRIPTION:Reference ${booking.referenceCode}. Party of ${booking.partySize}.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export async function sendDueReminders(store: Store): Promise<number> {
  const bookings = await store.listBookings();
  const now = Date.now();
  let sent = 0;
  for (const booking of bookings) {
    if (booking.status !== "confirmed" || booking.reminderSent) continue;
    const starts = new Date(booking.reservationAt).getTime();
    const hours = (starts - now) / (60 * 60 * 1000);
    if (hours < 1.5 || hours > 3) continue;
    const user = await store.getUser(booking.userId);
    if (!user) continue;
    const when = `${formatLongDate(booking.date)} at ${booking.time}`;
    if (user.notificationEmail) {
      const message = reminderEmail(booking.restaurantName, when);
      await sendMail({ to: user.email, ...message });
    }
    await store.addNotification({
      id: newId(),
      userId: user.id,
      title: `Table at ${booking.restaurantName}`,
      body: when,
      href: `/app/bookings/${booking.id}`,
      read: false,
      createdAt: new Date().toISOString(),
    });
    if (user.notificationPush) {
      const tokens = await store.listPushTokens(user.id);
      if (tokens.length) {
        await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            tokens.map((token) => ({
              to: token.token,
              title: `Table at ${booking.restaurantName}`,
              body: when,
              data: { bookingId: booking.id },
            })),
          ),
        }).catch((error: unknown) => log("warn", "push.failed", { error: String(error) }));
      }
    }
    await store.saveBooking({ ...booking, reminderSent: true });
    sent += 1;
  }
  return sent;
}

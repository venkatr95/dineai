import { afterEach, describe, expect, it } from "vitest";
import { addDays, generateSlots, zonedParts, zonedTimeToUtc } from "@dineai/utils";
import { createMemoryStore } from "../store/demo";
import { login, signup, verifyEmailToken } from "./accounts";
import { createBooking } from "./booking";
import { createRecommendations } from "./concierge";
import { nextTable, pickNextMatch, recordUnavailable, reservationInbox, sweepReservationLoop, watchSlot } from "./reservation-loop";

const originalIntent = process.env.DINEAI_LLM_INTENT;
const originalExplain = process.env.DINEAI_LLM_EXPLANATIONS;

afterEach(() => {
  process.env.DINEAI_LLM_INTENT = originalIntent;
  process.env.DINEAI_LLM_EXPLANATIONS = originalExplain;
});

describe("pickNextMatch", () => {
  const ranked = [
    { restaurantId: "a", restaurantName: "A", position: 1, matchScore: 90, summary: "First", slots: [{ time: "20:00", available: false }] },
    { restaurantId: "b", restaurantName: "B", position: 2, matchScore: 80, summary: "Second", slots: [{ time: "20:00", available: true }, { time: "20:30", available: true }] },
    { restaurantId: "c", restaurantName: "C", position: 3, matchScore: 70, summary: "Third", slots: [{ time: "19:30", available: true }] },
  ];

  it("keeps the same time on the next ranked house", () => {
    const pick = pickNextMatch({ failedRestaurantId: "a", requestedTime: "20:00", ranked, skipRestaurantIds: [] });
    expect(pick?.house.restaurantId).toBe("b");
    expect(pick?.sameTime).toBe(true);
    expect(pick?.time).toBe("20:00");
  });

  it("moves to the following house when the next match has no table", () => {
    const full = ranked.map((row) => (row.restaurantId === "b" ? { ...row, slots: row.slots.map((slot) => ({ ...slot, available: false })) } : row));
    const pick = pickNextMatch({ failedRestaurantId: "a", requestedTime: "20:00", ranked: full, skipRestaurantIds: [] });
    expect(pick?.house.restaurantId).toBe("c");
    expect(pick?.time).toBe("19:30");
    expect(pick?.sameTime).toBe(false);
  });

  it("skips a house the guest already lost", () => {
    const pick = pickNextMatch({ failedRestaurantId: "a", requestedTime: "20:00", ranked, skipRestaurantIds: ["b"] });
    expect(pick?.house.restaurantId).toBe("c");
  });
});

describe("reservation loop", () => {
  it("keeps handoffs unsent, pivots after a miss, and opens a watch only when the slot is free", async () => {
    process.env.DINEAI_LLM_INTENT = "0";
    process.env.DINEAI_LLM_EXPLANATIONS = "0";
    const store = createMemoryStore();
    const signed = await signup(store, { email: "ada@example.com", password: "tablesplease1", fullName: "Ada Marin" });
    const token = new URL(signed.devLink!).searchParams.get("token");
    const verified = await verifyEmailToken(store, token!);
    await login(store, { email: "ada@example.com", password: "tablesplease1" });
    const actor = { id: verified.id, role: "user" as const, emailVerified: true };

    const found = await createRecommendations(store, actor, {
      query: "Romantic dinner for two tonight, somewhere quiet with great wine, around €70 each, preferably Japanese or French.",
    });
    const date = found.intent.date ?? addDays(zonedParts(new Date()).isoDate, 1);
    const time = found.intent.time ?? "20:00";
    const partySize = found.intent.partySize ?? 2;
    const top = found.recommendations[0]!;
    const fallback = await nextTable(store, actor, {
      restaurantId: top.restaurant.id,
      date,
      time,
      partySize,
      occasion: "birthday",
      searchId: found.searchId,
    });
    expect(fallback).toBeTruthy();
    expect(fallback!.restaurantId).not.toBe(top.restaurant.id);
    expect(fallback!.date).toBe(date);
    expect(fallback!.partySize).toBe(partySize);
    expect(fallback!.occasion).toBe("birthday");
    expect(fallback!.searchId).toBe(found.searchId);

    const missed = await recordUnavailable(store, actor, {
      restaurantId: top.restaurant.id,
      date,
      time,
      partySize,
      occasion: "birthday",
      searchId: found.searchId,
    });
    expect(missed?.restaurantId).toBe(fallback!.restaurantId);
    const stored = (await store.listReservationRequests({ userId: actor.id })).find((row) => row.status === "failed");
    expect(stored?.channel).toBe("direct_booking");
    expect(stored?.status).not.toBe("sent");

    const open = fallback!.bookable
      ? await createBooking(store, actor, {
          restaurantId: fallback!.restaurantId,
          date,
          time: fallback!.time,
          partySize,
          notes: "birthday",
          searchId: found.searchId,
        }).catch(() => null)
      : null;
    if (open) expect(open.status === "confirmed" || open.status === "handoff").toBe(true);

    const inbox = await reservationInbox(store, actor);
    expect(inbox.some((item) => item.kind === "request" && item.status === "failed" && item.fallback?.restaurantId)).toBe(true);
    if (open?.status === "confirmed") {
      const held = inbox.find((item) => item.kind === "booking" && item.id === open.id);
      expect(held?.status).toBe("confirmed");
      expect(held?.label).toBe("Table confirmed");
    }
    expect(inbox.some((item) => item.status === "sent")).toBe(false);

    const now = new Date().toISOString();
    await store.addReservationRequest({
      id: "old-handoff",
      userId: actor.id,
      restaurantId: top.restaurant.id,
      restaurantName: top.restaurant.name,
      channel: "email",
      recipient: "desk@example.com",
      message: "A table, please.",
      subject: "Reservation",
      requestedDate: "2020-01-02",
      requestedTime: "20:00",
      partySize: 2,
      specialRequests: "",
      searchId: null,
      status: "opened_in_channel",
      externalReference: null,
      createdAt: now,
      updatedAt: now,
    });
    await store.addReservationRequest({
      id: "old-confirmed",
      userId: actor.id,
      restaurantId: top.restaurant.id,
      restaurantName: top.restaurant.name,
      channel: "email",
      recipient: "desk@example.com",
      message: "Confirmed by the desk.",
      subject: "Reservation",
      requestedDate: "2020-01-02",
      requestedTime: "20:00",
      partySize: 2,
      specialRequests: "",
      searchId: null,
      status: "confirmed",
      externalReference: null,
      createdAt: now,
      updatedAt: now,
    });

    const future = addDays(zonedParts(new Date()).isoDate, 3);
    const house = await store.getRestaurant(top.restaurant.id);
    const futureSlots = generateSlots({
      restaurantId: top.restaurant.id,
      hours: house!.openingHours,
      date: future,
      partySize,
      holds: [],
    });
    const closed = await watchSlot(store, actor, {
      restaurantId: top.restaurant.id,
      date: future,
      time: "04:00",
      partySize,
      searchId: found.searchId,
    });
    const sweep = await sweepReservationLoop(store, actor.id);
    expect(sweep.expired).toBeGreaterThanOrEqual(1);
    expect((await store.getReservationRequest("old-handoff"))?.status).toBe("expired");
    expect((await store.getReservationRequest("old-confirmed"))?.status).toBe("confirmed");
    const closedAfter = await store.getSlotWatch(closed.id);
    const fourAmOpen = futureSlots.some((slot) => slot.available && slot.time === "04:00");
    expect(closedAfter?.status).toBe(fourAmOpen ? "opened" : "watching");

    if (zonedTimeToUtc(fallback!.date, fallback!.time).getTime() > Date.now()) {
      const opened = await watchSlot(store, actor, {
        restaurantId: fallback!.restaurantId,
        date: fallback!.date,
        time: fallback!.time,
        partySize,
        occasion: "birthday",
        searchId: found.searchId,
      });
      await sweepReservationLoop(store, actor.id);
      const after = await store.getSlotWatch(opened.id);
      if (open && open.restaurantId === fallback!.restaurantId && open.time === fallback!.time && open.status !== "cancelled") {
        expect(after?.status).toBe("watching");
      } else {
        expect(after?.status).toBe("opened");
        const notes = await store.listNotifications(actor.id);
        expect(notes.some((note) => note.title === "A table opened")).toBe(true);
      }
    }
  });
});

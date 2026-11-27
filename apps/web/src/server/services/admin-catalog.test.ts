import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../store/demo";
import {
  deleteRestaurantAdmin,
  deleteReviewAdmin,
  saveRestaurantAdmin,
  saveRestaurantContactAdmin,
  saveReviewAdmin,
  searchRestaurantsAdmin,
} from "./ops";

const admin = { id: "00000000-0000-4000-8000-000000000001", role: "admin" as const, emailVerified: true };

const closed = { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null };

describe("admin catalog", () => {
  it("searches, saves a house, recomputes reviews, and deletes the booking with it", async () => {
    const store = createMemoryStore();
    const found = await searchRestaurantsAdmin(store, { q: "jardin", city: "Munich", published: true, limit: 10, offset: 0 });
    expect(found.rows.some((row) => row.name === "Le Jardin")).toBe(true);
    expect(found.rows.every((row) => row.city === "Munich" && row.published)).toBe(true);

    const hidden = await searchRestaurantsAdmin(store, { city: "Munich", published: false, limit: 5, offset: 0 });
    expect(hidden.total).toBe(0);

    const page = await searchRestaurantsAdmin(store, { city: "Munich", limit: 2, offset: 0 });
    expect(page.rows).toHaveLength(2);
    expect(page.total).toBeGreaterThan(2);

    const created = await saveRestaurantAdmin(store, admin, {
      name: "Admin Test House",
      description: "A room added from the admin catalog.",
      address: "Teststraße 1",
      city: "Munich",
      neighborhood: "Lehel",
      latitude: 48.14,
      longitude: 11.58,
      priceLevel: 2,
      typicalSpendMin: 20,
      typicalSpendMax: 40,
      cuisines: ["french"],
      features: ["wine"],
      atmospheres: ["quiet"],
      dietary: [],
      openingHours: { ...closed, fri: [{ open: "18:00", close: "22:00" }] },
      photos: [],
      menuHighlights: ["Soup", "Tart"],
      bookingProvider: "dineai",
      bookingUrl: null,
      phone: null,
      website: null,
      published: false,
      externalId: null,
      managerUserId: null,
    });
    expect(created.slug).toBe("admin-test-house");
    expect(created.menuHighlights).toEqual(["Soup", "Tart"]);
    expect(created.dataSource).toBe("admin");
    expect(created.published).toBe(false);

    const published = await saveRestaurantAdmin(store, admin, { published: true }, created.id);
    expect(published.published).toBe(true);
    expect(published.menuHighlights).toEqual(["Soup", "Tart"]);
    expect(published.name).toBe("Admin Test House");

    const contact = await saveRestaurantContactAdmin(store, admin, created.id, {
      phone: "+49 89 123456",
      email: "desk@example.com",
      phoneAvailable: true,
      verified: true,
    });
    expect(contact.phone).toBe("+49 89 123456");
    expect(contact.verifiedAt).toBeTruthy();

    const review = await saveReviewAdmin(store, admin, created.id, { rating: 4, body: "Quiet room and a clear menu." });
    expect((await store.getRestaurant(created.id))?.rating).toBe(4);
    expect((await store.getRestaurant(created.id))?.reviewCount).toBe(1);

    await saveReviewAdmin(store, admin, created.id, { rating: 2, body: "Updated note from the desk." }, review.id);
    expect((await store.getRestaurant(created.id))?.rating).toBe(2);
    expect((await store.listReviews(created.id))[0]?.userId).toBe(admin.id);

    await deleteReviewAdmin(store, admin, review.id);
    expect((await store.getRestaurant(created.id))?.rating).toBe(0);
    expect((await store.getRestaurant(created.id))?.reviewCount).toBe(0);

    await store.saveBooking({
      id: "33333333-3333-4333-8333-000000000099",
      userId: admin.id,
      restaurantId: created.id,
      restaurantName: created.name,
      bookingProvider: "dineai",
      externalBookingId: null,
      partySize: 2,
      date: "2026-10-16",
      time: "19:00",
      reservationAt: "2026-10-16T17:00:00.000Z",
      status: "confirmed",
      notes: "",
      phone: "",
      reminderSent: false,
      referenceCode: "TEST99",
      searchId: null,
      createdAt: "2026-10-11T12:00:00.000Z",
      bookingType: "table",
      dealId: null,
      dealVersion: null,
      termsSnapshot: null,
      idempotencyKey: null,
    });

    const removed = await deleteRestaurantAdmin(store, admin, created.id);
    expect(removed.name).toBe("Admin Test House");
    expect(await store.getRestaurant(created.id)).toBeNull();
    expect(await store.listBookings({ restaurantId: created.id })).toEqual([]);
    expect(await store.listReviews(created.id)).toEqual([]);
    expect(await store.getRestaurantContact(created.id)).toBeNull();
    const audit = await store.listAudit();
    expect(audit.some((entry) => entry.action === "restaurant.delete" && entry.target === created.id)).toBe(true);
  });
});

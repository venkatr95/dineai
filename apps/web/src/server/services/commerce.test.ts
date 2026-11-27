import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../store/demo";
import { signup, verifyEmailToken } from "./accounts";
import { createBooking } from "./booking";
import { berlinToday, dealIssues, inviteStaff, loyaltySummary, redeemBooking, redeemGift, createGift, reverseRedemption } from "./commerce";

const JARDIN = "11111111-1111-4111-8111-000000000001";
const KURA = "11111111-1111-4111-8111-000000000002";
const MEMBER_EVENING = "22222222-2222-4222-8222-000000000001";
const WELCOME = "22222222-2222-4222-8222-000000000002";

async function guest(store: ReturnType<typeof createMemoryStore>, email: string) {
  const signed = await signup(store, { email, password: "tablesplease1", fullName: "Ada Marin" });
  const token = new URL(signed.devLink!).searchParams.get("token");
  const user = await verifyEmailToken(store, token!);
  return { id: user.id, role: "user" as const, emailVerified: true, user };
}

describe("dining deals", () => {
  it("blocks a free guest and a too-large party, then redeems once", async () => {
    const store = createMemoryStore();
    const ada = await guest(store, "ada-deals@example.com");
    await expect(
      createBooking(store, ada, {
        restaurantId: JARDIN,
        date: "2026-10-13",
        time: "19:00",
        partySize: 2,
        dealId: MEMBER_EVENING,
      }),
    ).rejects.toMatchObject({ code: "ineligible" });

    await store.updateUser(ada.id, { plan: "plus" });
    await expect(
      createBooking(store, ada, {
        restaurantId: JARDIN,
        date: "2026-10-13",
        time: "19:00",
        partySize: 3,
        dealId: MEMBER_EVENING,
      }),
    ).rejects.toMatchObject({ code: "ineligible" });

    const booking = await createBooking(store, ada, {
      restaurantId: KURA,
      date: "2026-10-13",
      time: "19:00",
      partySize: 2,
      dealId: WELCOME,
      idempotencyKey: "book-replay-01",
    });
    const replayed = await createBooking(store, ada, {
      restaurantId: KURA,
      date: "2026-10-13",
      time: "19:00",
      partySize: 2,
      dealId: WELCOME,
      idempotencyKey: "book-replay-01",
    });
    expect(replayed.id).toBe(booking.id);
    expect(booking.bookingType).toBe("deal");
    expect(booking.termsSnapshot).toContain("Plus membership");

    const today = berlinToday();
    const visit = {
      ...booking,
      date: today,
      reservationAt: `${today}T17:00:00.000Z`,
    };
    await store.saveBooking(visit);
    const staffUser = await guest(store, "staff-deals@example.com");
    await inviteStaff(store, { id: "00000000-0000-4000-8000-000000000001", role: "admin", emailVerified: true }, {
      restaurantId: KURA,
      email: "staff-deals@example.com",
      role: "staff",
    });
    const outsider = await guest(store, "outsider@example.com");
    await expect(
      redeemBooking(store, outsider, { bookingId: visit.id, idempotencyKey: "idem-outsider-1" }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const first = await redeemBooking(store, staffUser, { referenceCode: visit.referenceCode, idempotencyKey: "idem-redeem-1" });
    expect(first.status).toBe("succeeded");
    const replay = await redeemBooking(store, staffUser, { bookingId: visit.id, idempotencyKey: "idem-redeem-1" });
    expect(replay.id).toBe(first.id);
    await expect(
      redeemBooking(store, staffUser, { bookingId: visit.id, idempotencyKey: "idem-redeem-2" }),
    ).rejects.toMatchObject({ code: "already_redeemed" });

    const loyalty = await loyaltySummary(store, ada.id);
    expect(loyalty.points).toBe(25);
    await reverseRedemption(store, { id: "00000000-0000-4000-8000-000000000001", role: "admin", emailVerified: true }, first.id, "Guest was double-charged by the house.");
    expect((await loyaltySummary(store, ada.id)).points).toBe(0);
  });

  it("rejects a deal whose weekday does not match", () => {
    const issues = dealIssues(
      {
        id: WELCOME,
        restaurantId: KURA,
        title: "Weekday lunch",
        summary: "Lunch only",
        dealType: "fixed_off",
        valueAmount: 10,
        currency: "EUR",
        minSpend: null,
        partySizeMin: 1,
        partySizeMax: 4,
        memberRequired: false,
        weekdays: ["mon"],
        timeStart: null,
        timeEnd: null,
        bookingRequired: true,
        redemptionCap: 1,
        status: "active",
        version: 1,
        terms: "Mondays only.",
        startsAt: null,
        endsAt: null,
        createdBy: null,
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-10-01T00:00:00.000Z",
      },
      { date: "2026-10-13", time: "19:00", partySize: 2, member: true },
      0,
    );
    expect(issues.some((issue) => issue.includes("only valid"))).toBe(true);
  });

  it("redeems a gift once", async () => {
    const store = createMemoryStore();
    const ada = await guest(store, "gift@example.com");
    const gift = await createGift(store, ada, 1);
    expect(gift.status).toBe("available");
    const redeemed = await redeemGift(store, ada, gift.code);
    expect(redeemed.status).toBe("redeemed");
    const account = await store.getUser(ada.id);
    expect(account?.plan).toBe("plus");
    await expect(redeemGift(store, ada, gift.code)).rejects.toMatchObject({ code: "unavailable" });
  });
});

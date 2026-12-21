import { afterEach, describe, expect, it } from "vitest";
import type { Intent } from "@dineai/types";
import { createMemoryStore } from "../store/demo";
import { signup, verifyEmailToken } from "./accounts";
import { createBooking } from "./booking";
import { deliverReservation, startChannelConnect } from "./channels";
import { nearbyVisit, nextTableWidget, planTravel, rememberVisit } from "./concierge";
import { adviseMenu, contextualOffer, createGroup, foodPassport, joinGroup, offerWallet, sharedBoard, voteInGroup } from "./platform";

const JARDIN = "11111111-1111-4111-8111-000000000001";
const MEMBER_EVENING = "22222222-2222-4222-8222-000000000001";
const ENV_KEYS = [
  "GOOGLE_GMAIL_CLIENT_ID",
  "GOOGLE_GMAIL_CLIENT_SECRET",
  "MICROSOFT_CLIENT_ID",
  "MICROSOFT_CLIENT_SECRET",
  "WHATSAPP_BUSINESS_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_DISPLAY_NUMBER",
] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

async function guest(store: ReturnType<typeof createMemoryStore>, email: string) {
  const signed = await signup(store, { email, password: "tablesplease1", fullName: "Ada Marin" });
  const token = new URL(signed.devLink!).searchParams.get("token");
  const user = await verifyEmailToken(store, token!);
  return { id: user.id, role: "user" as const, emailVerified: true };
}

function intent(patch: Partial<Intent> = {}): Intent {
  return {
    rawQuery: "french dinner",
    occasion: null,
    partySize: 2,
    date: "2026-12-22",
    time: "19:00",
    meal: "dinner",
    budgetMin: null,
    budgetMax: null,
    cuisines: ["french"],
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

describe("contextual offers", () => {
  it("attaches a nearby member offer and skips a far house, a wrong cuisine, and a free guest", async () => {
    const store = createMemoryStore();
    const restaurant = (await store.getRestaurant(JARDIN))!;
    const deal = (await store.getDeal(MEMBER_EVENING))!;
    const match = contextualOffer({ deal, restaurant, intent: intent(), distanceKm: 1.2, member: true });
    expect(match?.title).toBe(deal.title);
    expect(match?.distanceKm).toBe(1.2);
    expect(contextualOffer({ deal, restaurant, intent: intent(), distanceKm: 3, member: true })).toBeNull();
    expect(contextualOffer({ deal, restaurant, intent: intent({ cuisines: ["japanese"] }), distanceKm: 1, member: true })).toBeNull();
    expect(contextualOffer({ deal, restaurant, intent: intent(), distanceKm: 1, member: false })).toBeNull();
    expect(contextualOffer({ deal, restaurant, intent: intent({ time: "12:00" }), distanceKm: 1, member: true })).toBeNull();
  });
});

describe("groups, passport, and planner", () => {
  it("blends a dinner, lets a friend vote, and relaxes an impossible diet", async () => {
    const store = createMemoryStore();
    const ada = await guest(store, "ada-group@example.com");
    const board = await createGroup(store, ada, { title: "Birthday", city: "Munich", date: "2026-12-22", time: "19:30", partySize: 4, occasion: "quiet dinner" });
    expect(board.group.shareUrl).toContain("/g/");
    expect(board.places.length).toBeGreaterThan(0);
    const joined = await joinGroup(store, board.group.shareToken, { displayName: "Noah", dietary: ["kosher", "halal"] });
    expect(joined.board.relaxedDietary).toBe(true);
    expect(joined.board.places.length).toBeGreaterThan(0);
    const voted = await voteInGroup(store, board.group.shareToken, joined.memberId, board.places[0]!.restaurantId);
    expect(voted.places[0]?.votes).toBe(1);
    const publicBoard = await sharedBoard(store, board.group.shareToken);
    expect(publicBoard.group).not.toHaveProperty("shareToken");
    expect(JSON.stringify(publicBoard)).not.toContain("ada-group@example.com");
    const names = (await store.listAnalytics()).map((event) => event.name);
    expect(names).toEqual(expect.arrayContaining(["group_created", "group_joined", "group_vote"]));
  });

  it("plans three meals, leaves an empty city blank, and remembers a past visit once", async () => {
    const store = createMemoryStore();
    const ada = await guest(store, "ada-plan@example.com");
    const plan = await planTravel(store, ada, {
      startDate: "2026-12-22",
      nights: 2,
      partySize: 2,
      notes: "a quiet dinner",
      city: "Munich",
      cities: ["Munich", "Atlantis"],
    });
    expect(plan.days[0]?.city).toBe("Munich");
    expect(plan.days[0]?.meals.breakfast?.time).toBe("09:00");
    expect(plan.days[0]?.meals.lunch?.time).toBe("12:30");
    expect(plan.days[0]?.meals.dinner?.time).toBe("19:30");
    expect(plan.days[0]?.meals.dinner?.restaurant.managerUserId).toBeNull();
    expect(plan.nights[0]?.recommendation?.restaurant.id).toBe(plan.days[0]?.meals.dinner?.restaurant.id);
    expect(plan.days[1]?.note).toBe("No houses in Atlantis yet.");
    expect(plan.days[1]?.meals.dinner).toBeNull();

    const booking = await createBooking(store, ada, { restaurantId: JARDIN, date: "2026-12-22", time: "19:00", partySize: 2 });
    const widget = await nextTableWidget(store, ada);
    expect(widget.booking?.id).toBe(booking.id);
    expect(widget.booking && "secondsLeft" in widget.booking).toBe(true);
    await store.saveBooking({ ...booking, date: "2026-12-01", reservationAt: "2026-12-01T18:00:00.000Z", status: "completed" });
    expect((await nextTableWidget(store, ada)).booking).toBeNull();
    const near = await nearbyVisit(store, ada, 48.1402, 11.5874);
    expect(near.prompt?.bookingId).toBe(booking.id);
    expect((await nearbyVisit(store, ada, 48.2, 11.7)).prompt).toBeNull();
    const remembered = await rememberVisit(store, ada, { bookingId: booking.id, keep: true });
    expect(remembered.points).toBe(5);
    expect((await rememberVisit(store, ada, { bookingId: booking.id, keep: true })).points).toBe(0);
    const passport = await foodPassport(store, ada);
    expect(passport.visits).toBe(1);
    expect(passport.points).toBe(5);
    expect(passport.wrapped.lines[0]).toContain("1 table");
    const wallet = await offerWallet(store, ada);
    expect(wallet.passes[0]?.payload).toBe(`dineai:${booking.referenceCode}`);
    const advised = await adviseMenu(store, ada, { text: "Walnut tart\nComté soufflé", dietary: ["nuts"] });
    expect(advised.skipped.map((row) => row.dish)).toContain("Walnut tart");
    expect(advised.picks.map((row) => row.dish)).toContain("Comté soufflé");
    expect(advised.picks.find((row) => row.dish === "Comté soufflé")?.why).toContain("No dietary conflict");
  });

  it("keeps pasted lines when the scanner is off and asks Plus to scan once the cap is on", async () => {
    const store = createMemoryStore();
    const ada = await guest(store, "ada-scan@example.com");
    await store.setFlag("premium_limits", true);
    await expect(adviseMenu(store, ada, { text: "Comté soufflé €11", source: "scan" })).rejects.toMatchObject({ code: "upgrade_required" });
    const pasted = await adviseMenu(store, ada, { text: "Comté soufflé" });
    expect(pasted.picks.map((row) => row.dish)).toContain("Comté soufflé");
    await store.updateUser(ada.id, { plan: "plus" });
    const scanned = await adviseMenu(store, ada, { text: "DESSERTS\nComté soufflé €11", source: "scan" });
    expect(scanned.picks.map((row) => row.dish)).toEqual(["Comté soufflé"]);
    await store.setFlag("menu_scanner", false);
    await expect(adviseMenu(store, ada, { text: "Comté soufflé", source: "scan" })).rejects.toMatchObject({ code: "disabled" });
    expect((await adviseMenu(store, ada, { text: "Comté soufflé" })).picks.map((row) => row.dish)).toContain("Comté soufflé");
  });
});

describe("connected send", () => {
  it("refuses a send without a connection and marks nothing sent when the provider rejects it", async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    const store = createMemoryStore();
    const ada = await guest(store, "ada-mail@example.com");
    const started = await startChannelConnect(store, ada, "gmail");
    expect(started.available).toBe(false);
    expect(started.url).toBeNull();
    const request = {
      id: "req-1",
      userId: ada.id,
      restaurantId: JARDIN,
      restaurantName: "Le Jardin",
      channel: "email" as const,
      recipient: "desk@example.com",
      message: "A table for two, please.",
      subject: "Reservation",
      requestedDate: "2026-12-22",
      requestedTime: "19:00",
      partySize: 2,
      specialRequests: "",
      searchId: null,
      status: "awaiting_user_approval" as const,
      externalReference: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await store.addReservationRequest(request);
    await expect(deliverReservation(store, ada.id, request, fetch)).rejects.toMatchObject({ code: "channel_not_connected" });
    expect((await store.getReservationRequest(request.id))?.status).toBe("awaiting_user_approval");

    await store.saveChannelConnection({
      id: "conn-1",
      userId: ada.id,
      provider: "gmail",
      accountLabel: "ada@example.com",
      status: "connected",
      accessToken: "token",
      refreshToken: "",
      expiresAt: null,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    });
    const reject = (async () => new Response("no", { status: 500 })) as typeof fetch;
    await expect(deliverReservation(store, ada.id, request, reject, "gmail")).rejects.toMatchObject({ code: "send_failed" });
    expect((await store.getReservationRequest(request.id))?.status).toBe("awaiting_user_approval");

    await store.saveChannelConnection({
      id: "conn-2",
      userId: ada.id,
      provider: "gmail",
      accountLabel: "admin@dineai.com",
      status: "connected",
      accessToken: "token",
      refreshToken: "",
      expiresAt: null,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    });
    await expect(deliverReservation(store, ada.id, request, fetch, "gmail")).rejects.toMatchObject({ code: "invalid_account" });

    await store.saveChannelConnection({
      id: "conn-3",
      userId: ada.id,
      provider: "gmail",
      accountLabel: "ada@example.com",
      status: "connected",
      accessToken: "token",
      refreshToken: "",
      expiresAt: null,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    });
    const accept = (async () => new Response(JSON.stringify({ id: "msg-1" }), { status: 200 })) as typeof fetch;
    const sent = await deliverReservation(store, ada.id, request, accept, "gmail");
    expect(sent.id).toBe("msg-1");
    expect((await store.getReservationRequest(request.id))?.status).toBe("awaiting_user_approval");
    const names = (await store.listAnalytics()).map((event) => event.name);
    expect(names).toContain("channel_sent");
  });
});

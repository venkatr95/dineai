import { randomBytes } from "node:crypto";
import { z } from "zod";
import { LAUNCH_TIMEZONE } from "@dineai/config";
import type { Actor, Deal, GiftMembership, StoredUser } from "../domain";
import { HttpError } from "../errors";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireRole, requireUser } from "./accounts";

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const LOYALTY_POINTS_PER_REDEMPTION = 25;

const DealInputSchema = z.object({
  restaurantId: z.string().uuid(),
  title: z.string().min(3).max(80),
  summary: z.string().min(3).max(400),
  dealType: z.enum(["percent_off", "fixed_off", "set_menu", "complimentary"]),
  valueAmount: z.number().int().min(0).max(10000),
  currency: z.string().min(3).max(3).default("EUR"),
  minSpend: z.number().int().min(0).nullable().optional(),
  partySizeMin: z.number().int().min(1).max(20),
  partySizeMax: z.number().int().min(1).max(20),
  memberRequired: z.boolean(),
  weekdays: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).default([]),
  timeStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  timeEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  bookingRequired: z.boolean().default(true),
  redemptionCap: z.number().int().positive().nullable().optional(),
  status: z.enum(["draft", "scheduled", "active", "paused", "expired", "suspended"]).default("draft"),
  terms: z.string().min(10).max(2000),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});

export type DealCheck = {
  date: string;
  time: string;
  partySize: number;
  member: boolean;
};

/** Pure eligibility. Empty list means the offer can be booked or redeemed under these facts. */
export function dealIssues(deal: Deal, check: DealCheck, redeemedCount: number, now = new Date()): string[] {
  const issues: string[] = [];
  if (deal.status === "suspended") issues.push("This offer is suspended.");
  if (deal.status !== "active" && deal.status !== "paused") issues.push("This offer is not active.");
  if (deal.startsAt && new Date(deal.startsAt).getTime() > now.getTime()) issues.push("This offer has not started.");
  if (deal.endsAt && new Date(deal.endsAt).getTime() < now.getTime()) issues.push("This offer has ended.");
  if (deal.memberRequired && !check.member) issues.push("Plus membership is required.");
  if (check.partySize < deal.partySizeMin || check.partySize > deal.partySizeMax) {
    issues.push(`Party size must be ${deal.partySizeMin}–${deal.partySizeMax}.`);
  }
  if (deal.weekdays.length > 0 && !deal.weekdays.includes(weekday(check.date))) {
    issues.push(`This offer is only valid on ${deal.weekdays.join(", ")}.`);
  }
  if (deal.timeStart && check.time < deal.timeStart) issues.push(`This offer starts at ${deal.timeStart}.`);
  if (deal.timeEnd && check.time > deal.timeEnd) issues.push(`This offer ends at ${deal.timeEnd}.`);
  if (deal.minSpend != null && deal.minSpend > 0) {
    issues.push(`Minimum spend €${deal.minSpend} is checked by the restaurant.`);
  }
  if (deal.redemptionCap != null && redeemedCount >= deal.redemptionCap) issues.push("This offer has reached its redemption cap.");
  if (deal.dealType === "percent_off" && (deal.valueAmount < 1 || deal.valueAmount > 100)) {
    issues.push("Percent offers must be between 1 and 100.");
  }
  return issues.filter((issue) => !issue.startsWith("Minimum spend"));
}

export function weekday(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  return WEEKDAYS[date.getUTCDay()] ?? "mon";
}

export function berlinToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LAUNCH_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

async function track(store: Store, userId: string | null, name: string, properties: Record<string, unknown>) {
  await store.track({
    id: newId(),
    userId,
    name,
    properties: { schema: 1, platform: "api", ...properties },
    createdAt: new Date().toISOString(),
  });
}

export async function restaurantAccess(store: Store, actor: Actor, restaurantId: string): Promise<"admin" | "manager" | "staff" | null> {
  if (actor.role === "admin") return "admin";
  const restaurant = await store.getRestaurant(restaurantId);
  if (restaurant?.managerUserId === actor.id) return "manager";
  const rows = await store.listStaff({ userId: actor.id, restaurantId });
  const active = rows.find((row) => row.active);
  if (!active) return null;
  return active.role === "manager" ? "manager" : "staff";
}

export async function accessibleRestaurants(store: Store, actor: Actor, level: "staff" | "manager") {
  if (actor.role === "admin") return store.listRestaurants();
  const staff = await store.listStaff({ userId: actor.id });
  const ids = new Set<string>();
  for (const row of staff) {
    if (!row.active) continue;
    if (level === "staff" || row.role === "manager") ids.add(row.restaurantId);
  }
  const [assigned, managed] = await Promise.all([
    store.listRestaurants({ ids: [...ids] }),
    store.listRestaurants({ managerUserId: actor.id }),
  ]);
  const byId = new Map<string, (typeof assigned)[number]>();
  for (const restaurant of [...assigned, ...managed]) byId.set(restaurant.id, restaurant);
  return [...byId.values()];
}

async function requireRestaurant(store: Store, actor: Actor, restaurantId: string, level: "staff" | "manager") {
  const access = await restaurantAccess(store, actor, restaurantId);
  if (!access) throw new HttpError(403, "forbidden", "You cannot manage this restaurant.");
  if (level === "manager" && access === "staff") throw new HttpError(403, "forbidden", "A manager has to do that.");
  return access;
}

export async function publicDeals(store: Store, restaurantId?: string) {
  const deals = await store.listDeals(restaurantId ? { restaurantId } : undefined);
  return deals.filter((deal) => deal.status === "active");
}

export async function assertBookableDeal(
  store: Store,
  user: StoredUser,
  restaurantId: string,
  dealId: string,
  check: { date: string; time: string; partySize: number },
): Promise<Deal> {
  const deal = await store.getDeal(dealId);
  if (!deal || deal.restaurantId !== restaurantId) throw new HttpError(404, "not_found", "That offer is not on this restaurant.");
  if (deal.status !== "active") throw new HttpError(409, "deal_inactive", "That offer is not open for new bookings.");
  const redeemed = (await store.listRedemptions({ restaurantId })).filter((row) => row.dealId === deal.id && row.status === "succeeded").length;
  const issues = dealIssues(deal, { ...check, member: user.plan === "plus" }, redeemed);
  if (issues.length) throw new HttpError(409, "ineligible", issues[0] ?? "This offer does not apply.");
  return deal;
}

export async function savePartnerDeal(store: Store, actor: Actor | null, input: unknown, dealId?: string) {
  const user = requireUser(actor);
  const parsed = DealInputSchema.parse(input);
  if (parsed.partySizeMin > parsed.partySizeMax) throw new HttpError(400, "invalid", "Party size minimum is above the maximum.");
  if (parsed.dealType === "percent_off" && (parsed.valueAmount < 1 || parsed.valueAmount > 100)) {
    throw new HttpError(400, "invalid", "A percent offer must be between 1 and 100.");
  }
  if (parsed.dealType === "complimentary") parsed.valueAmount = 0;
  await requireRestaurant(store, user, parsed.restaurantId, "manager");
  const now = new Date().toISOString();
  const existing = dealId ? await store.getDeal(dealId) : null;
  if (dealId && (!existing || existing.restaurantId !== parsed.restaurantId)) {
    throw new HttpError(404, "not_found", "Offer not found.");
  }
  const version = existing ? existing.version + (existing.terms !== parsed.terms || existing.valueAmount !== parsed.valueAmount ? 1 : 0) : 1;
  const deal: Deal = {
    id: existing?.id ?? newId(),
    restaurantId: parsed.restaurantId,
    title: parsed.title,
    summary: parsed.summary,
    dealType: parsed.dealType,
    valueAmount: parsed.valueAmount,
    currency: parsed.currency.toUpperCase(),
    minSpend: parsed.minSpend ?? null,
    partySizeMin: parsed.partySizeMin,
    partySizeMax: parsed.partySizeMax,
    memberRequired: parsed.memberRequired,
    weekdays: parsed.weekdays,
    timeStart: parsed.timeStart ?? null,
    timeEnd: parsed.timeEnd ?? null,
    bookingRequired: parsed.bookingRequired,
    redemptionCap: parsed.redemptionCap ?? null,
    status: parsed.status,
    version,
    terms: parsed.terms,
    startsAt: parsed.startsAt ?? null,
    endsAt: parsed.endsAt ?? null,
    createdBy: existing?.createdBy ?? user.id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await store.saveDeal(deal);
  if (!existing || version !== existing.version) {
    await store.addDealVersion({ id: newId(), dealId: deal.id, version, terms: deal.terms, snapshot: deal, createdAt: now });
  }
  await store.audit({
    id: newId(),
    actorId: user.id,
    action: existing ? "deal.update" : "deal.create",
    target: deal.id,
    metadata: { status: deal.status, version },
    createdAt: now,
  });
  await track(store, user.id, existing ? "deal_published" : "deal_published", { dealId: deal.id, status: deal.status });
  return deal;
}

export async function setDealStatus(store: Store, actor: Actor | null, dealId: string, status: Deal["status"], reason: string) {
  const user = requireUser(actor);
  const deal = await store.getDeal(dealId);
  if (!deal) throw new HttpError(404, "not_found", "Offer not found.");
  await requireRestaurant(store, user, deal.restaurantId, "manager");
  if (!reason.trim()) throw new HttpError(400, "reason_required", "Say why you are changing this offer.");
  const next = { ...deal, status, updatedAt: new Date().toISOString() };
  await store.saveDeal(next);
  await store.audit({
    id: newId(),
    actorId: user.id,
    action: status === "suspended" ? "deal.suspend" : "deal.status",
    target: deal.id,
    metadata: { status, reason },
    createdAt: next.updatedAt,
  });
  await track(store, user.id, status === "paused" || status === "suspended" ? "deal_paused" : "deal_published", { dealId: deal.id, status });
  return next;
}

const locks = new Map<string, Promise<void>>();

async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = () => resolve();
  });
  const tail = previous.then(() => gate);
  locks.set(key, tail);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === tail) locks.delete(key);
  }
}

export async function redeemBooking(store: Store, actor: Actor | null, input: { referenceCode?: string; bookingId?: string; idempotencyKey?: string }) {
  const user = requireUser(actor);
  const key = (input.idempotencyKey || "").trim();
  if (key.length < 8) throw new HttpError(400, "invalid", "Send an idempotency key of at least 8 characters.");
  const existingKey = (await store.listRedemptions({ idempotencyKey: key }))[0];
  if (existingKey) return existingKey;

  const booking = input.bookingId
    ? await store.getBooking(input.bookingId)
    : (await store.listBookings({ referenceCode: (input.referenceCode ?? "").trim() }))[0] ?? null;
  if (!booking) throw new HttpError(404, "not_found", "Booking not found.");
  await requireRestaurant(store, user, booking.restaurantId, "staff");

  return withLock(`redeem:${booking.id}`, async () => {
    const again = (await store.listRedemptions({ idempotencyKey: key }))[0];
    if (again) return again;
    const prior = (await store.listRedemptions({ bookingId: booking.id })).find((row) => row.status === "succeeded");
    if (prior) throw new HttpError(409, "already_redeemed", "This booking was already redeemed.");
    if (booking.bookingType !== "deal" || !booking.dealId) {
      throw new HttpError(409, "not_a_deal", "This is a table booking, not a dining-deal visit.");
    }
    if (booking.status !== "confirmed") throw new HttpError(409, "not_redeemable", "Only a confirmed booking can be redeemed.");
    const deal = await store.getDeal(booking.dealId);
    if (!deal) throw new HttpError(404, "not_found", "The offer on this booking no longer exists.");
    if (deal.status === "suspended") throw new HttpError(409, "suspended", "This offer is suspended. Do not redeem it.");
    if (berlinToday() !== booking.date) {
      throw new HttpError(409, "wrong_day", "Redeem this offer on the day of the booking.");
    }
    const guest = await store.getUser(booking.userId);
    const redeemed = (await store.listRedemptions()).filter((row) => row.dealId === deal.id && row.status === "succeeded").length;
    const issues = dealIssues(
      { ...deal, status: deal.status === "paused" ? "active" : deal.status, terms: booking.termsSnapshot || deal.terms },
      { date: booking.date, time: booking.time, partySize: booking.partySize, member: guest?.plan === "plus" },
      redeemed,
    ).filter((issue) => issue !== "This offer is not active.");
    if (deal.status !== "active" && deal.status !== "paused") issues.unshift("This offer is not active.");
    if (issues.length) throw new HttpError(409, "ineligible", issues[0] ?? "This offer cannot be redeemed.");

    const now = new Date().toISOString();
    const redemption = {
      id: newId(),
      bookingId: booking.id,
      dealId: deal.id,
      dealVersion: booking.dealVersion ?? deal.version,
      userId: booking.userId,
      restaurantId: booking.restaurantId,
      actorId: user.id,
      status: "succeeded" as const,
      reason: "",
      idempotencyKey: key,
      createdAt: now,
    };
    await store.saveRedemption(redemption);
    const points = guest?.plan === "plus" ? LOYALTY_POINTS_PER_REDEMPTION : 0;
    if (points > 0) {
      await store.addLoyalty({
        id: newId(),
        userId: booking.userId,
        source: "redemption",
        rule: `plus_redemption_${LOYALTY_POINTS_PER_REDEMPTION}`,
        points,
        bookingId: booking.id,
        redemptionId: redemption.id,
        reversalOf: null,
        note: "",
        actorId: user.id,
        createdAt: now,
      });
    }
    await store.audit({
      id: newId(),
      actorId: user.id,
      action: "redemption.succeeded",
      target: redemption.id,
      metadata: { bookingId: booking.id, dealId: deal.id, points },
      createdAt: now,
    });
    await track(store, booking.userId, "redemption_completed", { bookingId: booking.id, dealId: deal.id, points });
    return redemption;
  });
}

export async function loyaltySummary(store: Store, userId: string) {
  const rows = await store.listLoyalty(userId);
  const points = rows.reduce((sum, row) => sum + row.points, 0);
  return { points, entries: rows };
}

export async function membershipSummary(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const account = await store.getUser(user.id);
  if (!account) throw new HttpError(401, "auth_required", "Sign in to continue.");
  const loyalty = await loyaltySummary(store, user.id);
  const redemptions = (await store.listRedemptions({ userId: user.id })).filter((row) => row.status === "succeeded");
  const deals = await store.listDeals();
  const byId = new Map(deals.map((deal) => [deal.id, deal]));
  let recordedSavingsEur = 0;
  for (const redemption of redemptions) {
    const deal = byId.get(redemption.dealId);
    if (deal?.dealType === "fixed_off") recordedSavingsEur += deal.valueAmount;
  }
  return {
    plan: account.plan,
    renewsAt: account.planRenewsAt,
    plusCreditMonths: account.plusCreditMonths,
    points: loyalty.points,
    redemptions: redemptions.length,
    recordedSavingsEur,
    entitlements: account.plan === "plus"
      ? [
          "Member dining offers",
          "Loyalty points on redeemed visits",
          "Unlimited concierge searches when the free cap is on",
          "Multi-night travel planner",
          "Menu photo scanner when the free cap is on",
        ]
      : ["Public discovery", "Table booking", "Member offers stay locked until Plus is active"],
  };
}

export async function adjustLoyalty(store: Store, actor: Actor | null, input: { userId: string; points: number; reason: string }) {
  const admin = requireRole(actor, ["admin"]);
  if (!input.reason.trim()) throw new HttpError(400, "reason_required", "A reason is required.");
  if (!Number.isInteger(input.points) || input.points === 0) throw new HttpError(400, "invalid", "Points must be a non-zero integer.");
  const target = await store.getUser(input.userId);
  if (!target) throw new HttpError(404, "not_found", "Guest not found.");
  const now = new Date().toISOString();
  const entry = {
    id: newId(),
    userId: target.id,
    source: "adjustment" as const,
    rule: "admin_adjustment",
    points: input.points,
    bookingId: null,
    redemptionId: null,
    reversalOf: null,
    note: input.reason.trim(),
    actorId: admin.id,
    createdAt: now,
  };
  await store.addLoyalty(entry);
  await store.audit({
    id: newId(),
    actorId: admin.id,
    action: "loyalty.adjust",
    target: target.id,
    metadata: { points: input.points, reason: input.reason.trim() },
    createdAt: now,
  });
  return entry;
}

export async function reverseRedemption(store: Store, actor: Actor | null, redemptionId: string, reason: string) {
  const admin = requireRole(actor, ["admin"]);
  if (!reason.trim()) throw new HttpError(400, "reason_required", "A reason is required.");
  const redemption = (await store.listRedemptions()).find((row) => row.id === redemptionId);
  if (!redemption || redemption.status !== "succeeded") throw new HttpError(404, "not_found", "Redemption not found.");
  const now = new Date().toISOString();
  const reversed = { ...redemption, status: "rejected" as const, reason: reason.trim() };
  await store.saveRedemption(reversed);
  const earned = (await store.listLoyalty(redemption.userId)).find((row) => row.redemptionId === redemption.id && row.points > 0);
  if (earned) {
    await store.addLoyalty({
      id: newId(),
      userId: redemption.userId,
      source: "reversal",
      rule: "redemption_reversal",
      points: -earned.points,
      bookingId: redemption.bookingId,
      redemptionId: redemption.id,
      reversalOf: earned.id,
      note: reason.trim(),
      actorId: admin.id,
      createdAt: now,
    });
  }
  await store.audit({
    id: newId(),
    actorId: admin.id,
    action: "redemption.reverse",
    target: redemption.id,
    metadata: { reason: reason.trim() },
    createdAt: now,
  });
  return reversed;
}

const CollectionInput = z.object({
  title: z.string().min(2).max(80),
  visibility: z.enum(["private", "public"]),
  restaurantIds: z.array(z.string().uuid()).max(50),
});

export async function saveCollection(store: Store, actor: Actor | null, input: unknown, id?: string) {
  const user = requireUser(actor);
  const parsed = CollectionInput.parse(input);
  const existing = id ? await store.getCollection(id) : null;
  if (id && (!existing || existing.ownerId !== user.id)) throw new HttpError(404, "not_found", "Collection not found.");
  const now = new Date().toISOString();
  const collection = {
    id: existing?.id ?? newId(),
    ownerId: user.id,
    title: parsed.title,
    visibility: parsed.visibility,
    restaurantIds: [...new Set(parsed.restaurantIds)],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await store.saveCollection(collection);
  return collection;
}

export async function createGift(store: Store, actor: Actor | null, months: number) {
  const user = requireUser(actor);
  if (![1, 3, 12].includes(months)) throw new HttpError(400, "invalid", "Gifts are 1, 3, or 12 months.");
  const now = new Date().toISOString();
  const demo = store.mode === "demo";
  const gift: GiftMembership = {
    id: newId(),
    purchaserId: user.id,
    code: `NT-${randomBytes(4).toString("hex").toUpperCase()}`,
    months,
    status: demo || user.role === "admin" ? "available" : "pending_payment",
    redeemedBy: null,
    createdAt: now,
    redeemedAt: null,
  };
  await store.saveGift(gift);
  await store.audit({
    id: newId(),
    actorId: user.id,
    action: "gift.create",
    target: gift.id,
    metadata: { months, status: gift.status },
    createdAt: now,
  });
  return gift;
}

export async function redeemGift(store: Store, actor: Actor | null, code: string) {
  const user = requireUser(actor);
  const gift = (await store.listGifts({ code: code.trim() }))[0];
  if (!gift) throw new HttpError(404, "not_found", "Gift code not found.");
  if (gift.status !== "available") throw new HttpError(409, "unavailable", "That gift cannot be redeemed.");
  const account = await store.getUser(user.id);
  if (!account) throw new HttpError(401, "auth_required", "Sign in to continue.");
  const now = new Date();
  const renews = account.planRenewsAt ? new Date(account.planRenewsAt) : now;
  const base = renews.getTime() > now.getTime() ? renews : now;
  const nextRenews = new Date(base);
  nextRenews.setUTCMonth(nextRenews.getUTCMonth() + gift.months);
  await store.updateUser(account.id, {
    plan: "plus",
    planRenewsAt: nextRenews.toISOString(),
    plusCreditMonths: account.plusCreditMonths + gift.months,
  });
  const saved = { ...gift, status: "redeemed" as const, redeemedBy: account.id, redeemedAt: now.toISOString() };
  await store.saveGift(saved);
  await store.audit({
    id: newId(),
    actorId: account.id,
    action: "gift.redeem",
    target: gift.id,
    metadata: { months: gift.months },
    createdAt: now.toISOString(),
  });
  await track(store, account.id, "membership_activated", { source: "gift", months: gift.months });
  return saved;
}

const DisputeInput = z.object({
  kind: z.enum(["booking", "redemption", "payment", "membership"]),
  reason: z.string().min(8).max(1000),
  bookingId: z.string().uuid().nullable().optional(),
  redemptionId: z.string().uuid().nullable().optional(),
});

export async function openDispute(store: Store, actor: Actor | null, input: unknown) {
  const user = requireUser(actor);
  const parsed = DisputeInput.parse(input);
  const now = new Date().toISOString();
  const dispute = {
    id: newId(),
    userId: user.id,
    bookingId: parsed.bookingId ?? null,
    redemptionId: parsed.redemptionId ?? null,
    kind: parsed.kind,
    reason: parsed.reason,
    status: "open" as const,
    resolution: "",
    actorId: null,
    createdAt: now,
    updatedAt: now,
  };
  await store.saveDispute(dispute);
  return dispute;
}

export async function resolveDispute(store: Store, actor: Actor | null, id: string, input: { status: "resolved" | "rejected"; resolution: string }) {
  const admin = requireRole(actor, ["admin"]);
  if (!input.resolution.trim()) throw new HttpError(400, "reason_required", "Write the resolution.");
  const dispute = await store.getDispute(id);
  if (!dispute) throw new HttpError(404, "not_found", "Dispute not found.");
  const now = new Date().toISOString();
  const next = { ...dispute, status: input.status, resolution: input.resolution.trim(), actorId: admin.id, updatedAt: now };
  await store.saveDispute(next);
  await store.audit({
    id: newId(),
    actorId: admin.id,
    action: "dispute.resolve",
    target: dispute.id,
    metadata: { status: input.status, resolution: next.resolution },
    createdAt: now,
  });
  return next;
}

export async function inviteStaff(store: Store, actor: Actor | null, input: { restaurantId: string; email: string; role: "manager" | "staff" }) {
  const user = requireUser(actor);
  await requireRestaurant(store, user, input.restaurantId, "manager");
  const person = await store.getUserByEmail(input.email.trim().toLowerCase());
  if (!person) throw new HttpError(404, "not_found", "That person needs a DineAI account before you can add them.");
  if (person.id === user.id && user.role !== "admin") throw new HttpError(400, "invalid", "You are already on this restaurant.");
  const existing = (await store.listStaff({ userId: person.id, restaurantId: input.restaurantId }))[0];
  const now = new Date().toISOString();
  const staff = {
    id: existing?.id ?? newId(),
    userId: person.id,
    restaurantId: input.restaurantId,
    role: input.role,
    active: true,
    createdAt: existing?.createdAt ?? now,
  };
  await store.saveStaff(staff);
  await store.audit({
    id: newId(),
    actorId: user.id,
    action: "staff.upsert",
    target: staff.id,
    metadata: { restaurantId: input.restaurantId, role: input.role, userId: person.id },
    createdAt: now,
  });
  return staff;
}

export async function deactivateStaff(store: Store, actor: Actor | null, staffId: string) {
  const user = requireUser(actor);
  const row = (await store.listStaff()).find((item) => item.id === staffId);
  if (!row) throw new HttpError(404, "not_found", "Staff record not found.");
  await requireRestaurant(store, user, row.restaurantId, "manager");
  const next = { ...row, active: false };
  await store.saveStaff(next);
  await store.audit({
    id: newId(),
    actorId: user.id,
    action: "staff.deactivate",
    target: row.id,
    metadata: { restaurantId: row.restaurantId },
    createdAt: new Date().toISOString(),
  });
  return next;
}

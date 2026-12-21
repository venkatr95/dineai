import { randomBytes } from "node:crypto";
import { parseIntentHeuristic, runRecommendationPipeline } from "@dineai/ai";
import { MUNICH_CENTER, cuisineLabel } from "@dineai/config";
import type { Intent, Restaurant } from "@dineai/types";
import { haversineKm, menuLinesFromOcr, plusFeatureAccess } from "@dineai/utils";
import type { Actor, Deal, DiningGroup, DiningGroupMember } from "../domain";
import { appUrl } from "../env";
import { HttpError } from "../errors";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";
import { dealIssues } from "./commerce";

export interface ContextOffer {
  id: string;
  title: string;
  summary: string;
  timeEnd: string | null;
  distanceKm: number;
}

export function contextualOffer(input: {
  deal: Deal;
  restaurant: Restaurant;
  intent: Intent;
  distanceKm: number;
  member: boolean;
  redeemedCount?: number;
}): ContextOffer | null {
  const { deal, restaurant, intent, distanceKm, member } = input;
  if (deal.status !== "active" || deal.restaurantId !== restaurant.id) return null;
  if (distanceKm > 2.5) return null;
  const date = intent.date ?? new Date().toISOString().slice(0, 10);
  const time = intent.time ?? "19:30";
  const party = intent.partySize ?? deal.partySizeMin;
  const issues = dealIssues(deal, { date, time, partySize: party, member }, input.redeemedCount ?? 0);
  if (issues.length) return null;
  if (intent.cuisines.length && !restaurant.cuisines.some((id) => intent.cuisines.includes(id))) return null;
  return {
    id: deal.id,
    title: deal.title,
    summary: deal.summary,
    timeEnd: deal.timeEnd,
    distanceKm,
  };
}

const ALLERGENS: Record<string, RegExp> = {
  vegetarian: /beef|pork|chicken|fish|meat|lamb|bacon/i,
  vegan: /beef|pork|chicken|fish|meat|lamb|bacon|cheese|egg|honey|butter|cream/i,
  gluten: /bread|pasta|wheat|flour|noodle/i,
  nuts: /nut|almond|walnut|peanut|pistachio|hazelnut/i,
};

export async function adviseMenu(
  store: Store,
  actor: Actor | null,
  input: { restaurantId?: string; text?: string; dietary?: string[]; source?: string },
) {
  const user = requireUser(actor);
  const scanned = input.source === "scan";
  if (scanned) {
    const account = await store.getUser(user.id);
    const access = plusFeatureAccess(await store.listFlags(), account?.plan ?? "free", "menu_scanner");
    if (!access.ok) {
      if (access.reason === "disabled") throw new HttpError(404, "disabled", "The menu scanner is turned off.");
      throw new HttpError(402, "upgrade_required", "Scanning a menu is part of DineAI Plus.");
    }
  }
  const prefs = await store.getPreferences(user.id);
  const dietary = [...new Set([...(input.dietary ?? []), ...(prefs?.dietaryRequirements ?? [])])].slice(0, 8);
  let lines = scanned
    ? menuLinesFromOcr(input.text ?? "")
    : (input.text ?? "")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line.length > 1 && line.length < 160);
  if (!lines.length && !scanned && input.restaurantId) {
    const restaurant = await store.getRestaurant(input.restaurantId);
    lines = restaurant?.menuHighlights ?? [];
  }
  if (!lines.length) {
    throw new HttpError(
      400,
      "invalid",
      scanned ? "No dishes were readable in that photo. Try a closer shot, or paste the lines." : "Paste a few menu lines, or open a house that lists dishes.",
    );
  }
  const taste = prefs?.learned.cuisines ?? {};
  const picks: { dish: string; why: string }[] = [];
  const skipped: { dish: string; reason: string }[] = [];
  for (const dish of lines.slice(0, 40)) {
    const conflict = dietary.find((need) => ALLERGENS[need]?.test(dish));
    if (conflict) {
      skipped.push({ dish, reason: `Conflicts with ${conflict}.` });
      continue;
    }
    const liked = Object.entries(taste).sort((a, b) => b[1] - a[1])[0];
    const why = liked && liked[1] > 0.4 ? `Fits the ${cuisineLabel(liked[0])} lean in your taste profile.` : "No dietary conflict in the words on this line.";
    picks.push({ dish, why });
  }
  await store.track({
    id: newId(),
    userId: user.id,
    name: "menu_advised",
    properties: { schema: 1, platform: "api", picks: picks.length, skipped: skipped.length, source: scanned ? "scan" : "text" },
    createdAt: new Date().toISOString(),
  });
  return { picks: picks.slice(0, 6), skipped: skipped.slice(0, 8), dietary, lines: lines.slice(0, 40) };
}

export async function foodPassport(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const [bookings, loyalty, reviews] = await Promise.all([
    store.listBookings({ userId: user.id }),
    store.listLoyalty(user.id),
    store.listReviews(),
  ]);
  const visits = bookings.filter((row) => row.status === "confirmed" || row.status === "completed");
  const restaurants = await store.listRestaurants({ ids: visits.map((row) => row.restaurantId) });
  const byId = new Map(restaurants.map((row) => [row.id, row]));
  const cuisines = new Map<string, number>();
  const neighborhoods = new Map<string, number>();
  for (const visit of visits) {
    const house = byId.get(visit.restaurantId);
    if (!house) continue;
    for (const cuisine of house.cuisines) cuisines.set(cuisine, (cuisines.get(cuisine) ?? 0) + 1);
    if (house.neighborhood) neighborhoods.set(house.neighborhood, (neighborhoods.get(house.neighborhood) ?? 0) + 1);
  }
  const points = loyalty.reduce((sum, row) => sum + row.points, 0);
  const weeks = new Set(visits.map((row) => weekKey(row.date)));
  const streakWeeks = countStreak(weeks);
  const cuisineRows = [...cuisines.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: cuisineLabel(id), count }));
  const neighborhoodRows = [...neighborhoods.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  const lines = [
    visits.length ? `${visits.length} table${visits.length === 1 ? "" : "s"} held` : "No tables held yet",
    cuisineRows[0] ? `Most cooked: ${cuisineRows[0].label}` : "Cuisines will show up after a visit",
    neighborhoodRows[0] ? `Most explored: ${neighborhoodRows[0].name}` : "Neighbourhoods will show up after a visit",
    `${points} loyalty points`,
    streakWeeks ? `${streakWeeks}-week streak` : "Start a week streak with a visit",
  ];
  return {
    visits: visits.length,
    reviews: reviews.filter((row) => row.userId === user.id).length,
    points,
    streakWeeks,
    cuisines: cuisineRows,
    neighborhoods: neighborhoodRows,
    wrapped: { title: "Your taste, so far", lines },
  };
}

function weekKey(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  const start = new Date(date);
  start.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return start.toISOString().slice(0, 10);
}

function countStreak(weeks: Set<string>): number {
  let cursor = weekKey(new Date().toISOString().slice(0, 10));
  if (!weeks.has(cursor)) {
    const previous = new Date(`${cursor}T12:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 7);
    cursor = previous.toISOString().slice(0, 10);
  }
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    const previous = new Date(`${cursor}T12:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 7);
    cursor = previous.toISOString().slice(0, 10);
  }
  return streak;
}

export async function createGroup(
  store: Store,
  actor: Actor | null,
  input: { title: string; city: string; date?: string | null; time?: string | null; partySize: number; occasion?: string },
) {
  const user = requireUser(actor);
  const account = await store.getUser(user.id);
  const prefs = await store.getPreferences(user.id);
  const now = new Date().toISOString();
  const group: DiningGroup = {
    id: newId(),
    hostUserId: user.id,
    title: input.title.trim().slice(0, 80) || "Group dinner",
    city: input.city.trim() || "Munich",
    date: input.date ?? null,
    time: input.time ?? null,
    partySize: Math.max(1, Math.min(20, input.partySize || 2)),
    occasion: (input.occasion ?? "").slice(0, 200),
    shareToken: randomBytes(9).toString("hex"),
    status: "open",
    createdAt: now,
    updatedAt: now,
  };
  await store.saveDiningGroup(group);
  await store.saveDiningMember({
    id: newId(),
    groupId: group.id,
    userId: user.id,
    displayName: account?.fullName || "Host",
    dietary: prefs?.dietaryRequirements ?? [],
    budgetMax: null,
    neighborhood: null,
    cuisines: prefs?.preferredCuisines ?? [],
    atmospheres: prefs?.preferredAtmospheres ?? [],
    voteRestaurantId: null,
    createdAt: now,
  });
  await store.track({
    id: newId(),
    userId: user.id,
    name: "group_created",
    properties: { schema: 1, platform: "api", groupId: group.id },
    createdAt: now,
  });
  return presentGroup(store, group);
}

export async function listGroups(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const groups = await store.listDiningGroups(user.id);
  return { groups: groups.map((group) => ({ ...group, shareUrl: shareUrl(group.shareToken) })) };
}

export async function groupBoard(store: Store, actor: Actor | null, id: string) {
  const user = requireUser(actor);
  const group = await store.getDiningGroup(id);
  if (!group || group.hostUserId !== user.id) throw new HttpError(404, "not_found", "Group not found.");
  const board = await presentGroup(store, group);
  const mine = (await store.listDiningMembers(group.id)).find((row) => row.userId === user.id);
  return { ...board, myMemberId: mine?.id ?? null };
}

export async function sharedBoard(store: Store, token: string) {
  const group = await store.getDiningGroupByToken(token);
  if (!group) throw new HttpError(404, "not_found", "That invite has expired.");
  const board = await presentGroup(store, group);
  const { shareToken, ...publicGroup } = board.group;
  void shareToken;
  return { ...board, group: publicGroup };
}

export async function joinGroup(
  store: Store,
  token: string,
  input: {
    displayName: string;
    userId?: string | null;
    dietary?: string[];
    budgetMax?: number | null;
    neighborhood?: string | null;
    cuisines?: string[];
    atmospheres?: string[];
  },
) {
  const group = await store.getDiningGroupByToken(token);
  if (!group || group.status !== "open") throw new HttpError(404, "not_found", "That invite is closed.");
  const name = input.displayName.trim().slice(0, 80);
  if (name.length < 2) throw new HttpError(400, "invalid", "Add the name friends will see.");
  const members = await store.listDiningMembers(group.id);
  if (members.length >= 12) throw new HttpError(409, "full", "This dinner already has 12 people.");
  const member: DiningGroupMember = {
    id: newId(),
    groupId: group.id,
    userId: input.userId ?? null,
    displayName: name,
    dietary: (input.dietary ?? []).slice(0, 8),
    budgetMax: input.budgetMax ?? null,
    neighborhood: input.neighborhood ?? null,
    cuisines: (input.cuisines ?? []).slice(0, 8),
    atmospheres: (input.atmospheres ?? []).slice(0, 8),
    voteRestaurantId: null,
    createdAt: new Date().toISOString(),
  };
  await store.saveDiningMember(member);
  await store.track({
    id: newId(),
    userId: input.userId ?? null,
    name: "group_joined",
    properties: { schema: 1, platform: "api", groupId: group.id },
    createdAt: member.createdAt,
  });
  return { memberId: member.id, board: await presentGroup(store, group) };
}

export async function voteInGroup(store: Store, token: string, memberId: string, restaurantId: string) {
  const group = await store.getDiningGroupByToken(token);
  if (!group || group.status !== "open") throw new HttpError(404, "not_found", "That invite is closed.");
  const members = await store.listDiningMembers(group.id);
  const member = members.find((row) => row.id === memberId);
  if (!member) throw new HttpError(404, "not_found", "Join the dinner before voting.");
  const restaurant = await store.getRestaurant(restaurantId);
  if (!restaurant?.published) throw new HttpError(404, "not_found", "That house is not open for a vote.");
  await store.saveDiningMember({ ...member, voteRestaurantId: restaurantId });
  await store.track({
    id: newId(),
    userId: member.userId,
    name: "group_vote",
    properties: { schema: 1, platform: "api", groupId: group.id, restaurantId },
    createdAt: new Date().toISOString(),
  });
  return presentGroup(store, group);
}

async function presentGroup(store: Store, group: DiningGroup) {
  const members = await store.listDiningMembers(group.id);
  const ranked = await rankGroup(store, group, members);
  const votes = new Map<string, number>();
  for (const member of members) {
    if (!member.voteRestaurantId) continue;
    votes.set(member.voteRestaurantId, (votes.get(member.voteRestaurantId) ?? 0) + 1);
  }
  const places = ranked.places
    .map((place) => ({ ...place, votes: votes.get(place.restaurantId) ?? 0 }))
    .sort((a, b) => b.votes - a.votes || b.matchScore - a.matchScore);
  return {
    group: { ...group, shareUrl: shareUrl(group.shareToken) },
    members: members.map((member) => ({
      id: member.id,
      displayName: member.displayName,
      dietary: member.dietary,
      budgetMax: member.budgetMax,
      neighborhood: member.neighborhood,
      cuisines: member.cuisines,
      atmospheres: member.atmospheres,
      voteRestaurantId: member.voteRestaurantId,
    })),
    places,
    relaxedDietary: ranked.relaxedDietary,
  };
}

async function rankGroup(store: Store, group: DiningGroup, members: DiningGroupMember[]) {
  const restaurants = await store.listRestaurants({ city: group.city, published: true });
  const origin = restaurants[0]
    ? { latitude: restaurants[0].latitude, longitude: restaurants[0].longitude }
    : MUNICH_CENTER;
  const dietary = [...new Set(members.flatMap((member) => member.dietary))];
  const budgets = members.map((member) => member.budgetMax).filter((value): value is number => value != null);
  const neighborhoods = members.map((member) => member.neighborhood).filter((value): value is string => Boolean(value));
  const base = parseIntentHeuristic(group.occasion || group.title || "dinner together");
  const intent: Intent = {
    ...base,
    date: group.date,
    time: group.time,
    partySize: group.partySize,
    dietary,
    budgetMax: budgets.length ? Math.min(...budgets) : base.budgetMax,
    neighborhood: mode(neighborhoods) ?? base.neighborhood,
    cuisines: [...new Set([...base.cuisines, ...members.flatMap((member) => member.cuisines)])],
    atmospheres: [...new Set([...base.atmospheres, ...members.flatMap((member) => member.atmospheres)])],
  };
  const run = (needs: string[]) =>
    runRecommendationPipeline({
      intent: { ...intent, dietary: needs },
      restaurants,
      preferences: null,
      events: [],
      origin,
      holds: [],
      weights: undefined,
      hiddenRestaurantIds: [],
    });
  let result = run(dietary);
  let relaxedDietary = false;
  if (!result.recommendations.length && dietary.length > 1) {
    result = run([]);
    relaxedDietary = true;
  }
  return {
    relaxedDietary,
    places: result.recommendations.slice(0, 8).map((row) => ({
      restaurantId: row.restaurantId,
      name: row.restaurant.name,
      neighborhood: row.restaurant.neighborhood,
      cuisines: row.restaurant.cuisines,
      matchScore: row.matchScore,
      summary: row.summary,
      reasons: row.reasons,
      tradeoffs: row.tradeoffs,
      distanceKm: row.distanceKm,
    })),
  };
}

function mode(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function shareUrl(token: string): string {
  return `${appUrl()}/g/${token}`;
}

export async function offerWallet(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const [bookings, loyalty] = await Promise.all([store.listBookings({ userId: user.id }), store.listLoyalty(user.id)]);
  const points = loyalty.reduce((sum, row) => sum + row.points, 0);
  const passes = bookings
    .filter((row) => row.status === "confirmed" || row.status === "handoff" || row.status === "completed")
    .sort((a, b) => b.reservationAt.localeCompare(a.reservationAt))
    .map((row) => ({
      id: row.id,
      restaurantId: row.restaurantId,
      restaurantName: row.restaurantName,
      date: row.date,
      time: row.time,
      partySize: row.partySize,
      status: row.status,
      referenceCode: row.referenceCode,
      payload: `dineai:${row.referenceCode}`,
    }));
  return { points, passes };
}

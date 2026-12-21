import { cookies } from "next/headers";
import { ZodError } from "zod";
import { LAUNCH_CITY, SCORE_WEIGHTS } from "@dineai/config";
import { ProfilePatchSchema } from "@dineai/types";
import { zonedParts } from "@dineai/utils";
import { getActor } from "@/server/actor";
import { dataMode } from "@/server/env";
import { cronAuthorized } from "@/server/env";
import { isHttpError, HttpError } from "@/server/errors";
import { log } from "@/server/log";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { signSession } from "@/server/session";
import { getStore } from "@/server/store";
import { newId } from "@/server/store/demo";
import {
  changePassword,
  consumeMagic,
  login,
  patchProfile,
  requestMagic,
  requestReset,
  requireRole,
  requireUser,
  resetPassword,
  saveOnboarding,
  signup,
  toPublicUser,
  verifyEmailToken,
} from "@/server/services/accounts";
import { calendarIcs, cancelBooking, createBooking, sendDueReminders, updateBooking } from "@/server/services/booking";
import { deliverReservation, disconnectChannel, finishChannelConnect, isChannelProvider, listConnections, startChannelConnect } from "@/server/services/channels";
import { cancelWatch, nextTable, recordUnavailable, reservationInbox, sweepReservationLoop, watchSlot } from "@/server/services/reservation-loop";
import {
  availability,
  createRecommendations,
  history,
  leaveFeedback,
  leaveReview,
  listSaved,
  nearbyVisit,
  nextTableWidget,
  pendingVisits,
  planTravel,
  rankingWeights,
  recordEvent,
  rememberVisit,
  tasteProfile,
  updateRankingWeights,
} from "@/server/services/concierge";
import { decodeMenuImage, readMenuPhotoText } from "@/server/services/menu-ocr";
import { adviseMenu, createGroup, foodPassport, groupBoard, joinGroup, listGroups, offerWallet, sharedBoard, voteInGroup } from "@/server/services/platform";
import {
  activateDemoPlus,
  adminOverview,
  deleteAccount,
  exportAccount,
  handleStripeWebhook,
  ingest,
  refreshAvailabilityCache,
  openBillingPortal,
  deleteRestaurantAdmin,
  deleteReviewAdmin,
  saveRestaurantAdmin,
  saveRestaurantContactAdmin,
  saveReviewAdmin,
  searchRestaurantsAdmin,
  setUserRole,
  startCheckout,
} from "@/server/services/ops";
import {
  supabaseForgot,
  supabaseGoogleUrl,
  supabaseLogin,
  supabaseMagic,
  supabaseSetPassword,
  supabaseSignOut,
  supabaseSignup,
} from "@/server/supabase-auth";
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  draftReservationMessage,
  DraftMessageInputSchema,
  guestIdentity,
} from "@/server/services/reservation-messages";
import {
  accessibleRestaurants,
  restaurantAccess,
  adjustLoyalty,
  createGift,
  deactivateStaff,
  inviteStaff,
  loyaltySummary,
  membershipSummary,
  openDispute,
  publicDeals,
  redeemBooking,
  redeemGift,
  resolveDispute,
  reverseRedemption,
  saveCollection,
  savePartnerDeal,
  setDealStatus,
} from "@/server/services/commerce";
import type { StoredUser } from "@/server/domain";

export const dynamic = "force-dynamic";

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "invalid_json", "Send a JSON body.");
  }
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function fail(error: unknown): Response {
  if (isHttpError(error)) {
    return json({ error: { code: error.code, message: error.message, fields: error.fields } }, error.status);
  }
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join(".") || "form"] = issue.message;
    return json({ error: { code: "invalid", message: "Check the highlighted fields.", fields } }, 400);
  }
  log("error", "api.failed", { error: error instanceof Error ? error.message : String(error) });
  return json({ error: { code: "server", message: "Something went wrong. Try again in a moment." } }, 500);
}

function guard(request: Request, bucket: string, limit: number, windowMs: number) {
  if (!rateLimit(clientKey(request, bucket), limit, windowMs)) {
    throw new HttpError(429, "rate_limited", "Too many attempts. Wait a minute and try again.");
  }
}

async function issueSession(user: StoredUser): Promise<string> {
  const token = await signSession(user.id, user.role);
  const jar = await cookies();
  jar.set("dineai_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
  return token;
}

async function clearSession() {
  const jar = await cookies();
  jar.set("dineai_session", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
    secure: process.env.NODE_ENV === "production",
  });
}

async function route(request: Request, path: string): Promise<Response> {
  const method = request.method;
  const store = getStore();
  const url = new URL(request.url);
  const actor = await getActor(request);
  const mode = dataMode();

  if (method === "GET" && path === "/health") {
    return json({
      ok: true,
      mode,
      llm: Boolean(process.env.XAI_API_KEY),
      city: LAUNCH_CITY,
      demoHint:
        mode === "demo" && process.env.NODE_ENV !== "production"
          ? {
              email: process.env.DEMO_ADMIN_EMAIL || "admin@dineai.app",
              password: process.env.DEMO_ADMIN_PASSWORD || "DineAI-Admin-2026",
            }
          : null,
    });
  }

  if (method === "GET" && path === "/flags") {
    const flags = await store.listFlags();
    return json({ flags: flags.map(({ key, enabled }) => ({ key, enabled })) });
  }

  if (method === "POST" && path === "/auth/signup") {
    guard(request, "signup", 8, 10 * 60 * 1000);
    const body = await readJson(request);
    const result = mode === "supabase" ? await supabaseSignup(body) : await signup(store, body);
    return json(result, 201);
  }

  if (method === "POST" && path === "/auth/login") {
    guard(request, "login", 10, 10 * 60 * 1000);
    const body = (await readJson(request)) as { email?: string; password?: string };
    if (mode === "supabase") {
      const result = await supabaseLogin(body.email ?? "", body.password ?? "");
      return json({ token: result.token, user: result.user ? toPublicUser(result.user) : null });
    }
    const user = await login(store, body);
    const token = await issueSession(user);
    return json({ token, user: toPublicUser(user) });
  }

  if (method === "POST" && path === "/auth/logout") {
    await clearSession();
    if (mode === "supabase") await supabaseSignOut();
    return json({ ok: true });
  }

  if (method === "GET" && path === "/auth/me") {
    if (!actor) return json({ user: null });
    const user = await store.getUser(actor.id);
    const preferences = user ? await store.getPreferences(user.id) : null;
    return json({ user: user ? toPublicUser(user) : null, preferences });
  }

  if (method === "POST" && path === "/auth/verify") {
    const body = (await readJson(request)) as { token?: string };
    const user = await verifyEmailToken(store, body.token ?? "");
    const token = await issueSession(user);
    return json({ token, user: toPublicUser(user) });
  }

  if (method === "POST" && path === "/auth/forgot") {
    guard(request, "forgot", 5, 15 * 60 * 1000);
    const body = (await readJson(request)) as { email?: string };
    const result = mode === "supabase" ? await supabaseForgot(body.email ?? "") : await requestReset(store, body.email ?? "");
    return json({ ok: true, devLink: result.devLink });
  }

  if (method === "POST" && path === "/auth/reset") {
    const body = (await readJson(request)) as { token?: string; password?: string };
    if (mode === "supabase") await supabaseSetPassword(body.password ?? "");
    else await resetPassword(store, body.token ?? "", body.password ?? "");
    return json({ ok: true });
  }

  if (method === "POST" && path === "/auth/magic") {
    guard(request, "magic", 5, 15 * 60 * 1000);
    const body = (await readJson(request)) as { email?: string };
    const result = mode === "supabase" ? await supabaseMagic(body.email ?? "") : await requestMagic(store, body.email ?? "");
    return json({ ok: true, devLink: result.devLink });
  }

  if (method === "GET" && path === "/auth/channel/callback") {
    const code = url.searchParams.get("code") ?? "";
    const state = url.searchParams.get("state") ?? "";
    try {
      await finishChannelConnect(store, code, state);
      return Response.redirect(new URL("/app/settings?connected=1", url.origin));
    } catch {
      return Response.redirect(new URL("/app/settings?connected=error", url.origin));
    }
  }

  if (method === "GET" && path === "/auth/magic/consume") {
    const user = await consumeMagic(store, url.searchParams.get("token") ?? "");
    await issueSession(user);
    return Response.redirect(new URL(user.role === "admin" ? "/admin" : "/app", url.origin));
  }

  if (method === "POST" && path === "/auth/google") {
    if (mode !== "supabase") {
      throw new HttpError(503, "oauth", "Google sign-in is available once Supabase Auth is connected.");
    }
    return json(await supabaseGoogleUrl());
  }

  if (method === "POST" && path === "/auth/password") {
    const user = requireUser(actor);
    const body = (await readJson(request)) as { current?: string; next?: string };
    if (mode === "supabase") {
      const account = await store.getUser(user.id);
      if (!account) throw new HttpError(401, "unauthorized", "Sign in again.");
      await supabaseLogin(account.email, body.current ?? "");
      await supabaseSetPassword(body.next ?? "");
    } else {
      await changePassword(store, user, body.current ?? "", body.next ?? "");
    }
    return json({ ok: true });
  }

  if (method === "POST" && path === "/ai/parse-intent") {
    const body = (await readJson(request)) as { query?: string };
    const { parseIntentHeuristic, refineIntent } = await import("@dineai/ai");
    const draft = parseIntentHeuristic(body.query ?? "");
    const refined = await refineIntent(draft);
    return json({ intent: refined.intent, source: refined.source });
  }

  if (method === "POST" && path === "/recommendations") {
    guard(request, actor ? `rec:${actor.id}` : "rec-anon", actor ? 40 : 12, 60 * 60 * 1000);
    return json(await createRecommendations(store, actor, await readJson(request)));
  }

  if (method === "POST" && path === "/availability") {
    const body = (await readJson(request)) as { restaurantIds?: string[]; date?: string; partySize?: number };
    const date = body.date || zonedParts(new Date()).isoDate;
    return json({
      results: await availability(store, {
        restaurantIds: body.restaurantIds ?? [],
        date,
        partySize: body.partySize ?? 2,
      }),
    });
  }

  if (method === "POST" && path === "/events") {
    return json(await recordEvent(store, actor, await readJson(request)));
  }

  if (method === "POST" && path === "/feedback") {
    return json(await leaveFeedback(store, actor, await readJson(request)));
  }

  if (method === "POST" && path === "/reviews") {
    return json(await leaveReview(store, actor, await readJson(request)), 201);
  }

  if (method === "GET" && path === "/saved") return json({ restaurants: await listSaved(store, actor) });
  if (method === "GET" && path === "/history") return json({ searches: await history(store, actor) });
  if (method === "GET" && path === "/taste") return json(await tasteProfile(store, actor));

  if (method === "PUT" && path === "/preferences") {
    const user = requireUser(actor);
    await saveOnboarding(store, user, await readJson(request));
    return json({ ok: true });
  }

  if (method === "PATCH" && path === "/profile") {
    const user = requireUser(actor);
    const updated = await patchProfile(store, user, ProfilePatchSchema.parse(await readJson(request)));
    return json({ user: toPublicUser(updated) });
  }

  if (method === "GET" && path === "/restaurants") {
    const cuisine = url.searchParams.get("cuisine");
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const city = url.searchParams.get("city")?.trim() ?? "";
    const catalogCity = !city || /^(munich|münchen|munchen)$/i.test(city) ? LAUNCH_CITY : city;
    let restaurants = await store.listRestaurants({ city: catalogCity, published: true });
    if (cuisine) restaurants = restaurants.filter((restaurant) => restaurant.cuisines.includes(cuisine));
    if (q) {
      restaurants = restaurants.filter((restaurant) =>
        `${restaurant.name} ${restaurant.neighborhood} ${restaurant.cuisines.join(" ")} ${restaurant.description}`
          .toLowerCase()
          .includes(q),
      );
    }
    return json({ restaurants });
  }

  const restaurantMatch = path.match(/^\/restaurants\/([^/]+)$/);
  if (method === "GET" && restaurantMatch) {
    const restaurant = await store.getRestaurant(restaurantMatch[1]!);
    if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
    const reviews = await store.listReviews(restaurant.id);
    const date = url.searchParams.get("date") || zonedParts(new Date()).isoDate;
    const partySize = Number(url.searchParams.get("partySize") || 2);
    const slots = (await availability(store, { restaurantIds: [restaurant.id], date, partySize }))[0]?.slots ?? [];
    return json({ restaurant, reviews, slots, date });
  }

  if (method === "POST" && path === "/bookings") {
    guard(request, `book:${actor?.id ?? "anon"}`, 20, 60 * 60 * 1000);
    const body = (await readJson(request)) as Record<string, unknown>;
    try {
      const booking = await createBooking(store, actor, body);
      return json({ booking }, 201);
    } catch (error) {
      if (isHttpError(error) && (error.code === "unavailable" || error.code === "booking_provider")) {
        const fallback = await recordUnavailable(store, actor, {
          restaurantId: String(body.restaurantId || ""),
          date: String(body.date || ""),
          time: String(body.time || ""),
          partySize: Number(body.partySize) || 2,
          occasion: String(body.notes || ""),
          searchId: typeof body.searchId === "string" ? body.searchId : null,
        }).catch(() => null);
        return json({ error: { code: error.code, message: error.message }, fallback }, error.status);
      }
      throw error;
    }
  }

  if (method === "GET" && path === "/bookings") {
    const user = requireUser(actor);
    const filter = user.role === "admin" ? {} : { userId: user.id };
    const bookings = await store.listBookings(filter);
    return json({ bookings: bookings.sort((a, b) => b.reservationAt.localeCompare(a.reservationAt)) });
  }

  const bookingMatch = path.match(/^\/bookings\/([^/]+)$/);
  if (bookingMatch && method === "GET") {
    const user = requireUser(actor);
    const booking = await store.getBooking(bookingMatch[1]!);
    if (!booking || (booking.userId !== user.id && user.role === "user")) {
      throw new HttpError(404, "not_found", "Booking not found.");
    }
    return json({ booking });
  }
  if (bookingMatch && method === "PATCH") {
    const payload = (await readJson(request)) as any;
    if (payload.status === "cancelled") {
      const booking = await cancelBooking(store, actor, bookingMatch[1]!);
      return json({ booking });
    } else if (payload.time) {
      const booking = await updateBooking(store, actor, bookingMatch[1]!, payload.time);
      return json({ booking });
    }
  }
  const icsMatch = path.match(/^\/bookings\/([^/]+)\/calendar$/);
  if (icsMatch && method === "GET") {
    const user = requireUser(actor);
    const booking = await store.getBooking(icsMatch[1]!);
    if (!booking || booking.userId !== user.id) throw new HttpError(404, "not_found", "Booking not found.");
    return new Response(calendarIcs(booking), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${booking.referenceCode}.ics"`,
      },
    });
  }

  if (method === "GET" && path === "/notifications") {
    const user = requireUser(actor);
    return json({ notifications: await store.listNotifications(user.id) });
  }
  if (method === "POST" && path === "/notifications/read") {
    const user = requireUser(actor);
    await store.markNotificationsRead(user.id);
    return json({ ok: true });
  }
  if (method === "POST" && path === "/push/register") {
    const user = requireUser(actor);
    const body = (await readJson(request)) as { token?: string; platform?: string };
    if (!body.token) throw new HttpError(400, "invalid", "A push token is required.");
    await store.savePushToken({
      id: newId(),
      userId: user.id,
      token: body.token,
      platform: body.platform ?? "unknown",
      createdAt: new Date().toISOString(),
    });
    return json({ ok: true });
  }

  if (method === "GET" && path === "/account/export") {
    const user = requireUser(actor);
    const data = await exportAccount(store, user);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": "attachment; filename=dineai-export.json",
      },
    });
  }
  if (method === "POST" && path === "/account/delete") {
    const user = requireUser(actor);
    const body = (await readJson(request)) as { confirm?: string };
    if (body.confirm !== "DELETE") throw new HttpError(400, "confirm", "Type DELETE to confirm.");
    await deleteAccount(store, user);
    if (mode === "demo") await clearSession();
    return json({ ok: true });
  }

  if (method === "GET" && path === "/referrals") {
    const user = requireUser(actor);
    const account = await store.getUser(user.id);
    const referrals = await store.listReferrals(user.id);
    return json({
      code: account?.referralCode,
      creditMonths: account?.plusCreditMonths ?? 0,
      link: `${process.env.APP_URL || url.origin}/signup?ref=${account?.referralCode ?? ""}`,
      referrals,
    });
  }

  if (method === "POST" && path === "/billing/checkout") {
    const user = requireUser(actor);
    return json(await startCheckout(store, user));
  }
  if (method === "POST" && path === "/billing/portal") {
    const user = requireUser(actor);
    return json(await openBillingPortal(user, store));
  }
  if (method === "POST" && path === "/billing/demo") {
    const user = requireUser(actor);
    const account = await activateDemoPlus(store, user);
    return json({ user: account ? toPublicUser(account) : null });
  }
  if (method === "POST" && path === "/billing/webhook") {
    const raw = await request.text();
    return json(await handleStripeWebhook(store, raw, request.headers.get("stripe-signature")));
  }

  if (method === "POST" && path === "/travel") {
    return json(await planTravel(store, actor, await readJson(request)));
  }

  if (method === "POST" && path === "/waitlist") {
    const body = (await readJson(request)) as { email?: string; city?: string };
    if (!body.email || !body.email.includes("@")) throw new HttpError(400, "invalid", "Enter a real email.");
    await store.addWaitlist({
      id: newId(),
      email: body.email.toLowerCase(),
      city: body.city ?? "",
      createdAt: new Date().toISOString(),
    });
    return json({ ok: true });
  }

  if (method === "POST" && path === "/consent") {
    const body = (await readJson(request)) as { kind?: "cookies" | "marketing"; granted?: boolean };
    await store.addConsent({
      id: newId(),
      userId: actor?.id ?? null,
      kind: body.kind === "marketing" ? "marketing" : "cookies",
      granted: Boolean(body.granted),
      createdAt: new Date().toISOString(),
    });
    return json({ ok: true });
  }

  if (path.startsWith("/cron/")) {
    if (!cronAuthorized(request)) throw new HttpError(401, "unauthorized", "Cron secret required.");
    if (method === "POST" && path === "/cron/reminders") {
      const sent = await sendDueReminders(store);
      const loop = await sweepReservationLoop(store);
      return json({ sent, ...loop });
    }
    if (method === "POST" && path === "/cron/sync-availability") {
      const result = await ingest(store, process.env.RESTAURANT_FEED_URL ? "feed" : "seed");
      const cache = await refreshAvailabilityCache(store);
      return json({ ...result, ...cache });
    }
  }

  if (path.startsWith("/admin")) {
    requireRole(actor, ["admin"]);
    if (method === "GET" && path === "/admin/overview") return json(await adminOverview(store));
    if (method === "GET" && path === "/admin/users") {
      const users = await store.listUsers();
      return json({ users: users.map(toPublicUser) });
    }
    const roleMatch = path.match(/^\/admin\/users\/([^/]+)$/);
    if (roleMatch && method === "PATCH") {
      const body = (await readJson(request)) as { role?: "user" | "partner" | "admin" };
      if (!body.role) throw new HttpError(400, "invalid", "Choose a role.");
      return json({ user: await setUserRole(store, actor!, roleMatch[1]!, body.role) });
    }
    if (method === "GET" && path === "/admin/flags") return json({ flags: await store.listFlags(), weights: await rankingWeights(store) });
    if (method === "PUT" && path === "/admin/flags") {
      const body = (await readJson(request)) as { key?: string; enabled?: boolean };
      if (!body.key) throw new HttpError(400, "invalid", "Flag key required.");
      await store.setFlag(body.key, Boolean(body.enabled));
      return json({ ok: true });
    }
    if (method === "PUT" && path === "/admin/weights") {
      const body = (await readJson(request)) as Partial<typeof SCORE_WEIGHTS>;
      await updateRankingWeights(store, { ...SCORE_WEIGHTS, ...body });
      return json({ weights: await rankingWeights(store) });
    }
    if (method === "GET" && path === "/admin/feedback") return json({ feedback: await store.listFeedback() });
    if (method === "GET" && path === "/admin/jobs") return json({ jobs: await store.listJobs() });
    if (method === "POST" && path === "/admin/ingestion") {
      const body = (await readJson(request)) as { source?: "seed" | "feed" };
      return json(await ingest(store, body.source === "feed" ? "feed" : "seed"));
    }
    if (method === "GET" && path === "/admin/restaurants") {
      const published = url.searchParams.get("published");
      const result = await searchRestaurantsAdmin(store, {
        q: url.searchParams.get("q") ?? undefined,
        city: url.searchParams.get("city") ?? undefined,
        category: url.searchParams.get("category") ?? undefined,
        published: published === "true" ? true : published === "false" ? false : undefined,
        limit: Number(url.searchParams.get("limit") ?? 10),
        offset: Number(url.searchParams.get("offset") ?? 0),
      });
      return json(result);
    }
    if (method === "POST" && path === "/admin/restaurants") {
      const body = (await readJson(request)) as { contact?: unknown };
      const restaurant = await saveRestaurantAdmin(store, actor!, body);
      const contact = body.contact ? await saveRestaurantContactAdmin(store, actor!, restaurant.id, body.contact) : null;
      return json({ restaurant, contact }, 201);
    }
    if (method === "GET" && path === "/admin/reviews") {
      const reviews = (await store.listReviews()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 80);
      const restaurants = await store.listRestaurants({ ids: [...new Set(reviews.map((review) => review.restaurantId))] });
      const names = Object.fromEntries(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));
      return json({ reviews, names });
    }
    if (method === "GET" && path === "/admin/contacts") {
      const contacts = (await store.listRestaurantContacts())
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
        .slice(0, 100);
      const restaurants = await store.listRestaurants({ ids: contacts.map((contact) => contact.restaurantId) });
      const names = Object.fromEntries(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));
      return json({ contacts, names });
    }
    if (method === "GET" && path === "/admin/redemptions") {
      const redemptions = (await store.listRedemptions()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 50);
      return json({ redemptions });
    }
    const adminReviews = path.match(/^\/admin\/restaurants\/([^/]+)\/reviews$/);
    if (adminReviews && method === "POST") {
      return json({ review: await saveReviewAdmin(store, actor!, adminReviews[1]!, await readJson(request)) }, 201);
    }
    const adminReview = path.match(/^\/admin\/reviews\/([^/]+)$/);
    if (adminReview && method === "PATCH") {
      const body = (await readJson(request)) as { restaurantId?: string; rating?: number; body?: string };
      if (!body.restaurantId) throw new HttpError(400, "invalid", "Restaurant is required.");
      return json({ review: await saveReviewAdmin(store, actor!, body.restaurantId, body, adminReview[1]) });
    }
    if (adminReview && method === "DELETE") {
      return json({ review: await deleteReviewAdmin(store, actor!, adminReview[1]!) });
    }
    const adminRestaurant = path.match(/^\/admin\/restaurants\/([^/]+)$/);
    if (adminRestaurant && method === "GET") {
      const restaurant = await store.getRestaurant(adminRestaurant[1]!);
      if (!restaurant) throw new HttpError(404, "not_found", "Restaurant not found.");
      const [reviews, contact] = await Promise.all([
        store.listReviews(restaurant.id),
        store.getRestaurantContact(restaurant.id),
      ]);
      return json({ restaurant, reviews, contact });
    }
    if (adminRestaurant && method === "PUT") {
      const body = (await readJson(request)) as { contact?: unknown };
      const restaurant = await saveRestaurantAdmin(store, actor!, body, adminRestaurant[1]);
      const contact = body.contact ? await saveRestaurantContactAdmin(store, actor!, restaurant.id, body.contact) : null;
      return json({ restaurant, contact });
    }
    if (adminRestaurant && method === "DELETE") {
      return json(await deleteRestaurantAdmin(store, actor!, adminRestaurant[1]!));
    }
    if (method === "GET" && path === "/admin/audit") return json({ audit: await store.listAudit() });
    if (method === "GET" && path === "/admin/bookings") return json({ bookings: await store.listBookings() });
  }

  if (path.startsWith("/partner")) {
    const user = requireUser(actor);
    const desk = user.role === "admin" || user.role === "partner" || (await store.listStaff({ userId: user.id })).some((row) => row.active);
    if (!desk) throw new HttpError(403, "forbidden", "Restaurant desk is for partners and staff.");
    if (method === "GET" && path === "/partner/restaurants") {
      return json({ restaurants: await accessibleRestaurants(store, user, "staff") });
    }
    if (method === "GET" && path === "/partner/bookings") {
      const restaurants = await accessibleRestaurants(store, user, "staff");
      const ids = new Set(restaurants.map((item) => item.id));
      const bookings = (await store.listBookings()).filter((booking) => ids.has(booking.restaurantId));
      return json({ bookings });
    }
    if (method === "GET" && path === "/partner/deals") {
      const restaurants = await accessibleRestaurants(store, user, "manager");
      const ids = new Set(restaurants.map((item) => item.id));
      const deals = (await store.listDeals()).filter((deal) => ids.has(deal.restaurantId) || user.role === "admin");
      return json({ restaurants, deals });
    }
    if (method === "POST" && path === "/partner/deals") {
      return json({ deal: await savePartnerDeal(store, user, await readJson(request)) }, 201);
    }
    const partnerDeal = path.match(/^\/partner\/deals\/([^/]+)$/);
    if (partnerDeal && method === "PUT") {
      return json({ deal: await savePartnerDeal(store, user, await readJson(request), partnerDeal[1]) });
    }
    const partnerDealStatus = path.match(/^\/partner\/deals\/([^/]+)\/status$/);
    if (partnerDealStatus && method === "POST") {
      const body = (await readJson(request)) as { status?: "draft" | "scheduled" | "active" | "paused" | "expired" | "suspended"; reason?: string };
      return json({ deal: await setDealStatus(store, user, partnerDealStatus[1]!, body.status ?? "paused", body.reason ?? "") });
    }
    if (method === "GET" && path === "/partner/staff") {
      const restaurants = await accessibleRestaurants(store, user, "manager");
      const ids = new Set(restaurants.map((item) => item.id));
      const staff = (await store.listStaff()).filter((row) => ids.has(row.restaurantId) || user.role === "admin");
      return json({ restaurants, staff });
    }
    if (method === "POST" && path === "/partner/staff") {
      const body = (await readJson(request)) as { restaurantId?: string; email?: string; role?: "manager" | "staff" };
      return json({
        staff: await inviteStaff(store, user, {
          restaurantId: body.restaurantId ?? "",
          email: body.email ?? "",
          role: body.role === "manager" ? "manager" : "staff",
        }),
      }, 201);
    }
    const staffMatch = path.match(/^\/partner\/staff\/([^/]+)\/deactivate$/);
    if (staffMatch && method === "POST") {
      return json({ staff: await deactivateStaff(store, user, staffMatch[1]!) });
    }
    if (method === "POST" && path === "/partner/redemptions") {
      const body = (await readJson(request)) as { referenceCode?: string; bookingId?: string; idempotencyKey?: string };
      const redemption = await redeemBooking(store, user, body);
      return json({ redemption }, 201);
    }
    const partnerRestaurant = path.match(/^\/partner\/restaurants\/([^/]+)$/);
    if (partnerRestaurant && method === "PUT") {
      return json({
        restaurant: await saveRestaurantAdmin(store, user, await readJson(request), partnerRestaurant[1]),
      });
    }
  }

  // ── Restaurant contacts (public read, admin/partner write) ─────────────────
  const restaurantContactPath = path.match(/^\/restaurants\/([^/]+)\/contact$/);
  if (restaurantContactPath) {
    const restaurantId = restaurantContactPath[1]!;
    if (method === "GET") {
      const contact = await store.getRestaurantContact(restaurantId);
      return json({ contact });
    }
    if (method === "PUT") {
      requireRole(actor, ["partner", "admin"]);
      const body = (await readJson(request)) as Record<string, unknown>;
      const now = new Date().toISOString();
      await store.saveRestaurantContact({
        restaurantId,
        phone: (body.phone as string | null) ?? null,
        whatsappNumber: (body.whatsappNumber as string | null) ?? null,
        email: (body.email as string | null) ?? null,
        website: (body.website as string | null) ?? null,
        contactSource: (body.contactSource as string) || "manual",
        bookingAvailable: Boolean(body.bookingAvailable),
        whatsappAvailable: Boolean(body.whatsappAvailable),
        emailAvailable: Boolean(body.emailAvailable),
        phoneAvailable: Boolean(body.phoneAvailable),
        verifiedAt: body.verified ? now : null,
        createdAt: now,
        updatedAt: now,
      });
      return json({ ok: true });
    }
  }

  // ── User contact preferences ────────────────────────────────────────────────
  if (path === "/contact-preferences") {
    const user = requireUser(actor);
    if (method === "GET") {
      const prefs = await store.getContactPreferences(user.id);
      return json({ prefs });
    }
    if (method === "PUT") {
      const body = (await readJson(request)) as Record<string, unknown>;
      // Safety check: never accept an admin/platform email as reservation_email
      const resEmail = String(body.reservationEmail || "").toLowerCase();
      if (resEmail && (resEmail.includes("@dineai.com") || resEmail.includes("@dineai.app"))) {
        throw new HttpError(400, "invalid_email", "reservation_email must be your own personal email address.");
      }
      await store.saveContactPreferences({
        userId: user.id,
        reservationName: String(body.reservationName || ""),
        reservationEmail: resEmail,
        reservationPhone: String(body.reservationPhone || ""),
        defaultPartySize: Math.max(1, Math.min(20, Number(body.defaultPartySize) || 2)),
        defaultSpecialRequests: String(body.defaultSpecialRequests || ""),
        updatedAt: new Date().toISOString(),
      });
      return json({ ok: true });
    }
  }

  // ── Reservation requests ────────────────────────────────────────────────────
  if (path === "/reservation-requests" && method === "GET") {
    const user = requireUser(actor);
    const requests = await store.listReservationRequests({ userId: user.id });
    return json({ requests });
  }

  if (path === "/reservation-requests" && method === "POST") {
    const user = requireUser(actor);
    // Rate-limit: max 10 reservation requests per day per user
    if (!rateLimit(clientKey(request, `reservation:${user.id}`), 10, 86400000)) {
      throw new HttpError(429, "rate_limit", "Too many reservation requests today.");
    }
    const body = (await readJson(request)) as Record<string, unknown>;
    const restaurantId = String(body.restaurantId || "");
    if (!restaurantId) throw new HttpError(400, "invalid", "restaurantId required.");
    const restaurant = await store.getRestaurant(restaurantId);
    if (!restaurant || !restaurant.published) throw new HttpError(404, "not_found", "Restaurant not found.");
    const rawChannel = String(body.channel || "email");
    if (rawChannel !== "whatsapp" && rawChannel !== "email" && rawChannel !== "phone") {
      throw new HttpError(400, "invalid", "Choose WhatsApp, email, or phone. Direct bookings use the booking API.");
    }
    const channel: "whatsapp" | "email" | "phone" = rawChannel;
    const deliver = body.deliver === true;
    if (deliver && !body.approved) {
      throw new HttpError(400, "confirm_required", "Confirm the send before DineAI contacts the restaurant.");
    }
    const provider = typeof body.provider === "string" && isChannelProvider(body.provider) ? body.provider : null;
    const now = new Date().toISOString();
    const req: {
      id: string;
      userId: string;
      restaurantId: string;
      restaurantName: string;
      channel: "whatsapp" | "email" | "phone";
      recipient: string;
      message: string;
      subject: string;
      requestedDate: string | null;
      requestedTime: string | null;
      partySize: number | null;
      specialRequests: string;
      searchId: string | null;
      status: "opened_in_channel" | "awaiting_user_approval" | "sent";
      externalReference: string | null;
      createdAt: string;
      updatedAt: string;
    } = {
      id: newId(),
      userId: user.id,
      restaurantId,
      restaurantName: restaurant.name,
      channel,
      recipient: String(body.recipient || ""),
      message: String(body.message || ""),
      subject: String(body.subject || ""),
      requestedDate: (body.requestedDate as string | null) ?? null,
      requestedTime: (body.requestedTime as string | null) ?? null,
      partySize: body.partySize ? Number(body.partySize) : null,
      specialRequests: String(body.specialRequests || ""),
      searchId: typeof body.searchId === "string" ? body.searchId : null,
      status: deliver ? "awaiting_user_approval" : body.approved ? "opened_in_channel" : "awaiting_user_approval",
      externalReference: null,
      createdAt: now,
      updatedAt: now,
    };
    await store.addReservationRequest(req);
    if (deliver) {
      const sent = await deliverReservation(store, user.id, req, fetch, provider);
      await store.updateReservationRequest(req.id, { status: "sent", externalReference: sent.id });
      req.status = "sent";
      req.externalReference = sent.id;
    }
    return json({ request: req }, 201);
  }

  const reqPathMatch = path.match(/^\/reservation-requests\/([^/]+)$/);
  if (reqPathMatch) {
    const user = requireUser(actor);
    const reqId = reqPathMatch[1]!;
    if (method === "GET") {
      const req = await store.getReservationRequest(reqId);
      if (!req || req.userId !== user.id) throw new HttpError(404, "not_found", "Request not found.");
      return json({ request: req });
    }
    if (method === "PATCH") {
      const req = await store.getReservationRequest(reqId);
      if (!req) throw new HttpError(404, "not_found", "Request not found.");
      const body = (await readJson(request)) as Record<string, unknown>;
      const status = body.status ? String(body.status) : undefined;
      const guestStatuses = ["cancelled", "awaiting_user_approval"];
      const deskStatuses = ["confirmed", "declined", "expired", "failed", "awaiting_restaurant_response"];
      if (status && guestStatuses.includes(status)) {
        if (req.userId !== user.id && user.role !== "admin") throw new HttpError(404, "not_found", "Request not found.");
        await store.updateReservationRequest(reqId, { status: status as typeof req.status });
        return json({ ok: true });
      }
      if (status && deskStatuses.includes(status)) {
        const access = await restaurantAccess(store, user, req.restaurantId);
        if (!access) throw new HttpError(403, "forbidden", "Only the restaurant or support can mark a request confirmed or declined.");
        if (!String(body.reason || "").trim()) throw new HttpError(400, "reason_required", "Record why the status changed.");
        await store.updateReservationRequest(reqId, { status: status as typeof req.status });
        await store.audit({
          id: newId(),
          actorId: user.id,
          action: "reservation.status",
          target: reqId,
          metadata: { status, reason: String(body.reason) },
          createdAt: new Date().toISOString(),
        });
        const fallback =
          status === "declined" && req.requestedDate && req.requestedTime
            ? await nextTable(
                store,
                { id: req.userId, role: "user", emailVerified: true },
                {
                  restaurantId: req.restaurantId,
                  date: req.requestedDate,
                  time: req.requestedTime,
                  partySize: req.partySize ?? 2,
                  occasion: req.specialRequests,
                  searchId: req.searchId,
                },
              )
            : null;
        return json({ ok: true, fallback });
      }
      throw new HttpError(400, "invalid_status", "That status cannot be set from this account.");
    }
    if (method === "DELETE") {
      const req = await store.getReservationRequest(reqId);
      if (!req || req.userId !== user.id) throw new HttpError(404, "not_found", "Request not found.");
      await store.deleteReservationRequest(reqId);
      return json({ ok: true });
    }
  }

  if (path === "/reservation-inbox" && method === "GET") {
    return json({ items: await reservationInbox(store, actor) });
  }

  if (path === "/reservation-fallback" && method === "POST") {
    const body = (await readJson(request)) as Record<string, unknown>;
    const fallback = await nextTable(store, actor, {
      restaurantId: String(body.restaurantId || ""),
      date: String(body.date || ""),
      time: String(body.time || "20:00"),
      partySize: Number(body.partySize) || 2,
      occasion: String(body.occasion || ""),
      searchId: typeof body.searchId === "string" ? body.searchId : null,
    });
    return json({ fallback });
  }

  if (path === "/reservation-watches" && method === "POST") {
    const user = requireUser(actor);
    if (!rateLimit(clientKey(request, `watch:${user.id}`), 20, 86400000)) {
      throw new HttpError(429, "rate_limit", "Too many watches today.");
    }
    const body = (await readJson(request)) as Record<string, unknown>;
    const watch = await watchSlot(store, actor, {
      restaurantId: String(body.restaurantId || ""),
      date: String(body.date || ""),
      time: String(body.time || ""),
      partySize: Number(body.partySize) || 2,
      occasion: String(body.occasion || ""),
      searchId: typeof body.searchId === "string" ? body.searchId : null,
    });
    return json({ watch }, 201);
  }

  const watchMatch = path.match(/^\/reservation-watches\/([^/]+)$/);
  if (watchMatch && method === "DELETE") {
    await cancelWatch(store, actor, watchMatch[1]!);
    return json({ ok: true });
  }

  if (path === "/channel-connections" && method === "GET") return json(await listConnections(store, actor));
  if (path === "/channel-connections" && method === "POST") {
    const body = (await readJson(request)) as { provider?: string };
    if (!body.provider || !isChannelProvider(body.provider)) throw new HttpError(400, "invalid", "Choose Gmail, Outlook, or WhatsApp.");
    return json(await startChannelConnect(store, actor, body.provider));
  }
  const channelMatch = path.match(/^\/channel-connections\/(gmail|outlook|whatsapp)$/);
  if (channelMatch && method === "DELETE") {
    await disconnectChannel(store, actor, channelMatch[1] as "gmail" | "outlook" | "whatsapp");
    return json({ ok: true });
  }

  if (path === "/groups" && method === "GET") return json(await listGroups(store, actor));
  if (path === "/groups" && method === "POST") {
    const body = (await readJson(request)) as Record<string, unknown>;
    return json(
      await createGroup(store, actor, {
        title: String(body.title || ""),
        city: String(body.city || "Munich"),
        date: typeof body.date === "string" ? body.date : null,
        time: typeof body.time === "string" ? body.time : null,
        partySize: Number(body.partySize) || 2,
        occasion: String(body.occasion || ""),
      }),
      201,
    );
  }
  const groupMatch = path.match(/^\/groups\/([^/]+)$/);
  if (groupMatch && method === "GET") return json(await groupBoard(store, actor, groupMatch[1]!));
  const shareMatch = path.match(/^\/groups\/share\/([^/]+)$/);
  if (shareMatch && method === "GET") return json(await sharedBoard(store, shareMatch[1]!));
  if (shareMatch && method === "POST") {
    guard(request, "group-join", 20, 60 * 60 * 1000);
    const body = (await readJson(request)) as Record<string, unknown>;
    if (body.restaurantId) {
      return json(await voteInGroup(store, shareMatch[1]!, String(body.memberId || ""), String(body.restaurantId)));
    }
    return json(
      await joinGroup(store, shareMatch[1]!, {
        displayName: String(body.displayName || ""),
        userId: actor?.id ?? null,
        dietary: Array.isArray(body.dietary) ? body.dietary.map(String) : [],
        budgetMax: body.budgetMax == null ? null : Number(body.budgetMax),
        neighborhood: typeof body.neighborhood === "string" ? body.neighborhood : null,
        cuisines: Array.isArray(body.cuisines) ? body.cuisines.map(String) : [],
        atmospheres: Array.isArray(body.atmospheres) ? body.atmospheres.map(String) : [],
      }),
      201,
    );
  }

  if (path === "/passport" && method === "GET") return json(await foodPassport(store, actor));
  if (path === "/wallet" && method === "GET") return json(await offerWallet(store, actor));
  if (path === "/menu/scan" && method === "POST") {
    guard(request, "menu-scan", 12, 60 * 60 * 1000);
    const body = (await readJson(request)) as Record<string, unknown>;
    const bytes = decodeMenuImage(typeof body.image === "string" ? body.image : "");
    let text = "";
    try {
      text = await readMenuPhotoText(bytes);
    } catch (error) {
      log("error", "menu.scan_failed", { error: error instanceof Error ? error.message : String(error) });
      throw new HttpError(502, "scan_failed", "Could not read that photo. Paste the lines.");
    }
    return json(
      await adviseMenu(store, actor, {
        restaurantId: typeof body.restaurantId === "string" ? body.restaurantId : undefined,
        text,
        dietary: Array.isArray(body.dietary) ? body.dietary.map(String) : [],
        source: "scan",
      }),
    );
  }
  if (path === "/menu/advise" && method === "POST") {
    const body = (await readJson(request)) as Record<string, unknown>;
    return json(
      await adviseMenu(store, actor, {
        restaurantId: typeof body.restaurantId === "string" ? body.restaurantId : undefined,
        text: typeof body.text === "string" ? body.text : "",
        dietary: Array.isArray(body.dietary) ? body.dietary.map(String) : [],
        source: body.source === "scan" ? "scan" : undefined,
      }),
    );
  }
  if (path === "/visits/pending" && method === "GET") return json(await pendingVisits(store, actor));
  if (path === "/visits/nearby" && method === "GET") {
    return json(await nearbyVisit(store, actor, Number(url.searchParams.get("lat")), Number(url.searchParams.get("lng"))));
  }
  if (path === "/visits/answer" && method === "POST") return json(await rememberVisit(store, actor, (await readJson(request)) as { bookingId?: string; keep?: boolean }));
  if (path === "/widget/next" && method === "GET") return json(await nextTableWidget(store, actor));

  // ── AI message draft ────────────────────────────────────────────────────────
  if (path === "/reservation-draft" && method === "POST") {
    const user = requireUser(actor);
    const body = await readJson(request);
    const parsed = DraftMessageInputSchema.parse(body);
    const stored = guestIdentity(await store.getContactPreferences(user.id));
    const input = stored ? { ...parsed, userPrefs: stored } : parsed;
    const draft = await draftReservationMessage(input);
    const contact = input.channel === "whatsapp" || input.channel === "email"
      ? await store.getRestaurantContact(
          (body as Record<string, unknown>).restaurantId as string
        )
      : null;
    const mailtoUrl = contact && input.channel === "email" ? buildMailtoUrl(contact, draft) : null;
    const whatsappUrl = contact && input.channel === "whatsapp" ? buildWhatsAppUrl(contact, draft) : null;
    return json({ draft, mailtoUrl, whatsappUrl });
  }

  // ── Admin: contacts + reservation requests ─────────────────────────────────
  if (path.startsWith("/admin")) {
    requireRole(actor, ["admin"]);
    if (method === "GET" && path === "/admin/contacts") {
      const contacts = await store.listRestaurantContacts();
      const restaurants = await store.listRestaurants();
      const byId = Object.fromEntries(restaurants.map((r) => [r.id, r.name]));
      return json({
        contacts: contacts.map((c) => ({ ...c, restaurantName: byId[c.restaurantId] ?? c.restaurantId })),
      });
    }
    if (method === "GET" && path === "/admin/reservation-requests") {
      const requests = await store.listReservationRequests();
      return json({ requests });
    }
  }

  if (method === "GET" && path === "/deals") {
    const restaurantId = url.searchParams.get("restaurantId") ?? undefined;
    return json({ deals: await publicDeals(store, restaurantId) });
  }

  if (method === "GET" && path === "/membership") {
    return json(await membershipSummary(store, actor));
  }

  if (method === "GET" && path === "/loyalty") {
    const user = requireUser(actor);
    return json(await loyaltySummary(store, user.id));
  }

  if (method === "GET" && path === "/collections") {
    const mine = url.searchParams.get("mine") === "1";
    if (mine) {
      const user = requireUser(actor);
      return json({ collections: await store.listCollections({ ownerId: user.id }) });
    }
    const user = actor ? await store.getUser(actor.id) : null;
    const collections = user
      ? [
          ...(await store.listCollections({ ownerId: user.id })),
          ...(await store.listCollections({ publicOnly: true })).filter((row) => row.ownerId !== user.id),
        ]
      : await store.listCollections({ publicOnly: true });
    return json({ collections });
  }

  if (method === "POST" && path === "/collections") {
    return json({ collection: await saveCollection(store, actor, await readJson(request)) }, 201);
  }
  const collectionMatch = path.match(/^\/collections\/([^/]+)$/);
  if (collectionMatch && method === "PUT") {
    return json({ collection: await saveCollection(store, actor, await readJson(request), collectionMatch[1]) });
  }
  if (collectionMatch && method === "DELETE") {
    const user = requireUser(actor);
    const existing = await store.getCollection(collectionMatch[1]!);
    if (!existing || existing.ownerId !== user.id) throw new HttpError(404, "not_found", "Collection not found.");
    await store.deleteCollection(existing.id);
    return json({ ok: true });
  }

  if (method === "POST" && path === "/gifts") {
    const body = (await readJson(request)) as { months?: number };
    return json({ gift: await createGift(store, actor, Number(body.months)) }, 201);
  }
  if (method === "POST" && path === "/gifts/redeem") {
    const body = (await readJson(request)) as { code?: string };
    return json({ gift: await redeemGift(store, actor, body.code ?? "") });
  }
  if (method === "GET" && path === "/gifts") {
    const user = requireUser(actor);
    return json({ gifts: await store.listGifts({ purchaserId: user.id }) });
  }

  if (method === "GET" && path === "/disputes") {
    const user = requireUser(actor);
    const disputes = user.role === "admin" ? await store.listDisputes() : await store.listDisputes({ userId: user.id });
    return json({ disputes });
  }
  if (method === "POST" && path === "/disputes") {
    return json({ dispute: await openDispute(store, actor, await readJson(request)) }, 201);
  }

  if (path.startsWith("/admin")) {
    requireRole(actor, ["admin"]);
    if (method === "GET" && path === "/admin/deals") return json({ deals: await store.listDeals() });
    if (method === "POST" && path === "/admin/deals/status") {
      const body = (await readJson(request)) as { dealId?: string; status?: "suspended" | "paused" | "active"; reason?: string };
      return json({ deal: await setDealStatus(store, actor, body.dealId ?? "", body.status ?? "suspended", body.reason ?? "") });
    }
    if (method === "GET" && path === "/admin/disputes") return json({ disputes: await store.listDisputes() });
    const disputeMatch = path.match(/^\/admin\/disputes\/([^/]+)\/resolve$/);
    if (disputeMatch && method === "POST") {
      const body = (await readJson(request)) as { status?: "resolved" | "rejected"; resolution?: string };
      return json({
        dispute: await resolveDispute(store, actor, disputeMatch[1]!, {
          status: body.status === "rejected" ? "rejected" : "resolved",
          resolution: body.resolution ?? "",
        }),
      });
    }
    if (method === "POST" && path === "/admin/loyalty") {
      const body = (await readJson(request)) as { userId?: string; points?: number; reason?: string };
      return json({
        entry: await adjustLoyalty(store, actor, { userId: body.userId ?? "", points: Number(body.points), reason: body.reason ?? "" }),
      });
    }
    if (method === "POST" && path === "/admin/redemptions/reverse") {
      const body = (await readJson(request)) as { redemptionId?: string; reason?: string };
      return json({ redemption: await reverseRedemption(store, actor, body.redemptionId ?? "", body.reason ?? "") });
    }
  }

  throw new HttpError(404, "not_found", "No such API route.");
}

async function handle(request: Request, context: { params: Promise<{ slug: string[] }> }): Promise<Response> {
  if (request.method === "OPTIONS") {
    return cors(new Response(null, { status: 204 }), request);
  }
  try {
    const { slug } = await context.params;
    const response = await route(request, `/${slug.join("/")}`);
    return cors(response, request);
  } catch (error) {
    return cors(fail(error), request);
  }
}

function cors(response: Response, request: Request): Response {
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Stripe-Signature");
    response.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
  }
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;

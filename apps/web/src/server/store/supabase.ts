import { SCORE_WEIGHTS, placeCategory, type ScoreWeightKey } from "@dineai/config";
import type { Preferences, Restaurant } from "@dineai/types";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AnalyticsEvent,
  AppNotification,
  AuditEntry,
  AuthToken,
  AvailabilityCacheRow,
  Booking,
  Collection,
  Consent,
  Database,
  Deal,
  DealVersion,
  Dispute,
  GiftMembership,
  LoyaltyTransaction,
  PartnerStaff,
  Redemption,
  Feedback,
  IngestionJob,
  PushToken,
  Referral,
  ChannelConnection,
  DiningGroup,
  DiningGroupMember,
  ReservationRequest,
  SlotWatch,
  RestaurantContact,
  Review,
  SearchRecord,
  StoredRecommendation,
  StoredUser,
  Subscription,
  UserContactPreferences,
  UserEvent,
  WaitlistEntry,
} from "../domain";
import {
  analyticsFromRow,
  auditFromRow,
  bookingFromRow,
  bookingToRow,
  collectionFromRow,
  collectionToRow,
  dealFromRow,
  dealToRow,
  dealVersionFromRow,
  disputeFromRow,
  disputeToRow,
  giftFromRow,
  giftToRow,
  loyaltyFromRow,
  loyaltyToRow,
  redemptionFromRow,
  redemptionToRow,
  staffFromRow,
  staffToRow,
  contactPrefsFromRow,
  contactPrefsToRow,
  consentFromRow,
  eventFromRow,
  feedbackFromRow,
  flagFromRow,
  jobFromRow,
  notificationFromRow,
  preferencesFromRow,
  preferencesToRow,
  pushFromRow,
  recommendationFromRow,
  referralFromRow,
  reservationRequestFromRow,
  reservationRequestToRow,
  slotWatchFromRow,
  slotWatchToRow,
  channelConnectionFromRow,
  channelConnectionToRow,
  diningGroupFromRow,
  diningGroupToRow,
  diningMemberFromRow,
  diningMemberToRow,
  restaurantContactFromRow,
  restaurantContactToRow,
  restaurantFromRow,
  restaurantToRow,
  reviewFromRow,
  searchFromRow,
  subscriptionFromRow,
  tokenFromRow,
  userFromRow,
  userToRow,
  waitlistFromRow,
} from "./map";
import type { Store } from "./types";

type Row = Record<string, unknown>;

function chunkIds(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) chunks.push(ids.slice(index, index + size));
  return chunks;
}

export class SupabaseStore implements Store {
  mode = "supabase" as const;

  constructor(private db: SupabaseClient) {}

  private async many(table: string, filter?: (query: ReturnType<SupabaseClient["from"]>) => unknown): Promise<Row[]> {
    let query = this.db.from(table).select("*").limit(10000);
    if (filter) query = filter(query as unknown as ReturnType<SupabaseClient["from"]>) as typeof query;
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []) as Row[];
  }

  async listUsers() {
    return (await this.many("profiles")).map(userFromRow);
  }
  async getUser(id: string) {
    const { data, error } = await this.db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? userFromRow(data as Row) : null;
  }
  async getUserByEmail(email: string) {
    const { data, error } = await this.db.from("profiles").select("*").eq("email", email.toLowerCase()).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? userFromRow(data as Row) : null;
  }
  async getUserByReferral(code: string) {
    const { data, error } = await this.db.from("profiles").select("*").ilike("referral_code", code).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? userFromRow(data as Row) : null;
  }
  async insertUser(user: StoredUser) {
    const { error } = await this.db.from("profiles").upsert(userToRow(user));
    if (error) throw new Error(error.message);
  }
  async updateUser(id: string, patch: Partial<StoredUser>) {
    const { data, error } = await this.db
      .from("profiles")
      .update(userToRow({ ...patch, id, updatedAt: new Date().toISOString() }))
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return userFromRow(data as Row);
  }
  async deleteUser(id: string) {
    const { error } = await this.db.from("profiles").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }
  async saveToken(token: AuthToken) {
    await this.db.from("app_tokens").delete().eq("user_id", token.userId).eq("kind", token.kind);
    const { error } = await this.db.from("app_tokens").insert({
      id: token.id,
      user_id: token.userId,
      kind: token.kind,
      token: token.token,
      expires_at: token.expiresAt,
      created_at: token.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async consumeToken(token: string, kind: AuthToken["kind"]) {
    const { data, error } = await this.db
      .from("app_tokens")
      .select("*")
      .eq("token", token)
      .eq("kind", kind)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const parsed = tokenFromRow(data as Row);
    await this.db.from("app_tokens").delete().eq("id", parsed.id);
    if (new Date(parsed.expiresAt).getTime() < Date.now()) return null;
    return parsed;
  }
  async getPreferences(userId: string) {
    const { data, error } = await this.db.from("user_preferences").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? preferencesFromRow(data as Row) : null;
  }
  async savePreferences(preferences: Preferences) {
    const { error } = await this.db.from("user_preferences").upsert(preferencesToRow(preferences));
    if (error) throw new Error(error.message);
  }
  async searchRestaurants(filter: { q?: string; city?: string; published?: boolean; category?: string; limit: number; offset: number }) {
    if (filter.category) {
      const q = (filter.q ?? "").trim().toLowerCase();
      let rows = await this.listRestaurants({ city: filter.city, published: filter.published });
      if (q) rows = rows.filter((row) => `${row.name} ${row.city} ${row.neighborhood} ${row.slug}`.toLowerCase().includes(q));
      rows = rows.filter((row) => placeCategory(row) === filter.category);
      rows.sort((a, b) => a.name.localeCompare(b.name));
      return { rows: rows.slice(filter.offset, filter.offset + filter.limit), total: rows.length };
    }
    const term = (filter.q ?? "").trim().replace(/[%_,.*()]/g, " ").replace(/\s+/g, " ").trim();
    let query = this.db.from("restaurants").select("*", { count: "exact" }).order("name");
    if (term) {
      query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%,neighborhood.ilike.%${term}%,slug.ilike.%${term}%`);
    }
    if (filter.city) query = query.ilike("city", filter.city);
    if (filter.published !== undefined) query = query.eq("published", filter.published);
    const { data, error, count } = await query.range(filter.offset, filter.offset + filter.limit - 1);
    if (error) throw new Error(error.message);
    return { rows: ((data ?? []) as Row[]).map(restaurantFromRow), total: count ?? 0 };
  }
  async listRestaurants(filter?: { city?: string; published?: boolean; ids?: string[]; managerUserId?: string }) {
    if (filter?.ids && filter.ids.length === 0) return [];
    const pageSize = 1000;
    const idChunks = filter?.ids?.length ? chunkIds(filter.ids, 150) : [undefined];
    const rows: Row[] = [];
    for (const idChunk of idChunks) {
      for (let from = 0; from < 20000; from += pageSize) {
        let query = this.db.from("restaurants").select("*").range(from, from + pageSize - 1);
        if (filter?.city) query = query.ilike("city", filter.city);
        if (filter?.published !== undefined) query = query.eq("published", filter.published);
        if (filter?.managerUserId) query = query.eq("manager_user_id", filter.managerUserId);
        if (idChunk) query = query.in("id", idChunk);
        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const batch = (data ?? []) as Row[];
        rows.push(...batch);
        if (batch.length < pageSize) break;
      }
    }
    return rows.map(restaurantFromRow);
  }
  async getRestaurant(id: string) {
    const { data, error } = await this.db.from("restaurants").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? restaurantFromRow(data as Row) : null;
  }
  async getRestaurantBySlug(city: string, slug: string) {
    const { data, error } = await this.db
      .from("restaurants")
      .select("*")
      .eq("slug", slug)
      .ilike("city", city)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? restaurantFromRow(data as Row) : null;
  }
  async saveRestaurant(restaurant: Restaurant) {
    const { error } = await this.db.from("restaurants").upsert(restaurantToRow(restaurant));
    if (error) throw new Error(error.message);
  }
  async deleteRestaurant(id: string) {
    const steps = [
      this.db.from("redemptions").delete().eq("restaurant_id", id),
      this.db.from("slot_watches").delete().eq("restaurant_id", id),
      this.db.from("reservation_requests").delete().eq("restaurant_id", id),
      this.db.from("bookings").delete().eq("restaurant_id", id),
      this.db.from("restaurants").delete().eq("id", id),
    ];
    for (const step of steps) {
      const { error } = await step;
      if (error) throw new Error(error.message);
    }
  }
  private async refreshRestaurantRating(restaurantId: string) {
    const reviews = await this.listReviews(restaurantId);
    const rating = reviews.length
      ? Math.round((reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length) * 10) / 10
      : 0;
    const { error } = await this.db.from("restaurants").update({ review_count: reviews.length, rating }).eq("id", restaurantId);
    if (error) throw new Error(error.message);
  }
  async listBookings(filter?: { userId?: string; restaurantId?: string; referenceCode?: string; idempotencyKey?: string }) {
    let query = this.db.from("bookings").select("*");
    if (filter?.userId) query = query.eq("user_id", filter.userId);
    if (filter?.restaurantId) query = query.eq("restaurant_id", filter.restaurantId);
    if (filter?.referenceCode) query = query.ilike("reference_code", filter.referenceCode);
    if (filter?.idempotencyKey) query = query.eq("idempotency_key", filter.idempotencyKey);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(bookingFromRow);
  }
  async getBooking(id: string) {
    const { data, error } = await this.db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? bookingFromRow(data as Row) : null;
  }
  async saveBooking(booking: Booking) {
    const { error } = await this.db.from("bookings").upsert(bookingToRow(booking));
    if (error) throw new Error(error.message);
  }
  async addEvent(event: UserEvent) {
    const { error } = await this.db.from("user_restaurant_events").insert({
      id: event.id,
      user_id: event.userId,
      restaurant_id: event.restaurantId,
      event_type: event.eventType,
      metadata: event.metadata,
      search_id: event.searchId,
      created_at: event.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listEvents(userId?: string) {
    let query = this.db.from("user_restaurant_events").select("*");
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(eventFromRow);
  }
  async addSearch(search: SearchRecord) {
    const { error } = await this.db.from("searches").insert({
      id: search.id,
      user_id: search.userId,
      query: search.query,
      parsed_intent: search.parsedIntent,
      latitude: search.latitude,
      longitude: search.longitude,
      created_at: search.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listSearches(userId?: string) {
    let query = this.db.from("searches").select("*");
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(searchFromRow);
  }
  async addRecommendations(rows: StoredRecommendation[]) {
    if (rows.length === 0) return;
    const { error } = await this.db.from("recommendations").insert(
      rows.map((row) => ({
        id: row.id,
        search_id: row.searchId,
        user_id: row.userId,
        restaurant_id: row.restaurantId,
        match_score: row.matchScore,
        score_breakdown: row.scoreBreakdown,
        explanation: row.explanation,
        reasons: row.reasons,
        tradeoffs: row.tradeoffs,
        position: row.position,
        created_at: row.createdAt,
      })),
    );
    if (error) throw new Error(error.message);
  }
  async listRecommendations(searchId?: string) {
    let query = this.db.from("recommendations").select("*");
    if (searchId) query = query.eq("search_id", searchId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(recommendationFromRow);
  }
  async addReview(review: Review) {
    const { error } = await this.db.from("reviews").insert({
      id: review.id,
      user_id: review.userId,
      restaurant_id: review.restaurantId,
      booking_id: review.bookingId,
      rating: review.rating,
      body: review.body,
      created_at: review.createdAt,
    });
    if (error) throw new Error(error.message);
    await this.refreshRestaurantRating(review.restaurantId);
  }
  async saveReview(review: Review) {
    const { error } = await this.db.from("reviews").upsert({
      id: review.id,
      user_id: review.userId,
      restaurant_id: review.restaurantId,
      booking_id: review.bookingId,
      rating: review.rating,
      body: review.body,
      created_at: review.createdAt,
    });
    if (error) throw new Error(error.message);
    await this.refreshRestaurantRating(review.restaurantId);
  }
  async deleteReview(id: string) {
    const { data, error } = await this.db.from("reviews").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const review = reviewFromRow(data as Row);
    const removed = await this.db.from("reviews").delete().eq("id", id);
    if (removed.error) throw new Error(removed.error.message);
    await this.refreshRestaurantRating(review.restaurantId);
    return review;
  }
  async listReviews(restaurantId?: string) {
    let query = this.db.from("reviews").select("*");
    if (restaurantId) query = query.eq("restaurant_id", restaurantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(reviewFromRow);
  }
  async addFeedback(feedback: Feedback) {
    const { error } = await this.db.from("feedback").insert({
      id: feedback.id,
      user_id: feedback.userId,
      restaurant_id: feedback.restaurantId,
      search_id: feedback.searchId,
      useful: feedback.useful,
      reason: feedback.reason,
      created_at: feedback.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listFeedback() {
    return (await this.many("feedback")).map(feedbackFromRow);
  }
  async getSubscription(userId: string) {
    const { data, error } = await this.db.from("subscriptions").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? subscriptionFromRow(data as Row) : null;
  }
  async saveSubscription(subscription: Subscription) {
    const { error } = await this.db.from("subscriptions").upsert({
      user_id: subscription.userId,
      plan: subscription.plan,
      status: subscription.status,
      stripe_customer_id: subscription.stripeCustomerId,
      stripe_subscription_id: subscription.stripeSubscriptionId,
      renews_at: subscription.renewsAt,
      updated_at: subscription.updatedAt,
    });
    if (error) throw new Error(error.message);
    await this.updateUser(subscription.userId, {
      plan: subscription.status === "canceled" ? "free" : subscription.plan,
      planRenewsAt: subscription.renewsAt,
    });
  }
  async addReferral(referral: Referral) {
    const { error } = await this.db.from("referrals").insert({
      id: referral.id,
      referrer_id: referral.referrerId,
      referred_user_id: referral.referredUserId,
      code: referral.code,
      created_at: referral.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listReferrals(userId: string) {
    const { data, error } = await this.db.from("referrals").select("*").eq("referrer_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(referralFromRow);
  }
  async addNotification(notification: AppNotification) {
    const { error } = await this.db.from("notifications").insert({
      id: notification.id,
      user_id: notification.userId,
      title: notification.title,
      body: notification.body,
      href: notification.href,
      read: notification.read,
      created_at: notification.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listNotifications(userId: string) {
    const { data, error } = await this.db
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(notificationFromRow);
  }
  async markNotificationsRead(userId: string) {
    const { error } = await this.db.from("notifications").update({ read: true }).eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
  async savePushToken(token: PushToken) {
    await this.db.from("push_tokens").delete().eq("token", token.token);
    const { error } = await this.db.from("push_tokens").insert({
      id: token.id,
      user_id: token.userId,
      token: token.token,
      platform: token.platform,
      created_at: token.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listPushTokens(userId?: string) {
    let query = this.db.from("push_tokens").select("*");
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(pushFromRow);
  }
  async track(event: AnalyticsEvent) {
    const { error } = await this.db.from("analytics_events").insert({
      id: event.id,
      user_id: event.userId,
      name: event.name,
      properties: event.properties,
      created_at: event.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listAnalytics() {
    return (await this.many("analytics_events")).map(analyticsFromRow);
  }
  async listFlags() {
    const rows = await this.many("feature_flags");
    return rows.map(flagFromRow);
  }
  async setFlag(key: string, enabled: boolean) {
    const { error } = await this.db.from("feature_flags").upsert({
      key,
      enabled,
      description: key,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }
  async audit(entry: AuditEntry) {
    const { error } = await this.db.from("audit_log").insert({
      id: entry.id,
      actor_id: entry.actorId,
      action: entry.action,
      target: entry.target,
      metadata: entry.metadata,
      created_at: entry.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listAudit() {
    return (await this.many("audit_log")).map(auditFromRow);
  }
  async addJob(job: IngestionJob) {
    const { error } = await this.db.from("ingestion_jobs").insert({
      id: job.id,
      source: job.source,
      status: job.status,
      inserted: job.inserted,
      updated: job.updated,
      message: job.message,
      created_at: job.createdAt,
      finished_at: job.finishedAt,
    });
    if (error) throw new Error(error.message);
  }
  async updateJob(id: string, patch: Partial<IngestionJob>) {
    const row: Row = {};
    if (patch.status) row.status = patch.status;
    if (patch.inserted != null) row.inserted = patch.inserted;
    if (patch.updated != null) row.updated = patch.updated;
    if (patch.message != null) row.message = patch.message;
    if (patch.finishedAt !== undefined) row.finished_at = patch.finishedAt;
    const { error } = await this.db.from("ingestion_jobs").update(row).eq("id", id);
    if (error) throw new Error(error.message);
  }
  async listJobs() {
    return (await this.many("ingestion_jobs")).map(jobFromRow);
  }
  async addWaitlist(entry: WaitlistEntry) {
    const { error } = await this.db.from("city_waitlist").upsert({
      id: entry.id,
      email: entry.email,
      city: entry.city,
      created_at: entry.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listWaitlist() {
    return (await this.many("city_waitlist")).map(waitlistFromRow);
  }
  async addConsent(consent: Consent) {
    const { error } = await this.db.from("consents").insert({
      id: consent.id,
      user_id: consent.userId,
      kind: consent.kind,
      granted: consent.granted,
      created_at: consent.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async getWeights() {
    const { data } = await this.db.from("app_settings").select("weights").eq("id", "ranking").maybeSingle();
    const weights = (data as { weights?: Record<ScoreWeightKey, number> } | null)?.weights;
    return { ...SCORE_WEIGHTS, ...weights };
  }
  async setWeights(weights: Record<ScoreWeightKey, number>) {
    const { error } = await this.db.from("app_settings").upsert({ id: "ranking", weights });
    if (error) throw new Error(error.message);
  }
  async replaceAvailability(rows: AvailabilityCacheRow[]) {
    const cleared = await this.db.from("restaurant_availability").delete().gte("date", "2000-01-01");
    if (cleared.error) throw new Error(cleared.error.message);
    for (let index = 0; index < rows.length; index += 400) {
      const chunk = rows.slice(index, index + 400).map((row) => ({
        restaurant_id: row.restaurantId,
        date: row.date,
        time: row.time,
        party_size: row.partySize,
        available: row.available,
        updated_at: row.updatedAt,
      }));
      const { error } = await this.db.from("restaurant_availability").insert(chunk);
      if (error) throw new Error(error.message);
    }
  }
  async snapshot(): Promise<Database> {
    const [users, preferences, restaurants, bookings, events, searches, recommendations, reviews, feedback, subscriptions, referrals, notifications, pushTokens, analytics, flags, audit, jobs, waitlist, consents, weights] =
      await Promise.all([
        this.listUsers(),
        this.many("user_preferences").then((rows) => rows.map(preferencesFromRow)),
        this.listRestaurants(),
        this.listBookings(),
        this.listEvents(),
        this.listSearches(),
        this.listRecommendations(),
        this.listReviews(),
        this.listFeedback(),
        this.many("subscriptions").then((rows) => rows.map(subscriptionFromRow)),
        this.many("referrals").then((rows) => rows.map(referralFromRow)),
        this.many("notifications").then((rows) => rows.map(notificationFromRow)),
        this.listPushTokens(),
        this.listAnalytics(),
        this.listFlags(),
        this.listAudit(),
        this.listJobs(),
        this.listWaitlist(),
        this.many("consents").then((rows) => rows.map(consentFromRow)),
        this.getWeights(),
      ]);
    return {
      users,
      tokens: [],
      preferences,
      restaurants,
      bookings,
      events,
      searches,
      recommendations,
      reviews,
      feedback,
      subscriptions,
      referrals,
      notifications,
      pushTokens,
      analytics,
      flags,
      audit,
      jobs,
      waitlist,
      consents,
      availability: [],
      weights,
      restaurantContacts: await this.listRestaurantContacts().catch(() => []),
      userContactPreferences: [],
      reservationRequests: await this.listReservationRequests().catch(() => []),
      slotWatches: await this.listSlotWatches().catch(() => []),
      channelConnections: await this.listChannelConnectionsAll().catch(() => []),
      diningGroups: await this.listDiningGroups().catch(() => []),
      diningGroupMembers: await this.listDiningMembersAll().catch(() => []),
      deals: await this.listDeals().catch(() => []),
      dealVersions: [],
      redemptions: await this.listRedemptions().catch(() => []),
      loyalty: await this.listLoyalty().catch(() => []),
      staff: await this.listStaff().catch(() => []),
      collections: await this.listCollections().catch(() => []),
      gifts: await this.listGifts().catch(() => []),
      disputes: await this.listDisputes().catch(() => []),
    };
  }

  // ── Restaurant contacts ───────────────────────────────────────────────────
  async getRestaurantContact(restaurantId: string) {
    const { data, error } = await this.db.from('restaurant_contacts').select('*').eq('restaurant_id', restaurantId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? restaurantContactFromRow(data as Row) : null;
  }
  async saveRestaurantContact(contact: RestaurantContact) {
    const { error } = await this.db.from('restaurant_contacts').upsert(restaurantContactToRow(contact));
    if (error) throw new Error(error.message);
  }
  async listRestaurantContacts() {
    return (await this.many('restaurant_contacts')).map(restaurantContactFromRow);
  }

  // ── User contact preferences ─────────────────────────────────────────────
  async getContactPreferences(userId: string) {
    const { data, error } = await this.db.from('user_contact_preferences').select('*').eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? contactPrefsFromRow(data as Row) : null;
  }
  async saveContactPreferences(prefs: UserContactPreferences) {
    const { error } = await this.db.from('user_contact_preferences').upsert(contactPrefsToRow(prefs));
    if (error) throw new Error(error.message);
  }

  // ── Reservation requests ─────────────────────────────────────────────────
  async addReservationRequest(req: ReservationRequest) {
    const { error } = await this.db.from('reservation_requests').insert(reservationRequestToRow(req));
    if (error) throw new Error(error.message);
  }
  async updateReservationRequest(id: string, patch: Partial<ReservationRequest>) {
    const now = new Date().toISOString();
    const row: Record<string, unknown> = { updated_at: now };
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.message !== undefined) row.message = patch.message;
    if (patch.subject !== undefined) row.subject = patch.subject;
    if (patch.externalReference !== undefined) row.external_reference = patch.externalReference;
    if (patch.recipient !== undefined) row.recipient = patch.recipient;
    if (patch.searchId !== undefined) row.search_id = patch.searchId;
    const { error } = await this.db.from('reservation_requests').update(row).eq('id', id);
    if (error) throw new Error(error.message);
  }
  async getReservationRequest(id: string) {
    const { data, error } = await this.db.from('reservation_requests').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? reservationRequestFromRow(data as Row) : null;
  }
  async listReservationRequests(filter?: { userId?: string; restaurantId?: string }) {
    let query = this.db.from('reservation_requests').select('*').order('created_at', { ascending: false });
    if (filter?.userId) query = query.eq('user_id', filter.userId);
    if (filter?.restaurantId) query = query.eq('restaurant_id', filter.restaurantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(reservationRequestFromRow);
  }
  async deleteReservationRequest(id: string) {
    const { error } = await this.db.from('reservation_requests').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async addSlotWatch(watch: SlotWatch) {
    const { error } = await this.db.from("slot_watches").insert(slotWatchToRow(watch));
    if (error) throw new Error(error.message);
  }
  async updateSlotWatch(id: string, patch: Partial<SlotWatch>) {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.occasion !== undefined) row.occasion = patch.occasion;
    const { error } = await this.db.from("slot_watches").update(row).eq("id", id);
    if (error) throw new Error(error.message);
  }
  async getSlotWatch(id: string) {
    const { data, error } = await this.db.from("slot_watches").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? slotWatchFromRow(data as Row) : null;
  }
  async listSlotWatches(filter?: { userId?: string; restaurantId?: string }) {
    let query = this.db.from("slot_watches").select("*").order("created_at", { ascending: false });
    if (filter?.userId) query = query.eq("user_id", filter.userId);
    if (filter?.restaurantId) query = query.eq("restaurant_id", filter.restaurantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(slotWatchFromRow);
  }
  async deleteSlotWatch(id: string) {
    const { error } = await this.db.from("slot_watches").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }

  private async listChannelConnectionsAll() {
    const { data, error } = await this.db.from("channel_connections").select("*");
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(channelConnectionFromRow);
  }
  async listChannelConnections(userId: string) {
    const { data, error } = await this.db.from("channel_connections").select("*").eq("user_id", userId).eq("status", "connected");
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(channelConnectionFromRow);
  }
  async saveChannelConnection(row: ChannelConnection) {
    const { error } = await this.db.from("channel_connections").upsert(channelConnectionToRow(row), { onConflict: "user_id,provider" });
    if (error) throw new Error(error.message);
  }
  async deleteChannelConnection(userId: string, provider: ChannelConnection["provider"]) {
    const { error } = await this.db.from("channel_connections").delete().eq("user_id", userId).eq("provider", provider);
    if (error) throw new Error(error.message);
  }
  async listDiningGroups(hostUserId?: string) {
    let query = this.db.from("dining_groups").select("*").order("created_at", { ascending: false });
    if (hostUserId) query = query.eq("host_user_id", hostUserId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(diningGroupFromRow);
  }
  async getDiningGroup(id: string) {
    const { data, error } = await this.db.from("dining_groups").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? diningGroupFromRow(data as Row) : null;
  }
  async getDiningGroupByToken(token: string) {
    const { data, error } = await this.db.from("dining_groups").select("*").eq("share_token", token).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? diningGroupFromRow(data as Row) : null;
  }
  async saveDiningGroup(group: DiningGroup) {
    const { error } = await this.db.from("dining_groups").upsert(diningGroupToRow(group));
    if (error) throw new Error(error.message);
  }
  private async listDiningMembersAll() {
    const { data, error } = await this.db.from("dining_group_members").select("*");
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(diningMemberFromRow);
  }
  async listDiningMembers(groupId: string) {
    const { data, error } = await this.db.from("dining_group_members").select("*").eq("group_id", groupId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(diningMemberFromRow);
  }
  async saveDiningMember(member: DiningGroupMember) {
    const { error } = await this.db.from("dining_group_members").upsert(diningMemberToRow(member));
    if (error) throw new Error(error.message);
  }

  async listDeals(filter?: { restaurantId?: string }) {
    let query = this.db.from("deals").select("*");
    if (filter?.restaurantId) query = query.eq("restaurant_id", filter.restaurantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(dealFromRow);
  }
  async getDeal(id: string) {
    const { data, error } = await this.db.from("deals").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? dealFromRow(data as Row) : null;
  }
  async saveDeal(deal: Deal) {
    const { error } = await this.db.from("deals").upsert(dealToRow(deal));
    if (error) throw new Error(error.message);
  }
  async listDealVersions(dealId: string) {
    const { data, error } = await this.db.from("deal_versions").select("*").eq("deal_id", dealId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(dealVersionFromRow);
  }
  async addDealVersion(version: DealVersion) {
    const { error } = await this.db.from("deal_versions").insert({
      id: version.id,
      deal_id: version.dealId,
      version: version.version,
      terms: version.terms,
      snapshot: version.snapshot,
      created_at: version.createdAt,
    });
    if (error) throw new Error(error.message);
  }
  async listRedemptions(filter?: { bookingId?: string; userId?: string; restaurantId?: string; idempotencyKey?: string }) {
    let query = this.db.from("redemptions").select("*");
    if (filter?.bookingId) query = query.eq("booking_id", filter.bookingId);
    if (filter?.userId) query = query.eq("user_id", filter.userId);
    if (filter?.restaurantId) query = query.eq("restaurant_id", filter.restaurantId);
    if (filter?.idempotencyKey) query = query.eq("idempotency_key", filter.idempotencyKey);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(redemptionFromRow);
  }
  async saveRedemption(redemption: Redemption) {
    const { error } = await this.db.from("redemptions").upsert(redemptionToRow(redemption));
    if (error) throw new Error(error.message);
  }
  async listLoyalty(userId?: string) {
    let query = this.db.from("loyalty_transactions").select("*").order("created_at", { ascending: false });
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(loyaltyFromRow);
  }
  async addLoyalty(entry: LoyaltyTransaction) {
    const { error } = await this.db.from("loyalty_transactions").insert(loyaltyToRow(entry));
    if (error) throw new Error(error.message);
  }
  async listStaff(filter?: { userId?: string; restaurantId?: string }) {
    let query = this.db.from("partner_staff").select("*");
    if (filter?.userId) query = query.eq("user_id", filter.userId);
    if (filter?.restaurantId) query = query.eq("restaurant_id", filter.restaurantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(staffFromRow);
  }
  async saveStaff(staff: PartnerStaff) {
    const { error } = await this.db.from("partner_staff").upsert(staffToRow(staff));
    if (error) throw new Error(error.message);
  }
  async listCollections(filter?: { ownerId?: string; publicOnly?: boolean }) {
    let query = this.db.from("collections").select("*");
    if (filter?.ownerId) query = query.eq("owner_id", filter.ownerId);
    if (filter?.publicOnly) query = query.eq("visibility", "public");
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(collectionFromRow);
  }
  async getCollection(id: string) {
    const { data, error } = await this.db.from("collections").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? collectionFromRow(data as Row) : null;
  }
  async saveCollection(collection: Collection) {
    const { error } = await this.db.from("collections").upsert(collectionToRow(collection));
    if (error) throw new Error(error.message);
  }
  async deleteCollection(id: string) {
    const { error } = await this.db.from("collections").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }
  async listGifts(filter?: { purchaserId?: string; code?: string }) {
    let query = this.db.from("gift_memberships").select("*");
    if (filter?.purchaserId) query = query.eq("purchaser_id", filter.purchaserId);
    if (filter?.code) query = query.ilike("code", filter.code);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(giftFromRow);
  }
  async saveGift(gift: GiftMembership) {
    const { error } = await this.db.from("gift_memberships").upsert(giftToRow(gift));
    if (error) throw new Error(error.message);
  }
  async listDisputes(filter?: { userId?: string }) {
    let query = this.db.from("disputes").select("*").order("created_at", { ascending: false });
    if (filter?.userId) query = query.eq("user_id", filter.userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(disputeFromRow);
  }
  async getDispute(id: string) {
    const { data, error } = await this.db.from("disputes").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? disputeFromRow(data as Row) : null;
  }
  async saveDispute(dispute: Dispute) {
    const { error } = await this.db.from("disputes").upsert(disputeToRow(dispute));
    if (error) throw new Error(error.message);
  }
}

export function createSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

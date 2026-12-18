import type { ScoreWeightKey } from "@dineai/config";
import type { Preferences, Restaurant } from "@dineai/types";
import type {
  AnalyticsEvent,
  AppNotification,
  AuditEntry,
  AuthToken,
  AvailabilityCacheRow,
  Booking,
  Consent,
  Database,
  FeatureFlag,
  Feedback,
  IngestionJob,
  PushToken,
  Referral,
  Collection,
  Deal,
  DealVersion,
  Dispute,
  GiftMembership,
  LoyaltyTransaction,
  PartnerStaff,
  Redemption,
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

export interface Store {
  mode: "demo" | "supabase";
  listUsers(): Promise<StoredUser[]>;
  getUser(id: string): Promise<StoredUser | null>;
  getUserByEmail(email: string): Promise<StoredUser | null>;
  getUserByReferral(code: string): Promise<StoredUser | null>;
  insertUser(user: StoredUser): Promise<void>;
  updateUser(id: string, patch: Partial<StoredUser>): Promise<StoredUser>;
  deleteUser(id: string): Promise<void>;
  saveToken(token: AuthToken): Promise<void>;
  consumeToken(token: string, kind: AuthToken["kind"]): Promise<AuthToken | null>;
  getPreferences(userId: string): Promise<Preferences | null>;
  savePreferences(preferences: Preferences): Promise<void>;
  listRestaurants(filter?: { city?: string; published?: boolean; ids?: string[]; managerUserId?: string }): Promise<Restaurant[]>;
  searchRestaurants(filter: { q?: string; city?: string; published?: boolean; category?: string; limit: number; offset: number }): Promise<{ rows: Restaurant[]; total: number }>;
  getRestaurant(id: string): Promise<Restaurant | null>;
  getRestaurantBySlug(city: string, slug: string): Promise<Restaurant | null>;
  saveRestaurant(restaurant: Restaurant): Promise<void>;
  deleteRestaurant(id: string): Promise<void>;
  listBookings(filter?: { userId?: string; restaurantId?: string; referenceCode?: string; idempotencyKey?: string }): Promise<Booking[]>;
  getBooking(id: string): Promise<Booking | null>;
  saveBooking(booking: Booking): Promise<void>;
  addEvent(event: UserEvent): Promise<void>;
  listEvents(userId?: string): Promise<UserEvent[]>;
  addSearch(search: SearchRecord): Promise<void>;
  listSearches(userId?: string): Promise<SearchRecord[]>;
  addRecommendations(rows: StoredRecommendation[]): Promise<void>;
  listRecommendations(searchId?: string): Promise<StoredRecommendation[]>;
  addReview(review: Review): Promise<void>;
  saveReview(review: Review): Promise<void>;
  deleteReview(id: string): Promise<Review | null>;
  listReviews(restaurantId?: string): Promise<Review[]>;
  addFeedback(feedback: Feedback): Promise<void>;
  listFeedback(): Promise<Feedback[]>;
  getSubscription(userId: string): Promise<Subscription | null>;
  saveSubscription(subscription: Subscription): Promise<void>;
  addReferral(referral: Referral): Promise<void>;
  listReferrals(userId: string): Promise<Referral[]>;
  addNotification(notification: AppNotification): Promise<void>;
  listNotifications(userId: string): Promise<AppNotification[]>;
  markNotificationsRead(userId: string): Promise<void>;
  savePushToken(token: PushToken): Promise<void>;
  listPushTokens(userId?: string): Promise<PushToken[]>;
  track(event: AnalyticsEvent): Promise<void>;
  listAnalytics(): Promise<AnalyticsEvent[]>;
  listFlags(): Promise<FeatureFlag[]>;
  setFlag(key: string, enabled: boolean): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
  listAudit(): Promise<AuditEntry[]>;
  addJob(job: IngestionJob): Promise<void>;
  updateJob(id: string, patch: Partial<IngestionJob>): Promise<void>;
  listJobs(): Promise<IngestionJob[]>;
  addWaitlist(entry: WaitlistEntry): Promise<void>;
  listWaitlist(): Promise<WaitlistEntry[]>;
  addConsent(consent: Consent): Promise<void>;
  getWeights(): Promise<Record<ScoreWeightKey, number>>;
  setWeights(weights: Record<ScoreWeightKey, number>): Promise<void>;
  replaceAvailability(rows: AvailabilityCacheRow[]): Promise<void>;
  snapshot(): Promise<Database>;
  // ── Restaurant contacts ───────────────────────────────────────────────────
  getRestaurantContact(restaurantId: string): Promise<RestaurantContact | null>;
  saveRestaurantContact(contact: RestaurantContact): Promise<void>;
  listRestaurantContacts(): Promise<RestaurantContact[]>;
  // ── User contact preferences ─────────────────────────────────────────────
  getContactPreferences(userId: string): Promise<UserContactPreferences | null>;
  saveContactPreferences(prefs: UserContactPreferences): Promise<void>;
  // ── Reservation requests ─────────────────────────────────────────────────
  addReservationRequest(req: ReservationRequest): Promise<void>;
  updateReservationRequest(id: string, patch: Partial<ReservationRequest>): Promise<void>;
  getReservationRequest(id: string): Promise<ReservationRequest | null>;
  listReservationRequests(filter?: { userId?: string; restaurantId?: string }): Promise<ReservationRequest[]>;
  deleteReservationRequest(id: string): Promise<void>;
  addSlotWatch(watch: SlotWatch): Promise<void>;
  updateSlotWatch(id: string, patch: Partial<SlotWatch>): Promise<void>;
  getSlotWatch(id: string): Promise<SlotWatch | null>;
  listSlotWatches(filter?: { userId?: string; restaurantId?: string }): Promise<SlotWatch[]>;
  deleteSlotWatch(id: string): Promise<void>;
  listChannelConnections(userId: string): Promise<ChannelConnection[]>;
  saveChannelConnection(row: ChannelConnection): Promise<void>;
  deleteChannelConnection(userId: string, provider: ChannelConnection["provider"]): Promise<void>;
  listDiningGroups(hostUserId?: string): Promise<DiningGroup[]>;
  getDiningGroup(id: string): Promise<DiningGroup | null>;
  getDiningGroupByToken(token: string): Promise<DiningGroup | null>;
  saveDiningGroup(group: DiningGroup): Promise<void>;
  listDiningMembers(groupId: string): Promise<DiningGroupMember[]>;
  saveDiningMember(member: DiningGroupMember): Promise<void>;
  listDeals(filter?: { restaurantId?: string }): Promise<Deal[]>;
  getDeal(id: string): Promise<Deal | null>;
  saveDeal(deal: Deal): Promise<void>;
  listDealVersions(dealId: string): Promise<DealVersion[]>;
  addDealVersion(version: DealVersion): Promise<void>;
  listRedemptions(filter?: { bookingId?: string; userId?: string; restaurantId?: string; idempotencyKey?: string }): Promise<Redemption[]>;
  saveRedemption(redemption: Redemption): Promise<void>;
  listLoyalty(userId?: string): Promise<LoyaltyTransaction[]>;
  addLoyalty(entry: LoyaltyTransaction): Promise<void>;
  listStaff(filter?: { userId?: string; restaurantId?: string }): Promise<PartnerStaff[]>;
  saveStaff(staff: PartnerStaff): Promise<void>;
  listCollections(filter?: { ownerId?: string; publicOnly?: boolean }): Promise<Collection[]>;
  getCollection(id: string): Promise<Collection | null>;
  saveCollection(collection: Collection): Promise<void>;
  deleteCollection(id: string): Promise<void>;
  listGifts(filter?: { purchaserId?: string; code?: string }): Promise<GiftMembership[]>;
  saveGift(gift: GiftMembership): Promise<void>;
  listDisputes(filter?: { userId?: string }): Promise<Dispute[]>;
  getDispute(id: string): Promise<Dispute | null>;
  saveDispute(dispute: Dispute): Promise<void>;
}

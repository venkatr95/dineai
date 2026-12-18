import type { ScoreWeightKey } from "@dineai/config";
import type {
  EventType,
  LearnedTaste,
  Preferences,
  Restaurant,
  ScoreBreakdown,
  User,
} from "@dineai/types";

export interface StoredUser extends User {
  passwordHash: string | null;
  failedLoginCount: number;
  lockedUntil: string | null;
}

export interface AuthToken {
  id: string;
  userId: string;
  kind: "verify" | "reset" | "magic";
  token: string;
  expiresAt: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  bookingProvider: "dineai" | "external";
  externalBookingId: string | null;
  partySize: number;
  date: string;
  time: string;
  reservationAt: string;
  status: "confirmed" | "cancelled" | "completed" | "handoff";
  notes: string;
  phone: string;
  reminderSent: boolean;
  referenceCode: string;
  searchId: string | null;
  createdAt: string;
  /** Table booking and a dining-deal visit are different products. */
  bookingType: "table" | "deal";
  dealId: string | null;
  dealVersion: number | null;
  /** Terms the guest accepted. Later edits to the deal do not rewrite this. */
  termsSnapshot: string | null;
  /** Same key retries return the original booking instead of a second one. */
  idempotencyKey: string | null;
}

export interface UserEvent {
  id: string;
  userId: string;
  restaurantId: string;
  eventType: EventType;
  metadata: Record<string, unknown>;
  searchId: string | null;
  createdAt: string;
}

export interface SearchRecord {
  id: string;
  userId: string | null;
  query: string;
  parsedIntent: unknown;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
}

export interface StoredRecommendation {
  id: string;
  searchId: string;
  userId: string | null;
  restaurantId: string;
  matchScore: number;
  scoreBreakdown: ScoreBreakdown;
  explanation: string;
  reasons: string[];
  tradeoffs: string[];
  position: number;
  createdAt: string;
}

export interface Review {
  id: string;
  userId: string;
  restaurantId: string;
  bookingId: string | null;
  rating: number;
  body: string;
  createdAt: string;
}

export interface Feedback {
  id: string;
  userId: string | null;
  restaurantId: string;
  searchId: string | null;
  useful: boolean;
  reason: string;
  createdAt: string;
}

export interface Subscription {
  userId: string;
  plan: "free" | "plus";
  status: "active" | "canceled" | "incomplete" | "demo";
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  renewsAt: string | null;
  updatedAt: string;
}

export interface Referral {
  id: string;
  referrerId: string;
  referredUserId: string;
  code: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  href: string | null;
  read: boolean;
  createdAt: string;
}

export interface PushToken {
  id: string;
  userId: string;
  token: string;
  platform: string;
  createdAt: string;
}

export interface AnalyticsEvent {
  id: string;
  userId: string | null;
  name: string;
  properties: Record<string, unknown>;
  createdAt: string;
}

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string | null;
  action: string;
  target: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface IngestionJob {
  id: string;
  source: string;
  status: "running" | "succeeded" | "failed";
  inserted: number;
  updated: number;
  message: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface WaitlistEntry {
  id: string;
  email: string;
  city: string;
  createdAt: string;
}

export interface Consent {
  id: string;
  userId: string | null;
  kind: "cookies" | "marketing";
  granted: boolean;
  createdAt: string;
}

export interface AvailabilityCacheRow {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  available: boolean;
  updatedAt: string;
}

export interface RestaurantContact {
  restaurantId: string;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website: string | null;
  contactSource: string;
  bookingAvailable: boolean;
  whatsappAvailable: boolean;
  emailAvailable: boolean;
  phoneAvailable: boolean;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The user's own personal reservation identity — never a company / admin address. */
export interface UserContactPreferences {
  userId: string;
  reservationName: string;
  reservationEmail: string;
  reservationPhone: string;
  defaultPartySize: number;
  defaultSpecialRequests: string;
  updatedAt: string;
}

export type ReservationChannel = 'direct_booking' | 'whatsapp' | 'email' | 'phone';
export type ReservationStatus =
  | "draft"
  | "awaiting_user_approval"
  | "ready_to_send"
  | "opened_in_channel"
  | "awaiting_confirmation"
  | "awaiting_restaurant_response"
  | "sent"
  | "confirmed"
  | "declined"
  | "expired"
  | "cancelled"
  | "failed";

export type DealStatus = "draft" | "scheduled" | "active" | "paused" | "expired" | "suspended";
export type DealType = "percent_off" | "fixed_off" | "set_menu" | "complimentary";

/** A published offer. `version` increments every time terms change. */
export interface Deal {
  id: string;
  restaurantId: string;
  title: string;
  summary: string;
  dealType: DealType;
  /** Percent (1–100) or whole euros, depending on dealType. Complimentary uses 0. */
  valueAmount: number;
  currency: string;
  minSpend: number | null;
  partySizeMin: number;
  partySizeMax: number;
  memberRequired: boolean;
  /** Empty means every day. */
  weekdays: string[];
  timeStart: string | null;
  timeEnd: string | null;
  bookingRequired: boolean;
  redemptionCap: number | null;
  status: DealStatus;
  version: number;
  terms: string;
  startsAt: string | null;
  endsAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealVersion {
  id: string;
  dealId: string;
  version: number;
  terms: string;
  snapshot: Deal;
  createdAt: string;
}

export interface Redemption {
  id: string;
  bookingId: string;
  dealId: string;
  dealVersion: number;
  userId: string;
  restaurantId: string;
  actorId: string;
  status: "succeeded" | "rejected";
  reason: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface LoyaltyTransaction {
  id: string;
  userId: string;
  source: "redemption" | "reversal" | "adjustment";
  rule: string;
  points: number;
  bookingId: string | null;
  redemptionId: string | null;
  reversalOf: string | null;
  note: string;
  actorId: string | null;
  createdAt: string;
}

export interface PartnerStaff {
  id: string;
  userId: string;
  restaurantId: string;
  role: "manager" | "staff";
  active: boolean;
  createdAt: string;
}

export interface Collection {
  id: string;
  ownerId: string;
  title: string;
  visibility: "private" | "public";
  restaurantIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GiftMembership {
  id: string;
  purchaserId: string;
  code: string;
  months: number;
  status: "pending_payment" | "available" | "redeemed" | "revoked";
  redeemedBy: string | null;
  createdAt: string;
  redeemedAt: string | null;
}

export interface Dispute {
  id: string;
  userId: string | null;
  bookingId: string | null;
  redemptionId: string | null;
  kind: "booking" | "redemption" | "payment" | "membership";
  reason: string;
  status: "open" | "resolved" | "rejected";
  resolution: string;
  actorId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationRequest {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  channel: ReservationChannel;
  recipient: string;
  message: string;
  subject: string;
  requestedDate: string | null;
  requestedTime: string | null;
  partySize: number | null;
  specialRequests: string;
  /** The concierge search this attempt came from, when the guest had one. */
  searchId: string | null;
  status: ReservationStatus;
  externalReference: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChannelProvider = "gmail" | "outlook" | "whatsapp";

/** A mailbox or WhatsApp Business number the guest authorized. Tokens never leave the server. */
export interface ChannelConnection {
  id: string;
  userId: string;
  provider: ChannelProvider;
  accountLabel: string;
  status: "connected" | "revoked";
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DiningGroup {
  id: string;
  hostUserId: string;
  title: string;
  city: string;
  date: string | null;
  time: string | null;
  partySize: number;
  occasion: string;
  shareToken: string;
  status: "open" | "closed";
  createdAt: string;
  updatedAt: string;
}

export interface DiningGroupMember {
  id: string;
  groupId: string;
  userId: string | null;
  displayName: string;
  dietary: string[];
  budgetMax: number | null;
  neighborhood: string | null;
  cuisines: string[];
  atmospheres: string[];
  voteRestaurantId: string | null;
  createdAt: string;
}

/** A guest is waiting for one specific time. Nothing is held until they book. */
export interface SlotWatch {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  time: string;
  partySize: number;
  occasion: string;
  searchId: string | null;
  status: "watching" | "opened" | "cancelled" | "expired";
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  users: StoredUser[];
  tokens: AuthToken[];
  preferences: Preferences[];
  restaurants: Restaurant[];
  bookings: Booking[];
  events: UserEvent[];
  searches: SearchRecord[];
  recommendations: StoredRecommendation[];
  reviews: Review[];
  feedback: Feedback[];
  subscriptions: Subscription[];
  referrals: Referral[];
  notifications: AppNotification[];
  pushTokens: PushToken[];
  analytics: AnalyticsEvent[];
  flags: FeatureFlag[];
  audit: AuditEntry[];
  jobs: IngestionJob[];
  waitlist: WaitlistEntry[];
  consents: Consent[];
  availability: AvailabilityCacheRow[];
  weights: Record<ScoreWeightKey, number>;
  restaurantContacts: RestaurantContact[];
  userContactPreferences: UserContactPreferences[];
  reservationRequests: ReservationRequest[];
  slotWatches: SlotWatch[];
  channelConnections: ChannelConnection[];
  diningGroups: DiningGroup[];
  diningGroupMembers: DiningGroupMember[];
  deals: Deal[];
  dealVersions: DealVersion[];
  redemptions: Redemption[];
  loyalty: LoyaltyTransaction[];
  staff: PartnerStaff[];
  collections: Collection[];
  gifts: GiftMembership[];
  disputes: Dispute[];
}

export interface Actor {
  id: string;
  role: User["role"];
  emailVerified: boolean;
}

export const emptyLearned = (): LearnedTaste => ({
  cuisines: {},
  atmospheres: {},
  neighborhoods: {},
  priceMin: null,
  priceMax: null,
  averageSpend: null,
  sampleSize: 0,
});

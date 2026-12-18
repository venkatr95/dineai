import type { Preferences, Restaurant, ScoreBreakdown } from "@dineai/types";
import { emptyTaste } from "@dineai/types";
import type {
  AnalyticsEvent,
  AppNotification,
  AuditEntry,
  AuthToken,
  Booking,
  Collection,
  Consent,
  Deal,
  DealVersion,
  Dispute,
  GiftMembership,
  LoyaltyTransaction,
  PartnerStaff,
  Redemption,
  FeatureFlag,
  Feedback,
  IngestionJob,
  PushToken,
  Referral,
  ChannelConnection,
  DiningGroup,
  DiningGroupMember,
  ReservationRequest,
  RestaurantContact,
  SlotWatch,
  Review,
  SearchRecord,
  StoredRecommendation,
  StoredUser,
  Subscription,
  UserContactPreferences,
  UserEvent,
  WaitlistEntry,
} from "../domain";

type Row = Record<string, unknown>;

const s = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
const n = (value: unknown, fallback = 0): number => (typeof value === "number" ? value : fallback);
const b = (value: unknown, fallback = false): boolean => (typeof value === "boolean" ? value : fallback);
const nullable = (value: unknown): string | null => (typeof value === "string" ? value : null);
const arr = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export function userFromRow(row: Row): StoredUser {
  return {
    id: s(row.id),
    email: s(row.email),
    fullName: s(row.full_name),
    avatarUrl: nullable(row.avatar_url),
    city: s(row.city, "Munich"),
    role: (s(row.role, "user") as StoredUser["role"]) || "user",
    emailVerified: b(row.email_verified),
    onboardingCompleted: b(row.onboarding_completed),
    referralCode: s(row.referral_code),
    referredBy: nullable(row.referred_by),
    plusCreditMonths: n(row.plus_credit_months),
    notificationEmail: b(row.notification_email, true),
    notificationPush: b(row.notification_push, true),
    marketingConsent: b(row.marketing_consent),
    plan: s(row.plan, "free") === "plus" ? "plus" : "free",
    planRenewsAt: nullable(row.plan_renews_at),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
    passwordHash: null,
    failedLoginCount: n(row.failed_login_count),
    lockedUntil: nullable(row.locked_until),
  };
}

export function userToRow(user: Partial<StoredUser> & { id: string }): Row {
  const row: Row = { id: user.id };
  if (user.email !== undefined) row.email = user.email;
  if (user.fullName !== undefined) row.full_name = user.fullName;
  if (user.avatarUrl !== undefined) row.avatar_url = user.avatarUrl;
  if (user.city !== undefined) row.city = user.city;
  if (user.role !== undefined) row.role = user.role;
  if (user.emailVerified !== undefined) row.email_verified = user.emailVerified;
  if (user.onboardingCompleted !== undefined) row.onboarding_completed = user.onboardingCompleted;
  if (user.referralCode !== undefined) row.referral_code = user.referralCode;
  if (user.referredBy !== undefined) row.referred_by = user.referredBy;
  if (user.plusCreditMonths !== undefined) row.plus_credit_months = user.plusCreditMonths;
  if (user.notificationEmail !== undefined) row.notification_email = user.notificationEmail;
  if (user.notificationPush !== undefined) row.notification_push = user.notificationPush;
  if (user.marketingConsent !== undefined) row.marketing_consent = user.marketingConsent;
  if (user.plan !== undefined) row.plan = user.plan;
  if (user.planRenewsAt !== undefined) row.plan_renews_at = user.planRenewsAt;
  if (user.failedLoginCount !== undefined) row.failed_login_count = user.failedLoginCount;
  if (user.lockedUntil !== undefined) row.locked_until = user.lockedUntil;
  if (user.updatedAt !== undefined) row.updated_at = user.updatedAt;
  return row;
}

export function preferencesFromRow(row: Row): Preferences {
  const learned = obj(row.learned);
  return {
    userId: s(row.user_id),
    budgetMin: row.budget_min == null ? null : n(row.budget_min),
    budgetMax: row.budget_max == null ? null : n(row.budget_max),
    preferredCuisines: arr(row.preferred_cuisines),
    dislikedCuisines: arr(row.disliked_cuisines),
    preferredAtmospheres: arr(row.preferred_atmospheres),
    dietaryRequirements: arr(row.dietary_requirements),
    noisePreference: (nullable(row.noise_preference) as Preferences["noisePreference"]) ?? null,
    distancePreferenceKm: row.distance_preference_km == null ? null : n(row.distance_preference_km),
    learned: {
      cuisines: (learned.cuisines as Record<string, number>) ?? {},
      atmospheres: (learned.atmospheres as Record<string, number>) ?? {},
      neighborhoods: (learned.neighborhoods as Record<string, number>) ?? {},
      priceMin: (learned.priceMin as number | null) ?? null,
      priceMax: (learned.priceMax as number | null) ?? null,
      averageSpend: (learned.averageSpend as number | null) ?? null,
      sampleSize: (learned.sampleSize as number) ?? 0,
    },
    updatedAt: s(row.updated_at),
  };
}

export function preferencesToRow(preferences: Preferences): Row {
  return {
    user_id: preferences.userId,
    budget_min: preferences.budgetMin,
    budget_max: preferences.budgetMax,
    preferred_cuisines: preferences.preferredCuisines,
    disliked_cuisines: preferences.dislikedCuisines,
    preferred_atmospheres: preferences.preferredAtmospheres,
    dietary_requirements: preferences.dietaryRequirements,
    noise_preference: preferences.noisePreference,
    distance_preference_km: preferences.distancePreferenceKm,
    learned: preferences.learned ?? emptyTaste(),
    updated_at: preferences.updatedAt,
  };
}

export function restaurantFromRow(row: Row): Restaurant {
  return {
    id: s(row.id),
    slug: s(row.slug),
    externalId: nullable(row.external_id),
    name: s(row.name),
    description: s(row.description),
    latitude: n(row.latitude),
    longitude: n(row.longitude),
    address: s(row.address),
    city: s(row.city),
    neighborhood: s(row.neighborhood),
    priceLevel: n(row.price_level, 2) as Restaurant["priceLevel"],
    typicalSpendMin: n(row.typical_spend_min),
    typicalSpendMax: n(row.typical_spend_max),
    cuisines: arr(row.cuisines),
    features: arr(row.features),
    atmospheres: arr(row.atmospheres),
    dietary: arr(row.dietary),
    rating: n(row.rating),
    reviewCount: n(row.review_count),
    openingHours: row.opening_hours as Restaurant["openingHours"],
    photos: (row.photos as Restaurant["photos"]) ?? [],
    menuHighlights: arr(row.menu_highlights),
    bookingProvider: s(row.booking_provider, "dineai") === "external" ? "external" : "dineai",
    bookingUrl: nullable(row.booking_url),
    phone: nullable(row.phone),
    website: nullable(row.website),
    published: b(row.published, true),
    dataSource: s(row.data_source, "supabase"),
    managerUserId: nullable(row.manager_user_id),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function restaurantToRow(restaurant: Restaurant): Row {
  return {
    id: restaurant.id,
    slug: restaurant.slug,
    external_id: restaurant.externalId,
    name: restaurant.name,
    description: restaurant.description,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    address: restaurant.address,
    city: restaurant.city,
    neighborhood: restaurant.neighborhood,
    price_level: restaurant.priceLevel,
    typical_spend_min: restaurant.typicalSpendMin,
    typical_spend_max: restaurant.typicalSpendMax,
    cuisines: restaurant.cuisines,
    features: restaurant.features,
    atmospheres: restaurant.atmospheres,
    dietary: restaurant.dietary,
    rating: restaurant.rating,
    review_count: restaurant.reviewCount,
    opening_hours: restaurant.openingHours,
    photos: restaurant.photos,
    menu_highlights: restaurant.menuHighlights,
    booking_provider: restaurant.bookingProvider,
    booking_url: restaurant.bookingUrl,
    phone: restaurant.phone,
    website: restaurant.website,
    published: restaurant.published,
    data_source: restaurant.dataSource,
    manager_user_id: restaurant.managerUserId,
    created_at: restaurant.createdAt,
    updated_at: restaurant.updatedAt,
  };
}

export function bookingFromRow(row: Row): Booking {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    restaurantName: s(row.restaurant_name),
    bookingProvider: s(row.booking_provider) === "external" ? "external" : "dineai",
    externalBookingId: nullable(row.external_booking_id),
    partySize: n(row.party_size, 2),
    date: s(row.date).slice(0, 10),
    time: s(row.time).slice(0, 5),
    reservationAt: s(row.reservation_at),
    status: s(row.status, "confirmed") as Booking["status"],
    notes: s(row.notes),
    phone: s(row.phone),
    reminderSent: b(row.reminder_sent),
    referenceCode: s(row.reference_code),
    searchId: nullable(row.search_id),
    createdAt: s(row.created_at),
    bookingType: s(row.booking_type) === "deal" ? "deal" : "table",
    dealId: nullable(row.deal_id),
    dealVersion: row.deal_version == null ? null : n(row.deal_version),
    termsSnapshot: nullable(row.terms_snapshot),
    idempotencyKey: nullable(row.idempotency_key),
  };
}

export function bookingToRow(booking: Booking): Row {
  return {
    id: booking.id,
    user_id: booking.userId,
    restaurant_id: booking.restaurantId,
    restaurant_name: booking.restaurantName,
    booking_provider: booking.bookingProvider,
    external_booking_id: booking.externalBookingId,
    party_size: booking.partySize,
    date: booking.date,
    time: booking.time,
    reservation_at: booking.reservationAt,
    status: booking.status,
    notes: booking.notes,
    phone: booking.phone,
    reminder_sent: booking.reminderSent,
    reference_code: booking.referenceCode,
    search_id: booking.searchId,
    created_at: booking.createdAt,
    booking_type: booking.bookingType ?? "table",
    deal_id: booking.dealId ?? null,
    deal_version: booking.dealVersion ?? null,
    terms_snapshot: booking.termsSnapshot ?? null,
    idempotency_key: booking.idempotencyKey ?? null,
  };
}

export function eventFromRow(row: Row): UserEvent {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    eventType: s(row.event_type) as UserEvent["eventType"],
    metadata: obj(row.metadata),
    searchId: nullable(row.search_id),
    createdAt: s(row.created_at),
  };
}

export function searchFromRow(row: Row): SearchRecord {
  return {
    id: s(row.id),
    userId: nullable(row.user_id),
    query: s(row.query),
    parsedIntent: row.parsed_intent ?? {},
    latitude: row.latitude == null ? null : n(row.latitude),
    longitude: row.longitude == null ? null : n(row.longitude),
    createdAt: s(row.created_at),
  };
}

export function recommendationFromRow(row: Row): StoredRecommendation {
  return {
    id: s(row.id),
    searchId: s(row.search_id),
    userId: nullable(row.user_id),
    restaurantId: s(row.restaurant_id),
    matchScore: n(row.match_score),
    scoreBreakdown: (row.score_breakdown as ScoreBreakdown) ?? {
      intent: 0,
      personal: 0,
      cuisine: 0,
      price: 0,
      atmosphere: 0,
      distance: 0,
      availability: 0,
    },
    explanation: s(row.explanation),
    reasons: arr(row.reasons),
    tradeoffs: arr(row.tradeoffs),
    position: n(row.position),
    createdAt: s(row.created_at),
  };
}

export function reviewFromRow(row: Row): Review {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    bookingId: nullable(row.booking_id),
    rating: n(row.rating),
    body: s(row.body),
    createdAt: s(row.created_at),
  };
}

export function feedbackFromRow(row: Row): Feedback {
  return {
    id: s(row.id),
    userId: nullable(row.user_id),
    restaurantId: s(row.restaurant_id),
    searchId: nullable(row.search_id),
    useful: b(row.useful),
    reason: s(row.reason),
    createdAt: s(row.created_at),
  };
}

export function subscriptionFromRow(row: Row): Subscription {
  return {
    userId: s(row.user_id),
    plan: s(row.plan) === "plus" ? "plus" : "free",
    status: s(row.status, "active") as Subscription["status"],
    stripeCustomerId: nullable(row.stripe_customer_id),
    stripeSubscriptionId: nullable(row.stripe_subscription_id),
    renewsAt: nullable(row.renews_at),
    updatedAt: s(row.updated_at),
  };
}

export function tokenFromRow(row: Row): AuthToken {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    kind: s(row.kind) as AuthToken["kind"],
    token: s(row.token),
    expiresAt: s(row.expires_at),
    createdAt: s(row.created_at),
  };
}

export function notificationFromRow(row: Row): AppNotification {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    title: s(row.title),
    body: s(row.body),
    href: nullable(row.href),
    read: b(row.read),
    createdAt: s(row.created_at),
  };
}

export function pushFromRow(row: Row): PushToken {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    token: s(row.token),
    platform: s(row.platform),
    createdAt: s(row.created_at),
  };
}

export function analyticsFromRow(row: Row): AnalyticsEvent {
  return {
    id: s(row.id),
    userId: nullable(row.user_id),
    name: s(row.name),
    properties: obj(row.properties),
    createdAt: s(row.created_at),
  };
}

export function flagFromRow(row: Row): FeatureFlag {
  return {
    key: s(row.key),
    enabled: b(row.enabled),
    description: s(row.description),
    updatedAt: s(row.updated_at),
  };
}

export function auditFromRow(row: Row): AuditEntry {
  return {
    id: s(row.id),
    actorId: nullable(row.actor_id),
    action: s(row.action),
    target: s(row.target),
    metadata: obj(row.metadata),
    createdAt: s(row.created_at),
  };
}

export function jobFromRow(row: Row): IngestionJob {
  return {
    id: s(row.id),
    source: s(row.source),
    status: s(row.status, "running") as IngestionJob["status"],
    inserted: n(row.inserted),
    updated: n(row.updated),
    message: s(row.message),
    createdAt: s(row.created_at),
    finishedAt: nullable(row.finished_at),
  };
}

export function referralFromRow(row: Row): Referral {
  return {
    id: s(row.id),
    referrerId: s(row.referrer_id),
    referredUserId: s(row.referred_user_id),
    code: s(row.code),
    createdAt: s(row.created_at),
  };
}

export function waitlistFromRow(row: Row): WaitlistEntry {
  return { id: s(row.id), email: s(row.email), city: s(row.city), createdAt: s(row.created_at) };
}

export function consentFromRow(row: Row): Consent {
  return {
    id: s(row.id),
    userId: nullable(row.user_id),
    kind: s(row.kind) === "marketing" ? "marketing" : "cookies",
    granted: b(row.granted),
    createdAt: s(row.created_at),
  };
}

export function restaurantContactFromRow(row: Row): RestaurantContact {
  return {
    restaurantId: s(row.restaurant_id),
    phone: nullable(row.phone),
    whatsappNumber: nullable(row.whatsapp_number),
    email: nullable(row.email),
    website: nullable(row.website),
    contactSource: s(row.contact_source, 'manual'),
    bookingAvailable: b(row.booking_available),
    whatsappAvailable: b(row.whatsapp_available),
    emailAvailable: b(row.email_available),
    phoneAvailable: b(row.phone_available),
    verifiedAt: nullable(row.verified_at),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function restaurantContactToRow(c: RestaurantContact): Row {
  return {
    restaurant_id: c.restaurantId,
    phone: c.phone,
    whatsapp_number: c.whatsappNumber,
    email: c.email,
    website: c.website,
    contact_source: c.contactSource,
    booking_available: c.bookingAvailable,
    whatsapp_available: c.whatsappAvailable,
    email_available: c.emailAvailable,
    phone_available: c.phoneAvailable,
    verified_at: c.verifiedAt,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  };
}

export function contactPrefsFromRow(row: Row): UserContactPreferences {
  return {
    userId: s(row.user_id),
    reservationName: s(row.reservation_name),
    reservationEmail: s(row.reservation_email),
    reservationPhone: s(row.reservation_phone),
    defaultPartySize: n(row.default_party_size, 2),
    defaultSpecialRequests: s(row.default_special_requests),
    updatedAt: s(row.updated_at),
  };
}

export function contactPrefsToRow(p: UserContactPreferences): Row {
  return {
    user_id: p.userId,
    reservation_name: p.reservationName,
    reservation_email: p.reservationEmail,
    reservation_phone: p.reservationPhone,
    default_party_size: p.defaultPartySize,
    default_special_requests: p.defaultSpecialRequests,
    updated_at: p.updatedAt,
  };
}

export function reservationRequestFromRow(row: Row): ReservationRequest {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    restaurantName: s(row.restaurant_name),
    channel: s(row.channel) as ReservationRequest['channel'],
    recipient: s(row.recipient),
    message: s(row.message),
    subject: s(row.subject),
    requestedDate: nullable(row.requested_date),
    requestedTime: nullable(row.requested_time),
    partySize: row.party_size == null ? null : n(row.party_size),
    specialRequests: s(row.special_requests),
    searchId: nullable(row.search_id),
    status: s(row.status, 'draft') as ReservationRequest['status'],
    externalReference: nullable(row.external_reference),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function reservationRequestToRow(r: ReservationRequest): Row {
  return {
    id: r.id,
    user_id: r.userId,
    restaurant_id: r.restaurantId,
    restaurant_name: r.restaurantName,
    channel: r.channel,
    recipient: r.recipient,
    message: r.message,
    subject: r.subject,
    requested_date: r.requestedDate,
    requested_time: r.requestedTime,
    party_size: r.partySize,
    special_requests: r.specialRequests,
    search_id: r.searchId ?? null,
    status: r.status,
    external_reference: r.externalReference,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

export function slotWatchFromRow(row: Row): SlotWatch {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    restaurantName: s(row.restaurant_name),
    date: s(row.visit_date).slice(0, 10),
    time: s(row.visit_time),
    partySize: n(row.party_size, 2),
    occasion: s(row.occasion),
    searchId: nullable(row.search_id),
    status: s(row.status, "watching") as SlotWatch["status"],
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function slotWatchToRow(watch: SlotWatch): Row {
  return {
    id: watch.id,
    user_id: watch.userId,
    restaurant_id: watch.restaurantId,
    restaurant_name: watch.restaurantName,
    visit_date: watch.date,
    visit_time: watch.time,
    party_size: watch.partySize,
    occasion: watch.occasion,
    search_id: watch.searchId,
    status: watch.status,
    created_at: watch.createdAt,
    updated_at: watch.updatedAt,
  };
}

export function channelConnectionFromRow(row: Row): ChannelConnection {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    provider: s(row.provider) as ChannelConnection["provider"],
    accountLabel: s(row.account_label),
    status: s(row.status, "connected") as ChannelConnection["status"],
    accessToken: s(row.access_token),
    refreshToken: s(row.refresh_token),
    expiresAt: nullable(row.expires_at),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function channelConnectionToRow(row: ChannelConnection): Row {
  return {
    id: row.id,
    user_id: row.userId,
    provider: row.provider,
    account_label: row.accountLabel,
    status: row.status,
    access_token: row.accessToken,
    refresh_token: row.refreshToken,
    expires_at: row.expiresAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function diningGroupFromRow(row: Row): DiningGroup {
  return {
    id: s(row.id),
    hostUserId: s(row.host_user_id),
    title: s(row.title),
    city: s(row.city),
    date: nullable(row.visit_date)?.slice(0, 10) ?? null,
    time: nullable(row.visit_time),
    partySize: n(row.party_size, 2),
    occasion: s(row.occasion),
    shareToken: s(row.share_token),
    status: s(row.status, "open") as DiningGroup["status"],
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function diningGroupToRow(row: DiningGroup): Row {
  return {
    id: row.id,
    host_user_id: row.hostUserId,
    title: row.title,
    city: row.city,
    visit_date: row.date,
    visit_time: row.time,
    party_size: row.partySize,
    occasion: row.occasion,
    share_token: row.shareToken,
    status: row.status,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function diningMemberFromRow(row: Row): DiningGroupMember {
  return {
    id: s(row.id),
    groupId: s(row.group_id),
    userId: nullable(row.user_id),
    displayName: s(row.display_name),
    dietary: arr(row.dietary),
    budgetMax: row.budget_max == null ? null : n(row.budget_max, 0),
    neighborhood: nullable(row.neighborhood),
    cuisines: arr(row.cuisines),
    atmospheres: arr(row.atmospheres),
    voteRestaurantId: nullable(row.vote_restaurant_id),
    createdAt: s(row.created_at),
  };
}

export function diningMemberToRow(row: DiningGroupMember): Row {
  return {
    id: row.id,
    group_id: row.groupId,
    user_id: row.userId,
    display_name: row.displayName,
    dietary: row.dietary,
    budget_max: row.budgetMax,
    neighborhood: row.neighborhood,
    cuisines: row.cuisines,
    atmospheres: row.atmospheres,
    vote_restaurant_id: row.voteRestaurantId,
    created_at: row.createdAt,
  };
}

export function dealFromRow(row: Row): Deal {
  return {
    id: s(row.id),
    restaurantId: s(row.restaurant_id),
    title: s(row.title),
    summary: s(row.summary),
    dealType: s(row.deal_type, "percent_off") as Deal["dealType"],
    valueAmount: n(row.value_amount),
    currency: s(row.currency, "EUR"),
    minSpend: row.min_spend == null ? null : n(row.min_spend),
    partySizeMin: n(row.party_size_min, 1),
    partySizeMax: n(row.party_size_max, 20),
    memberRequired: b(row.member_required),
    weekdays: arr(row.weekdays),
    timeStart: nullable(row.time_start),
    timeEnd: nullable(row.time_end),
    bookingRequired: row.booking_required == null ? true : b(row.booking_required),
    redemptionCap: row.redemption_cap == null ? null : n(row.redemption_cap),
    status: s(row.status, "draft") as Deal["status"],
    version: n(row.version, 1),
    terms: s(row.terms),
    startsAt: nullable(row.starts_at),
    endsAt: nullable(row.ends_at),
    createdBy: nullable(row.created_by),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function dealToRow(deal: Deal): Row {
  return {
    id: deal.id,
    restaurant_id: deal.restaurantId,
    title: deal.title,
    summary: deal.summary,
    deal_type: deal.dealType,
    value_amount: deal.valueAmount,
    currency: deal.currency,
    min_spend: deal.minSpend,
    party_size_min: deal.partySizeMin,
    party_size_max: deal.partySizeMax,
    member_required: deal.memberRequired,
    weekdays: deal.weekdays,
    time_start: deal.timeStart,
    time_end: deal.timeEnd,
    booking_required: deal.bookingRequired,
    redemption_cap: deal.redemptionCap,
    status: deal.status,
    version: deal.version,
    terms: deal.terms,
    starts_at: deal.startsAt,
    ends_at: deal.endsAt,
    created_by: deal.createdBy,
    created_at: deal.createdAt,
    updated_at: deal.updatedAt,
  };
}

export function dealVersionFromRow(row: Row): DealVersion {
  const snapshot = (row.snapshot ?? {}) as Deal;
  return {
    id: s(row.id),
    dealId: s(row.deal_id),
    version: n(row.version, 1),
    terms: s(row.terms),
    snapshot,
    createdAt: s(row.created_at),
  };
}

export function redemptionFromRow(row: Row): Redemption {
  return {
    id: s(row.id),
    bookingId: s(row.booking_id),
    dealId: s(row.deal_id),
    dealVersion: n(row.deal_version, 1),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    actorId: s(row.actor_id),
    status: s(row.status) === "rejected" ? "rejected" : "succeeded",
    reason: s(row.reason),
    idempotencyKey: s(row.idempotency_key),
    createdAt: s(row.created_at),
  };
}

export function redemptionToRow(row: Redemption): Row {
  return {
    id: row.id,
    booking_id: row.bookingId,
    deal_id: row.dealId,
    deal_version: row.dealVersion,
    user_id: row.userId,
    restaurant_id: row.restaurantId,
    actor_id: row.actorId,
    status: row.status,
    reason: row.reason,
    idempotency_key: row.idempotencyKey,
    created_at: row.createdAt,
  };
}

export function loyaltyFromRow(row: Row): LoyaltyTransaction {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    source: s(row.source, "adjustment") as LoyaltyTransaction["source"],
    rule: s(row.rule),
    points: n(row.points),
    bookingId: nullable(row.booking_id),
    redemptionId: nullable(row.redemption_id),
    reversalOf: nullable(row.reversal_of),
    note: s(row.note),
    actorId: nullable(row.actor_id),
    createdAt: s(row.created_at),
  };
}

export function loyaltyToRow(row: LoyaltyTransaction): Row {
  return {
    id: row.id,
    user_id: row.userId,
    source: row.source,
    rule: row.rule,
    points: row.points,
    booking_id: row.bookingId,
    redemption_id: row.redemptionId,
    reversal_of: row.reversalOf,
    note: row.note,
    actor_id: row.actorId,
    created_at: row.createdAt,
  };
}

export function staffFromRow(row: Row): PartnerStaff {
  return {
    id: s(row.id),
    userId: s(row.user_id),
    restaurantId: s(row.restaurant_id),
    role: s(row.role) === "manager" ? "manager" : "staff",
    active: b(row.active),
    createdAt: s(row.created_at),
  };
}

export function staffToRow(row: PartnerStaff): Row {
  return {
    id: row.id,
    user_id: row.userId,
    restaurant_id: row.restaurantId,
    role: row.role,
    active: row.active,
    created_at: row.createdAt,
  };
}

export function collectionFromRow(row: Row): Collection {
  return {
    id: s(row.id),
    ownerId: s(row.owner_id),
    title: s(row.title),
    visibility: s(row.visibility) === "public" ? "public" : "private",
    restaurantIds: arr(row.restaurant_ids),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function collectionToRow(row: Collection): Row {
  return {
    id: row.id,
    owner_id: row.ownerId,
    title: row.title,
    visibility: row.visibility,
    restaurant_ids: row.restaurantIds,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function giftFromRow(row: Row): GiftMembership {
  const status = s(row.status, "pending_payment");
  return {
    id: s(row.id),
    purchaserId: s(row.purchaser_id),
    code: s(row.code),
    months: n(row.months, 1),
    status: (["pending_payment", "available", "redeemed", "revoked"].includes(status) ? status : "pending_payment") as GiftMembership["status"],
    redeemedBy: nullable(row.redeemed_by),
    createdAt: s(row.created_at),
    redeemedAt: nullable(row.redeemed_at),
  };
}

export function giftToRow(row: GiftMembership): Row {
  return {
    id: row.id,
    purchaser_id: row.purchaserId,
    code: row.code,
    months: row.months,
    status: row.status,
    redeemed_by: row.redeemedBy,
    created_at: row.createdAt,
    redeemed_at: row.redeemedAt,
  };
}

export function disputeFromRow(row: Row): Dispute {
  return {
    id: s(row.id),
    userId: nullable(row.user_id),
    bookingId: nullable(row.booking_id),
    redemptionId: nullable(row.redemption_id),
    kind: s(row.kind, "booking") as Dispute["kind"],
    reason: s(row.reason),
    status: s(row.status, "open") as Dispute["status"],
    resolution: s(row.resolution),
    actorId: nullable(row.actor_id),
    createdAt: s(row.created_at),
    updatedAt: s(row.updated_at),
  };
}

export function disputeToRow(row: Dispute): Row {
  return {
    id: row.id,
    user_id: row.userId,
    booking_id: row.bookingId,
    redemption_id: row.redemptionId,
    kind: row.kind,
    reason: row.reason,
    status: row.status,
    resolution: row.resolution,
    actor_id: row.actorId,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

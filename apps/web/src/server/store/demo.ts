import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { FEATURE_FLAGS, SCORE_WEIGHTS, placeCategory, type ScoreWeightKey } from "@dineai/config";
import { getSeedRestaurants } from "@dineai/catalog";
import { CATALOG_STAMP } from "../food-city";
import { loadMunichPlaces } from "../munich-places";
import { referralCode } from "@dineai/utils";
import type { Preferences, Restaurant } from "@dineai/types";
import { emptyTaste } from "@dineai/types";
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
  FeatureFlag,
  Feedback,
  GiftMembership,
  IngestionJob,
  LoyaltyTransaction,
  PartnerStaff,
  PushToken,
  Redemption,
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
import { hashPassword, verifyPassword } from "../password";
import type { Store } from "./types";

function emptyDb(): Database {
  const now = new Date().toISOString();
  return {
    users: [],
    tokens: [],
    preferences: [],
    restaurants: getSeedRestaurants(),
    bookings: [],
    events: [],
    searches: [],
    recommendations: [],
    reviews: [],
    feedback: [],
    subscriptions: [],
    referrals: [],
    notifications: [],
    pushTokens: [],
    analytics: [],
    flags: FEATURE_FLAGS.map((flag) => ({ ...flag, updatedAt: now })),
    audit: [],
    jobs: [],
    waitlist: [],
    consents: [],
    availability: [],
    weights: { ...SCORE_WEIGHTS },
    restaurantContacts: [],
    userContactPreferences: [],
    reservationRequests: [],
    slotWatches: [],
    channelConnections: [],
    diningGroups: [],
    diningGroupMembers: [],
    deals: seedDeals(now),
    dealVersions: [],
    redemptions: [],
    loyalty: [],
    staff: [],
    collections: [],
    gifts: [],
    disputes: [],
  };
}

function seedDeals(now: string): Deal[] {
  const base = {
    currency: "EUR",
    minSpend: null,
    bookingRequired: true,
    redemptionCap: null,
    status: "active" as const,
    version: 1,
    startsAt: null,
    endsAt: null,
    createdBy: null,
    createdAt: now,
    updatedAt: now,
    timeStart: "18:00",
    timeEnd: "22:30",
  };
  return [
    {
      ...base,
      id: "22222222-2222-4222-8222-000000000001",
      restaurantId: "11111111-1111-4111-8111-000000000001",
      title: "Member evening, Tuesday to Thursday",
      summary: "20% off food for Plus members. Drinks are full price. One redemption per booking.",
      dealType: "percent_off",
      valueAmount: 20,
      partySizeMin: 1,
      partySizeMax: 2,
      memberRequired: true,
      weekdays: ["tue", "wed", "thu"],
      terms: "Plus membership required. Valid Tuesday, Wednesday, and Thursday from 18:00 to 22:30 for parties of 1–2. 20% off food only. Minimum spend is not required. Book through DineAI, then show the booking reference to staff. One successful redemption per booking. A paused offer can still be redeemed on a booking that was already confirmed. A suspended offer cannot.",
    },
    {
      ...base,
      id: "22222222-2222-4222-8222-000000000002",
      restaurantId: "11111111-1111-4111-8111-000000000002",
      title: "Member welcome at the counter",
      summary: "A complimentary welcome bite for Plus members seated at the omakase counter.",
      dealType: "complimentary",
      valueAmount: 0,
      partySizeMin: 1,
      partySizeMax: 2,
      memberRequired: true,
      weekdays: [],
      terms: "Plus membership required. Valid any open evening from 18:00 to 22:30 for parties of 1–2. The welcome bite is complimentary and is not a discount on the omakase. Book through DineAI and show the booking reference. One successful redemption per booking.",
    },
  ];
}

function seedAdmin(db: Database): void {
  if (db.users.some((user) => user.role === "admin")) return;
  const now = new Date().toISOString();
  const id = "00000000-0000-4000-8000-000000000001";
  const email = (process.env.DEMO_ADMIN_EMAIL || "admin@dineai.app").toLowerCase();
  const password = process.env.DEMO_ADMIN_PASSWORD || "DineAI-Admin-2026";
  db.users.push({
    id,
    email,
    fullName: "DineAI Admin",
    avatarUrl: null,
    city: "Munich",
    role: "admin",
    emailVerified: true,
    onboardingCompleted: true,
    referralCode: "DINEADMIN",
    referredBy: null,
    plusCreditMonths: 0,
    notificationEmail: true,
    notificationPush: false,
    marketingConsent: false,
    plan: "plus",
    planRenewsAt: null,
    createdAt: now,
    updatedAt: now,
    passwordHash: hashPassword(password),
    failedLoginCount: 0,
    lockedUntil: null,
  });
  db.preferences.push({
    userId: id,
    budgetMin: 40,
    budgetMax: 90,
    preferredCuisines: ["french", "japanese"],
    dislikedCuisines: [],
    preferredAtmospheres: ["quiet", "elegant"],
    dietaryRequirements: [],
    noisePreference: "quiet",
    distancePreferenceKm: null,
    learned: emptyTaste(),
    updatedAt: now,
  });
  db.subscriptions.push({
    userId: id,
    plan: "plus",
    status: "demo",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    renewsAt: null,
    updatedAt: now,
  });
}

const POLICY_TAGS = ["reservation-not-required", "reservation-optional"] as const;

/** Replace the fictional seed book with München rows from the live places file. */
function installMunichCatalog(db: Database, live: Restaurant[]): boolean {
  const kept = db.restaurants.filter(
    (row) => row.dataSource === "admin" || (row.dataSource === "food-places" && row.updatedAt !== CATALOG_STAMP),
  );
  const keptIds = new Set(kept.map((row) => row.id));
  const next = [...kept, ...live.filter((row) => !keptIds.has(row.id))];
  const signature = (rows: Restaurant[]) =>
    rows
      .map((row) => `${row.id}|${row.name}|${row.address}|${row.rating}|${row.reviewCount}`)
      .sort()
      .join("\n");
  if (signature(db.restaurants) === signature(next)) return false;
  const ids = new Set(next.map((row) => row.id));
  db.restaurants = next;
  db.bookings = db.bookings.filter((row) => ids.has(row.restaurantId));
  db.events = db.events.filter((row) => ids.has(row.restaurantId));
  db.recommendations = db.recommendations.filter((row) => ids.has(row.restaurantId));
  db.reviews = db.reviews.filter((row) => ids.has(row.restaurantId));
  db.feedback = db.feedback.filter((row) => ids.has(row.restaurantId));
  db.availability = db.availability.filter((row) => ids.has(row.restaurantId));
  db.restaurantContacts = db.restaurantContacts.filter((row) => ids.has(row.restaurantId));
  db.reservationRequests = db.reservationRequests.filter((row) => ids.has(row.restaurantId));
  if (Array.isArray(db.slotWatches)) db.slotWatches = db.slotWatches.filter((row) => ids.has(row.restaurantId));
  db.deals = db.deals.filter((row) => ids.has(row.restaurantId));
  const dealIds = new Set(db.deals.map((row) => row.id));
  db.dealVersions = db.dealVersions.filter((row) => dealIds.has(row.dealId));
  db.redemptions = db.redemptions.filter((row) => ids.has(row.restaurantId));
  db.staff = db.staff.filter((row) => ids.has(row.restaurantId));
  db.collections = db.collections.map((row) => ({
    ...row,
    restaurantIds: row.restaurantIds.filter((id) => ids.has(id)),
  }));
  return true;
}
const DEMO_GUEST_ID = "00000000-0000-4000-8000-000000000002";

/** Merge new seed houses and demo contact channels. Does not overwrite admin-edited rows. */
function ensureDemoBook(db: Database): boolean {
  let dirty = false;
  const fresh = getSeedRestaurants();
  const byId = new Map(db.restaurants.map((row) => [row.id, row]));
  for (const seed of fresh) {
    const row = byId.get(seed.id);
    if (!row) {
      db.restaurants.push(seed);
      dirty = true;
      continue;
    }
    if (row.dataSource !== "seed") continue;
    const missingPolicy = !row.openingHours.holidayPolicy && Boolean(seed.openingHours.holidayPolicy);
    if (missingPolicy) {
      row.openingHours = seed.openingHours;
      for (const tag of POLICY_TAGS) {
        if (seed.features.includes(tag) && !row.features.includes(tag)) row.features.push(tag);
      }
      dirty = true;
    } else if (seed.openingHours.special && !row.openingHours.special) {
      row.openingHours = { ...row.openingHours, special: seed.openingHours.special };
      dirty = true;
    }
  }

  const phone = process.env.DEMO_RESTAURANT_PHONE?.trim() || "";
  const whatsapp = process.env.DEMO_RESTAURANT_WHATSAPP?.trim() || "";
  const email = process.env.DEMO_RESTAURANT_EMAIL?.trim() || "";
  const now = new Date().toISOString();
  const channels: { id: string; phone: string; whatsapp: string; email: string; booking: boolean }[] = [
    { id: "11111111-1111-4111-8111-000000000001", phone, whatsapp: "", email, booking: true },
    { id: "11111111-1111-4111-8111-000000000023", phone, whatsapp, email: "", booking: true },
    { id: "11111111-1111-4111-8111-000000000021", phone, whatsapp: "", email: "", booking: false },
    { id: "11111111-1111-4111-8111-000000000022", phone: "", whatsapp: "", email, booking: false },
  ];
  for (const spec of channels) {
    const restaurant = db.restaurants.find((row) => row.id === spec.id);
    if (restaurant && restaurant.dataSource === "seed" && spec.phone && !restaurant.phone) {
      restaurant.phone = spec.phone;
      dirty = true;
    }
    const nextPhone = spec.phone || null;
    const nextWhatsapp = spec.whatsapp || null;
    const nextEmail = spec.email || null;
    if (!nextPhone && !nextWhatsapp && !nextEmail) continue;
    const existing = db.restaurantContacts.find((row) => row.restaurantId === spec.id);
    if (existing && existing.contactSource !== "demo") continue;
    if (!existing) {
      db.restaurantContacts.push({
        restaurantId: spec.id,
        phone: nextPhone,
        whatsappNumber: nextWhatsapp,
        email: nextEmail,
        website: null,
        contactSource: "demo",
        bookingAvailable: spec.booking,
        whatsappAvailable: Boolean(nextWhatsapp),
        emailAvailable: Boolean(nextEmail),
        phoneAvailable: Boolean(nextPhone),
        verifiedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      dirty = true;
      continue;
    }
    if (
      existing.phone !== nextPhone ||
      existing.whatsappNumber !== nextWhatsapp ||
      existing.email !== nextEmail ||
      existing.bookingAvailable !== spec.booking ||
      existing.whatsappAvailable !== Boolean(nextWhatsapp) ||
      existing.emailAvailable !== Boolean(nextEmail) ||
      existing.phoneAvailable !== Boolean(nextPhone)
    ) {
      existing.phone = nextPhone;
      existing.whatsappNumber = nextWhatsapp;
      existing.email = nextEmail;
      existing.bookingAvailable = spec.booking;
      existing.whatsappAvailable = Boolean(nextWhatsapp);
      existing.emailAvailable = Boolean(nextEmail);
      existing.phoneAvailable = Boolean(nextPhone);
      existing.updatedAt = now;
      dirty = true;
    }
  }

  const guestEmail = process.env.USER_EMAIL?.trim().toLowerCase() || "";
  const guestPass = process.env.USER_PASS || "";
  const guestPhone = process.env.USER_PHONE?.trim() || "";
  if (guestEmail && guestPass && !/@dineai\.(com|app)$/i.test(guestEmail)) {
    let guest = db.users.find((user) => user.email === guestEmail);
    if (!guest) {
      const created = new Date().toISOString();
      const id = db.users.some((user) => user.id === DEMO_GUEST_ID) ? randomUUID() : DEMO_GUEST_ID;
      guest = {
        id,
        email: guestEmail,
        fullName: process.env.USER_NAME?.trim() || "Guest",
        avatarUrl: null,
        city: "Munich",
        role: "user",
        emailVerified: true,
        onboardingCompleted: true,
        referralCode: referralCode(),
        referredBy: null,
        plusCreditMonths: 0,
        notificationEmail: true,
        notificationPush: false,
        marketingConsent: false,
        plan: "free",
        planRenewsAt: null,
        createdAt: created,
        updatedAt: created,
        passwordHash: hashPassword(guestPass),
        failedLoginCount: 0,
        lockedUntil: null,
      };
      db.users.push(guest);
      db.preferences.push({
        userId: guest.id,
        budgetMin: 15,
        budgetMax: 70,
        preferredCuisines: ["french", "italian"],
        dislikedCuisines: [],
        preferredAtmospheres: ["quiet", "casual"],
        dietaryRequirements: [],
        noisePreference: "quiet",
        distancePreferenceKm: null,
        learned: emptyTaste(),
        updatedAt: created,
      });
      dirty = true;
    } else if (!guest.passwordHash || !verifyPassword(guestPass, guest.passwordHash)) {
      guest.passwordHash = hashPassword(guestPass);
      guest.failedLoginCount = 0;
      guest.lockedUntil = null;
      guest.emailVerified = true;
      guest.updatedAt = now;
      dirty = true;
    } else if (!guest.emailVerified) {
      guest.emailVerified = true;
      dirty = true;
    }
    const prefs = db.userContactPreferences.find((row) => row.userId === guest.id);
    if (!prefs) {
      db.userContactPreferences.push({
        userId: guest.id,
        reservationName: guest.fullName || "Guest",
        reservationEmail: guest.email,
        reservationPhone: guestPhone,
        defaultPartySize: 2,
        defaultSpecialRequests: "",
        updatedAt: now,
      });
      dirty = true;
    } else if (guestPhone && !prefs.reservationPhone) {
      prefs.reservationPhone = guestPhone;
      prefs.updatedAt = now;
      dirty = true;
    }
  }

  for (const deal of db.deals) {
    if (deal.terms.includes("NeoTaste")) {
      deal.terms = deal.terms.replaceAll("NeoTaste", "DineAI");
      dirty = true;
    }
  }
  return dirty;
}

export class DemoStore implements Store {
  mode = "demo" as const;
  private db: Database;

  constructor(
    private file: string | null,
    initial?: Database,
  ) {
    if (initial) {
      this.db = initial;
      return;
    }
    if (file) {
      try {
        this.db = JSON.parse(readFileSync(file, "utf8")) as Database;
      } catch {
        this.db = emptyDb();
        seedAdmin(this.db);
        this.flush();
      }
    } else {
      this.db = emptyDb();
      seedAdmin(this.db);
    }
    if (this.db.restaurants.length === 0 && process.env.NODE_ENV === "test") this.db.restaurants = getSeedRestaurants();
    if (!Array.isArray(this.db.availability)) this.db.availability = [];
    if (!Array.isArray(this.db.restaurantContacts)) this.db.restaurantContacts = [];
    if (!Array.isArray(this.db.userContactPreferences)) this.db.userContactPreferences = [];
    if (!Array.isArray(this.db.reservationRequests)) this.db.reservationRequests = [];
    if (!Array.isArray(this.db.slotWatches)) this.db.slotWatches = [];
    if (!Array.isArray(this.db.channelConnections)) this.db.channelConnections = [];
    if (!Array.isArray(this.db.diningGroups)) this.db.diningGroups = [];
    if (!Array.isArray(this.db.diningGroupMembers)) this.db.diningGroupMembers = [];
    if (!Array.isArray(this.db.deals)) this.db.deals = seedDeals(new Date().toISOString());
    if (!Array.isArray(this.db.dealVersions)) this.db.dealVersions = [];
    if (!Array.isArray(this.db.redemptions)) this.db.redemptions = [];
    if (!Array.isArray(this.db.loyalty)) this.db.loyalty = [];
    if (!Array.isArray(this.db.staff)) this.db.staff = [];
    if (!Array.isArray(this.db.collections)) this.db.collections = [];
    if (!Array.isArray(this.db.gifts)) this.db.gifts = [];
    if (!Array.isArray(this.db.disputes)) this.db.disputes = [];
    seedAdmin(this.db);
    if (process.env.NODE_ENV !== "test") {
      const live = loadMunichPlaces();
      const dirty = live.length > 0 ? installMunichCatalog(this.db, live) : ensureDemoBook(this.db);
      if (dirty) this.flush();
    }
  }

  private flush(): void {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.db));
  }

  async listUsers() {
    return this.db.users.map(clone);
  }
  async getUser(id: string) {
    return clone(this.db.users.find((user) => user.id === id) ?? null);
  }
  async getUserByEmail(email: string) {
    return clone(this.db.users.find((user) => user.email === email.toLowerCase()) ?? null);
  }
  async getUserByReferral(code: string) {
    return clone(this.db.users.find((user) => user.referralCode.toLowerCase() === code.toLowerCase()) ?? null);
  }
  async insertUser(user: StoredUser) {
    this.db.users.push(user);
    this.flush();
  }
  async updateUser(id: string, patch: Partial<StoredUser>) {
    const user = this.db.users.find((row) => row.id === id);
    if (!user) throw new Error("User not found");
    Object.assign(user, patch, { updatedAt: new Date().toISOString() });
    this.flush();
    return clone(user);
  }
  async deleteUser(id: string) {
    this.db.users = this.db.users.filter((user) => user.id !== id);
    this.db.preferences = this.db.preferences.filter((row) => row.userId !== id);
    this.db.bookings = this.db.bookings.filter((row) => row.userId !== id);
    this.db.events = this.db.events.filter((row) => row.userId !== id);
    this.db.searches = this.db.searches.filter((row) => row.userId !== id);
    this.db.recommendations = this.db.recommendations.filter((row) => row.userId !== id);
    this.db.reviews = this.db.reviews.filter((row) => row.userId !== id);
    this.db.feedback = this.db.feedback.filter((row) => row.userId !== id);
    this.db.subscriptions = this.db.subscriptions.filter((row) => row.userId !== id);
    this.db.notifications = this.db.notifications.filter((row) => row.userId !== id);
    this.db.pushTokens = this.db.pushTokens.filter((row) => row.userId !== id);
    this.db.loyalty = this.db.loyalty.filter((row) => row.userId !== id);
    this.db.collections = this.db.collections.filter((row) => row.ownerId !== id);
    this.db.gifts = this.db.gifts.filter((row) => row.purchaserId !== id && row.redeemedBy !== id);
    this.db.staff = this.db.staff.filter((row) => row.userId !== id);
    this.db.reservationRequests = this.db.reservationRequests.filter((row) => row.userId !== id);
    this.db.slotWatches = this.db.slotWatches.filter((row) => row.userId !== id);
    this.db.channelConnections = this.db.channelConnections.filter((row) => row.userId !== id);
    const hosted = new Set(this.db.diningGroups.filter((row) => row.hostUserId === id).map((row) => row.id));
    this.db.diningGroups = this.db.diningGroups.filter((row) => row.hostUserId !== id);
    this.db.diningGroupMembers = this.db.diningGroupMembers.filter((row) => row.userId !== id && !hosted.has(row.groupId));
    this.db.redemptions = this.db.redemptions.filter((row) => row.userId !== id);
    this.flush();
  }
  async saveToken(token: AuthToken) {
    this.db.tokens = this.db.tokens.filter((row) => !(row.userId === token.userId && row.kind === token.kind));
    this.db.tokens.push(token);
    this.flush();
  }
  async consumeToken(token: string, kind: AuthToken["kind"]) {
    const row = this.db.tokens.find((item) => item.token === token && item.kind === kind);
    if (!row) return null;
    if (new Date(row.expiresAt).getTime() < Date.now()) {
      this.db.tokens = this.db.tokens.filter((item) => item.id !== row.id);
      this.flush();
      return null;
    }
    this.db.tokens = this.db.tokens.filter((item) => item.id !== row.id);
    this.flush();
    return row;
  }
  async getPreferences(userId: string) {
    return clone(this.db.preferences.find((row) => row.userId === userId) ?? null);
  }
  async savePreferences(preferences: Preferences) {
    const index = this.db.preferences.findIndex((row) => row.userId === preferences.userId);
    if (index >= 0) this.db.preferences[index] = preferences;
    else this.db.preferences.push(preferences);
    this.flush();
  }
  async searchRestaurants(filter: { q?: string; city?: string; published?: boolean; category?: string; limit: number; offset: number }) {
    const q = filter.q?.trim().toLowerCase() ?? "";
    const rows = this.db.restaurants
      .filter((row) => {
        if (filter.city && row.city.toLowerCase() !== filter.city.toLowerCase()) return false;
        if (filter.published !== undefined && row.published !== filter.published) return false;
        if (filter.category && placeCategory(row) !== filter.category) return false;
        if (!q) return true;
        return `${row.name} ${row.city} ${row.neighborhood} ${row.slug}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { rows: rows.slice(filter.offset, filter.offset + filter.limit).map(clone), total: rows.length };
  }
  async listRestaurants(filter?: { city?: string; published?: boolean; ids?: string[]; managerUserId?: string }) {
    if (filter?.ids && filter.ids.length === 0) return [];
    return this.db.restaurants
      .filter((row) => {
        if (filter?.city && row.city.toLowerCase() !== filter.city.toLowerCase()) return false;
        if (filter?.published !== undefined && row.published !== filter.published) return false;
        if (filter?.ids && !filter.ids.includes(row.id)) return false;
        if (filter?.managerUserId && row.managerUserId !== filter.managerUserId) return false;
        return true;
      })
      .map(clone);
  }
  async getRestaurant(id: string) {
    return clone(this.db.restaurants.find((row) => row.id === id) ?? null);
  }
  async getRestaurantBySlug(city: string, slug: string) {
    return clone(
      this.db.restaurants.find(
        (row) => row.slug === slug && row.city.toLowerCase() === city.toLowerCase(),
      ) ?? null,
    );
  }
  async saveRestaurant(restaurant: Restaurant) {
    const index = this.db.restaurants.findIndex((row) => row.id === restaurant.id);
    if (index >= 0) this.db.restaurants[index] = restaurant;
    else this.db.restaurants.push(restaurant);
    this.flush();
  }
  async deleteRestaurant(id: string) {
    const dealIds = new Set(this.db.deals.filter((deal) => deal.restaurantId === id).map((deal) => deal.id));
    const bookingIds = new Set(this.db.bookings.filter((booking) => booking.restaurantId === id).map((booking) => booking.id));
    this.db.restaurants = this.db.restaurants.filter((row) => row.id !== id);
    this.db.bookings = this.db.bookings.filter((row) => row.restaurantId !== id);
    this.db.reviews = this.db.reviews.filter((row) => row.restaurantId !== id);
    this.db.feedback = this.db.feedback.filter((row) => row.restaurantId !== id);
    this.db.events = this.db.events.filter((row) => row.restaurantId !== id);
    this.db.recommendations = this.db.recommendations.filter((row) => row.restaurantId !== id);
    this.db.availability = this.db.availability.filter((row) => row.restaurantId !== id);
    this.db.restaurantContacts = this.db.restaurantContacts.filter((row) => row.restaurantId !== id);
    this.db.reservationRequests = this.db.reservationRequests.filter((row) => row.restaurantId !== id);
    this.db.slotWatches = this.db.slotWatches.filter((row) => row.restaurantId !== id);
    this.db.deals = this.db.deals.filter((row) => row.restaurantId !== id);
    this.db.dealVersions = this.db.dealVersions.filter((row) => !dealIds.has(row.dealId));
    this.db.redemptions = this.db.redemptions.filter((row) => row.restaurantId !== id && !bookingIds.has(row.bookingId));
    this.db.staff = this.db.staff.filter((row) => row.restaurantId !== id);
    this.db.collections = this.db.collections.map((row) => ({
      ...row,
      restaurantIds: row.restaurantIds.filter((restaurantId) => restaurantId !== id),
    }));
    this.flush();
  }
  private refreshRestaurantRating(restaurantId: string) {
    const reviews = this.db.reviews.filter((row) => row.restaurantId === restaurantId);
    const restaurant = this.db.restaurants.find((row) => row.id === restaurantId);
    if (!restaurant) return;
    restaurant.reviewCount = reviews.length;
    restaurant.rating = reviews.length
      ? Math.round((reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length) * 10) / 10
      : 0;
  }
  async listBookings(filter?: { userId?: string; restaurantId?: string; referenceCode?: string; idempotencyKey?: string }) {
    return this.db.bookings
      .filter((row) => (filter?.userId ? row.userId === filter.userId : true))
      .filter((row) => (filter?.restaurantId ? row.restaurantId === filter.restaurantId : true))
      .filter((row) => (filter?.referenceCode ? row.referenceCode.toLowerCase() === filter.referenceCode.toLowerCase() : true))
      .filter((row) => (filter?.idempotencyKey ? row.idempotencyKey === filter.idempotencyKey : true))
      .map((row) => clone(normalizeBooking(row)));
  }
  async getBooking(id: string) {
    const row = this.db.bookings.find((item) => item.id === id);
    return row ? clone(normalizeBooking(row)) : null;
  }
  async saveBooking(booking: Booking) {
    if (booking.idempotencyKey) {
      const clash = this.db.bookings.find((row) => row.idempotencyKey === booking.idempotencyKey && row.id !== booking.id);
      if (clash) throw new Error("duplicate idempotency key");
    }
    const index = this.db.bookings.findIndex((row) => row.id === booking.id);
    if (index >= 0) this.db.bookings[index] = booking;
    else this.db.bookings.push(booking);
    this.flush();
  }
  async addEvent(event: UserEvent) {
    this.db.events.push(event);
    this.flush();
  }
  async listEvents(userId?: string) {
    return this.db.events.filter((row) => (userId ? row.userId === userId : true)).map(clone);
  }
  async addSearch(search: SearchRecord) {
    this.db.searches.push(search);
    this.flush();
  }
  async listSearches(userId?: string) {
    return this.db.searches.filter((row) => (userId ? row.userId === userId : true)).map(clone);
  }
  async addRecommendations(rows: StoredRecommendation[]) {
    this.db.recommendations.push(...rows);
    this.flush();
  }
  async listRecommendations(searchId?: string) {
    return this.db.recommendations
      .filter((row) => (searchId ? row.searchId === searchId : true))
      .map(clone);
  }
  async addReview(review: Review) {
    await this.saveReview(review);
  }
  async saveReview(review: Review) {
    const index = this.db.reviews.findIndex((row) => row.id === review.id);
    if (index >= 0) this.db.reviews[index] = review;
    else this.db.reviews.push(review);
    this.refreshRestaurantRating(review.restaurantId);
    this.flush();
  }
  async deleteReview(id: string) {
    const review = this.db.reviews.find((row) => row.id === id) ?? null;
    if (!review) return null;
    this.db.reviews = this.db.reviews.filter((row) => row.id !== id);
    this.refreshRestaurantRating(review.restaurantId);
    this.flush();
    return clone(review);
  }
  async listReviews(restaurantId?: string) {
    return this.db.reviews.filter((row) => (restaurantId ? row.restaurantId === restaurantId : true)).map(clone);
  }
  async addFeedback(feedback: Feedback) {
    this.db.feedback.push(feedback);
    this.flush();
  }
  async listFeedback() {
    return this.db.feedback.map(clone);
  }
  async getSubscription(userId: string) {
    return clone(this.db.subscriptions.find((row) => row.userId === userId) ?? null);
  }
  async saveSubscription(subscription: Subscription) {
    const index = this.db.subscriptions.findIndex((row) => row.userId === subscription.userId);
    if (index >= 0) this.db.subscriptions[index] = subscription;
    else this.db.subscriptions.push(subscription);
    const user = this.db.users.find((row) => row.id === subscription.userId);
    if (user) {
      user.plan = subscription.status === "canceled" ? "free" : subscription.plan;
      user.planRenewsAt = subscription.renewsAt;
    }
    this.flush();
  }
  async addReferral(referral: Referral) {
    this.db.referrals.push(referral);
    this.flush();
  }
  async listReferrals(userId: string) {
    return this.db.referrals.filter((row) => row.referrerId === userId).map(clone);
  }
  async addNotification(notification: AppNotification) {
    this.db.notifications.push(notification);
    this.flush();
  }
  async listNotifications(userId: string) {
    return this.db.notifications
      .filter((row) => row.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }
  async markNotificationsRead(userId: string) {
    for (const row of this.db.notifications) if (row.userId === userId) row.read = true;
    this.flush();
  }
  async savePushToken(token: PushToken) {
    this.db.pushTokens = this.db.pushTokens.filter((row) => row.token !== token.token);
    this.db.pushTokens.push(token);
    this.flush();
  }
  async listPushTokens(userId?: string) {
    return this.db.pushTokens.filter((row) => (userId ? row.userId === userId : true)).map(clone);
  }
  async track(event: AnalyticsEvent) {
    this.db.analytics.push(event);
    this.flush();
  }
  async listAnalytics() {
    return this.db.analytics.map(clone);
  }
  async listFlags() {
    return this.db.flags.map(clone);
  }
  async setFlag(key: string, enabled: boolean) {
    const flag = this.db.flags.find((row) => row.key === key);
    if (!flag) {
      this.db.flags.push({ key, enabled, description: key, updatedAt: new Date().toISOString() });
    } else {
      flag.enabled = enabled;
      flag.updatedAt = new Date().toISOString();
    }
    this.flush();
  }
  async audit(entry: AuditEntry) {
    this.db.audit.push(entry);
    this.flush();
  }
  async listAudit() {
    return this.db.audit.map(clone);
  }
  async addJob(job: IngestionJob) {
    this.db.jobs.push(job);
    this.flush();
  }
  async updateJob(id: string, patch: Partial<IngestionJob>) {
    const job = this.db.jobs.find((row) => row.id === id);
    if (job) Object.assign(job, patch);
    this.flush();
  }
  async listJobs() {
    return this.db.jobs.map(clone);
  }
  async addWaitlist(entry: WaitlistEntry) {
    if (!this.db.waitlist.some((row) => row.email === entry.email && row.city === entry.city)) {
      this.db.waitlist.push(entry);
      this.flush();
    }
  }
  async listWaitlist() {
    return this.db.waitlist.map(clone);
  }
  async addConsent(consent: Consent) {
    this.db.consents.push(consent);
    this.flush();
  }
  async getWeights() {
    return { ...this.db.weights };
  }
  async setWeights(weights: Record<ScoreWeightKey, number>) {
    this.db.weights = { ...weights };
    this.flush();
  }
  async replaceAvailability(rows: AvailabilityCacheRow[]) {
    this.db.availability = rows;
    this.flush();
  }
  async snapshot() {
    return clone(this.db);
  }

  // ── Restaurant contacts ───────────────────────────────────────────────────
  async getRestaurantContact(restaurantId: string) {
    return clone(this.db.restaurantContacts.find((c) => c.restaurantId === restaurantId) ?? null);
  }
  async saveRestaurantContact(contact: RestaurantContact) {
    const idx = this.db.restaurantContacts.findIndex((c) => c.restaurantId === contact.restaurantId);
    if (idx >= 0) this.db.restaurantContacts[idx] = contact;
    else this.db.restaurantContacts.push(contact);
    this.flush();
  }
  async listRestaurantContacts() {
    return this.db.restaurantContacts.map(clone);
  }

  // ── User contact preferences ─────────────────────────────────────────────
  async getContactPreferences(userId: string) {
    return clone(this.db.userContactPreferences.find((p) => p.userId === userId) ?? null);
  }
  async saveContactPreferences(prefs: UserContactPreferences) {
    const idx = this.db.userContactPreferences.findIndex((p) => p.userId === prefs.userId);
    if (idx >= 0) this.db.userContactPreferences[idx] = prefs;
    else this.db.userContactPreferences.push(prefs);
    this.flush();
  }

  // ── Reservation requests ─────────────────────────────────────────────────
  async addReservationRequest(req: ReservationRequest) {
    this.db.reservationRequests.push(req);
    this.flush();
  }
  async updateReservationRequest(id: string, patch: Partial<ReservationRequest>) {
    const req = this.db.reservationRequests.find((r) => r.id === id);
    if (req) Object.assign(req, patch, { updatedAt: new Date().toISOString() });
    this.flush();
  }
  async getReservationRequest(id: string) {
    return clone(this.db.reservationRequests.find((r) => r.id === id) ?? null);
  }
  async listReservationRequests(filter?: { userId?: string; restaurantId?: string }) {
    return this.db.reservationRequests
      .filter((r) => (filter?.userId ? r.userId === filter.userId : true))
      .filter((r) => (filter?.restaurantId ? r.restaurantId === filter.restaurantId : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }
  async deleteReservationRequest(id: string) {
    this.db.reservationRequests = this.db.reservationRequests.filter((r) => r.id !== id);
    this.flush();
  }

  async addSlotWatch(watch: SlotWatch) {
    this.db.slotWatches.push(watch);
    this.flush();
  }
  async updateSlotWatch(id: string, patch: Partial<SlotWatch>) {
    const watch = this.db.slotWatches.find((row) => row.id === id);
    if (watch) Object.assign(watch, patch, { updatedAt: new Date().toISOString() });
    this.flush();
  }
  async getSlotWatch(id: string) {
    return clone(this.db.slotWatches.find((row) => row.id === id) ?? null);
  }
  async listSlotWatches(filter?: { userId?: string; restaurantId?: string }) {
    return this.db.slotWatches
      .filter((row) => (filter?.userId ? row.userId === filter.userId : true))
      .filter((row) => (filter?.restaurantId ? row.restaurantId === filter.restaurantId : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }
  async deleteSlotWatch(id: string) {
    this.db.slotWatches = this.db.slotWatches.filter((row) => row.id !== id);
    this.flush();
  }

  async listChannelConnections(userId: string) {
    return this.db.channelConnections.filter((row) => row.userId === userId && row.status === "connected").map(clone);
  }
  async saveChannelConnection(row: ChannelConnection) {
    this.db.channelConnections = this.db.channelConnections.filter((item) => !(item.userId === row.userId && item.provider === row.provider));
    this.db.channelConnections.push(row);
    this.flush();
  }
  async deleteChannelConnection(userId: string, provider: ChannelConnection["provider"]) {
    this.db.channelConnections = this.db.channelConnections.filter((row) => !(row.userId === userId && row.provider === provider));
    this.flush();
  }
  async listDiningGroups(hostUserId?: string) {
    return this.db.diningGroups
      .filter((row) => (hostUserId ? row.hostUserId === hostUserId : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }
  async getDiningGroup(id: string) {
    return clone(this.db.diningGroups.find((row) => row.id === id) ?? null);
  }
  async getDiningGroupByToken(token: string) {
    return clone(this.db.diningGroups.find((row) => row.shareToken === token) ?? null);
  }
  async saveDiningGroup(group: DiningGroup) {
    const index = this.db.diningGroups.findIndex((row) => row.id === group.id);
    if (index >= 0) this.db.diningGroups[index] = group;
    else this.db.diningGroups.push(group);
    this.flush();
  }
  async listDiningMembers(groupId: string) {
    return this.db.diningGroupMembers.filter((row) => row.groupId === groupId).map(clone);
  }
  async saveDiningMember(member: DiningGroupMember) {
    const index = this.db.diningGroupMembers.findIndex((row) => row.id === member.id);
    if (index >= 0) this.db.diningGroupMembers[index] = member;
    else this.db.diningGroupMembers.push(member);
    this.flush();
  }

  async listDeals(filter?: { restaurantId?: string }) {
    return this.db.deals.filter((deal) => (filter?.restaurantId ? deal.restaurantId === filter.restaurantId : true)).map(clone);
  }
  async getDeal(id: string) {
    return clone(this.db.deals.find((deal) => deal.id === id) ?? null);
  }
  async saveDeal(deal: Deal) {
    const index = this.db.deals.findIndex((row) => row.id === deal.id);
    if (index >= 0) this.db.deals[index] = deal;
    else this.db.deals.push(deal);
    this.flush();
  }
  async listDealVersions(dealId: string) {
    return this.db.dealVersions.filter((row) => row.dealId === dealId).map(clone);
  }
  async addDealVersion(version: DealVersion) {
    this.db.dealVersions.push(version);
    this.flush();
  }
  async listRedemptions(filter?: { bookingId?: string; userId?: string; restaurantId?: string; idempotencyKey?: string }) {
    return this.db.redemptions
      .filter((row) => (filter?.bookingId ? row.bookingId === filter.bookingId : true))
      .filter((row) => (filter?.userId ? row.userId === filter.userId : true))
      .filter((row) => (filter?.restaurantId ? row.restaurantId === filter.restaurantId : true))
      .filter((row) => (filter?.idempotencyKey ? row.idempotencyKey === filter.idempotencyKey : true))
      .map(clone);
  }
  async saveRedemption(redemption: Redemption) {
    const index = this.db.redemptions.findIndex((row) => row.id === redemption.id);
    if (index >= 0) this.db.redemptions[index] = redemption;
    else this.db.redemptions.push(redemption);
    this.flush();
  }
  async listLoyalty(userId?: string) {
    return this.db.loyalty.filter((row) => (userId ? row.userId === userId : true)).map(clone);
  }
  async addLoyalty(entry: LoyaltyTransaction) {
    this.db.loyalty.push(entry);
    this.flush();
  }
  async listStaff(filter?: { userId?: string; restaurantId?: string }) {
    return this.db.staff
      .filter((row) => (filter?.userId ? row.userId === filter.userId : true))
      .filter((row) => (filter?.restaurantId ? row.restaurantId === filter.restaurantId : true))
      .map(clone);
  }
  async saveStaff(staff: PartnerStaff) {
    const index = this.db.staff.findIndex((row) => row.id === staff.id);
    if (index >= 0) this.db.staff[index] = staff;
    else this.db.staff.push(staff);
    this.flush();
  }
  async listCollections(filter?: { ownerId?: string; publicOnly?: boolean }) {
    return this.db.collections
      .filter((row) => (filter?.ownerId ? row.ownerId === filter.ownerId : true))
      .filter((row) => (filter?.publicOnly ? row.visibility === "public" : true))
      .map(clone);
  }
  async getCollection(id: string) {
    return clone(this.db.collections.find((row) => row.id === id) ?? null);
  }
  async saveCollection(collection: Collection) {
    const index = this.db.collections.findIndex((row) => row.id === collection.id);
    if (index >= 0) this.db.collections[index] = collection;
    else this.db.collections.push(collection);
    this.flush();
  }
  async deleteCollection(id: string) {
    this.db.collections = this.db.collections.filter((row) => row.id !== id);
    this.flush();
  }
  async listGifts(filter?: { purchaserId?: string; code?: string }) {
    return this.db.gifts
      .filter((row) => (filter?.purchaserId ? row.purchaserId === filter.purchaserId : true))
      .filter((row) => (filter?.code ? row.code.toLowerCase() === filter.code.toLowerCase() : true))
      .map(clone);
  }
  async saveGift(gift: GiftMembership) {
    const index = this.db.gifts.findIndex((row) => row.id === gift.id);
    if (index >= 0) this.db.gifts[index] = gift;
    else this.db.gifts.push(gift);
    this.flush();
  }
  async listDisputes(filter?: { userId?: string }) {
    return this.db.disputes.filter((row) => (filter?.userId ? row.userId === filter.userId : true)).map(clone);
  }
  async getDispute(id: string) {
    return clone(this.db.disputes.find((row) => row.id === id) ?? null);
  }
  async saveDispute(dispute: Dispute) {
    const index = this.db.disputes.findIndex((row) => row.id === dispute.id);
    if (index >= 0) this.db.disputes[index] = dispute;
    else this.db.disputes.push(dispute);
    this.flush();
  }
}

function normalizeBooking(booking: Booking): Booking {
  return {
    ...booking,
    bookingType: booking.bookingType ?? "table",
    dealId: booking.dealId ?? null,
    dealVersion: booking.dealVersion ?? null,
    termsSnapshot: booking.termsSnapshot ?? null,
    idempotencyKey: booking.idempotencyKey ?? null,
  };
}

function clone<T>(value: T): T {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createMemoryStore(): DemoStore {
  return new DemoStore(null);
}

export function createFileStore(): DemoStore {
  const dir = process.env.DINEAI_DATA_DIR || path.join(process.cwd(), ".data");
  return new DemoStore(path.join(dir, "db.json"));
}

export function newId(): string {
  return randomUUID();
}

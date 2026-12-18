import { z } from "zod";

export const WeekdaySchema = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const TimeRangeSchema = z.object({
  open: z.string().regex(/^\d{2}:\d{2}$/),
  close: z.string().regex(/^\d{2}:\d{2}$/),
});

export const HolidayPolicySchema = z.enum(["closed", "as_usual", "unknown"]);
export type HolidayPolicy = z.infer<typeof HolidayPolicySchema>;

export const OpeningHoursSchema = z.object({
  mon: z.array(TimeRangeSchema).nullable(),
  tue: z.array(TimeRangeSchema).nullable(),
  wed: z.array(TimeRangeSchema).nullable(),
  thu: z.array(TimeRangeSchema).nullable(),
  fri: z.array(TimeRangeSchema).nullable(),
  sat: z.array(TimeRangeSchema).nullable(),
  sun: z.array(TimeRangeSchema).nullable(),
  /** Date keys (YYYY-MM-DD). Null means closed that day. Overrides the weekly hours and the holiday policy. */
  special: z.record(z.string(), z.array(TimeRangeSchema).nullable()).optional(),
  /** What to do on a public holiday when that date is not in `special`. */
  holidayPolicy: HolidayPolicySchema.optional(),
});
export type OpeningHours = z.infer<typeof OpeningHoursSchema>;

export const PhotoSchema = z.object({
  url: z.string().url(),
  alt: z.string().min(1),
});

export const RestaurantSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  externalId: z.string().nullable(),
  name: z.string().min(1),
  description: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  address: z.string(),
  city: z.string(),
  neighborhood: z.string(),
  priceLevel: z.number().int().min(1).max(4),
  typicalSpendMin: z.number().int().nonnegative(),
  typicalSpendMax: z.number().int().nonnegative(),
  cuisines: z.array(z.string()),
  features: z.array(z.string()),
  /** Food-place kind: restaurant, cafe, bar, bakery, eats, buffet, or breakfast. */
  category: z.string().optional(),
  atmospheres: z.array(z.string()),
  dietary: z.array(z.string()),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().int().nonnegative(),
  openingHours: OpeningHoursSchema,
  photos: z.array(PhotoSchema),
  menuHighlights: z.array(z.string()),
  bookingProvider: z.enum(["dineai", "external"]),
  bookingUrl: z.string().url().nullable(),
  phone: z.string().nullable(),
  website: z.string().url().nullable(),
  published: z.boolean(),
  dataSource: z.string(),
  managerUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Restaurant = z.infer<typeof RestaurantSchema>;

export const IntentSchema = z.object({
  rawQuery: z.string(),
  occasion: z.string().nullable(),
  partySize: z.number().int().min(1).max(20).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  time: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  meal: z.enum(["breakfast", "lunch", "dinner", "late"]).nullable(),
  budgetMin: z.number().nullable(),
  budgetMax: z.number().nullable(),
  cuisines: z.array(z.string()),
  excludeCuisines: z.array(z.string()),
  atmospheres: z.array(z.string()),
  dietary: z.array(z.string()),
  features: z.array(z.string()),
  neighborhood: z.string().nullable(),
  openLate: z.boolean(),
  maxDistanceKm: z.number().nullable(),
  cuisineHard: z.boolean(),
});
export type Intent = z.infer<typeof IntentSchema>;

export const LearnedTasteSchema = z.object({
  cuisines: z.record(z.string(), z.number()),
  atmospheres: z.record(z.string(), z.number()),
  neighborhoods: z.record(z.string(), z.number()),
  priceMin: z.number().nullable(),
  priceMax: z.number().nullable(),
  averageSpend: z.number().nullable(),
  sampleSize: z.number().int().nonnegative(),
});
export type LearnedTaste = z.infer<typeof LearnedTasteSchema>;

export const emptyTaste = (): LearnedTaste => ({
  cuisines: {},
  atmospheres: {},
  neighborhoods: {},
  priceMin: null,
  priceMax: null,
  averageSpend: null,
  sampleSize: 0,
});

export const PreferencesSchema = z.object({
  userId: z.string(),
  budgetMin: z.number().nullable(),
  budgetMax: z.number().nullable(),
  preferredCuisines: z.array(z.string()),
  dislikedCuisines: z.array(z.string()),
  preferredAtmospheres: z.array(z.string()),
  dietaryRequirements: z.array(z.string()),
  noisePreference: z.enum(["quiet", "moderate", "lively"]).nullable(),
  distancePreferenceKm: z.number().nullable(),
  learned: LearnedTasteSchema,
  updatedAt: z.string(),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  city: z.string(),
  role: z.enum(["user", "partner", "admin"]),
  emailVerified: z.boolean(),
  onboardingCompleted: z.boolean(),
  referralCode: z.string(),
  referredBy: z.string().nullable(),
  plusCreditMonths: z.number().int(),
  notificationEmail: z.boolean(),
  notificationPush: z.boolean(),
  marketingConsent: z.boolean(),
  plan: z.enum(["free", "plus"]),
  planRenewsAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type User = z.infer<typeof UserSchema>;

export const SlotSchema = z.object({
  time: z.string(),
  available: z.boolean(),
  partySize: z.number().int(),
});
export type Slot = z.infer<typeof SlotSchema>;

export const ScoreBreakdownSchema = z.object({
  intent: z.number(),
  personal: z.number(),
  cuisine: z.number(),
  price: z.number(),
  atmosphere: z.number(),
  distance: z.number(),
  availability: z.number(),
});
export type ScoreBreakdown = z.infer<typeof ScoreBreakdownSchema>;

export const RecommendationSchema = z.object({
  restaurantId: z.string(),
  matchScore: z.number().min(0).max(100),
  reasons: z.array(z.string()).max(3),
  tradeoffs: z.array(z.string()).max(2),
  summary: z.string(),
  scoreBreakdown: ScoreBreakdownSchema,
  slots: z.array(SlotSchema),
  distanceKm: z.number(),
  relaxed: z.boolean(),
  position: z.number().int(),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const EventTypeSchema = z.enum([
  "viewed",
  "liked",
  "disliked",
  "saved",
  "unsaved",
  "booked",
  "visited",
  "rated",
  "hidden",
  "skipped",
  "feedback_yes",
  "feedback_no",
]);
export type EventType = z.infer<typeof EventTypeSchema>;

export const SignupSchema = z.object({
  email: z.string().email(),
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
  fullName: z.string().min(2).max(80),
  referralCode: z.string().max(32).optional(),
  company: z.string().max(120).optional(),
  marketingConsent: z.boolean().optional(),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const PreferencesInputSchema = z.object({
  budgetMin: z.number().nullable(),
  budgetMax: z.number().nullable(),
  preferredCuisines: z.array(z.string()).max(12),
  dislikedCuisines: z.array(z.string()).max(12),
  preferredAtmospheres: z.array(z.string()).max(12),
  dietaryRequirements: z.array(z.string()).max(8),
  noisePreference: z.enum(["quiet", "moderate", "lively"]).nullable(),
  distancePreferenceKm: z.number().min(0.5).max(30).nullable(),
  city: z.string().min(2).max(80).optional(),
  fullName: z.string().min(2).max(80).optional(),
});

export const RecommendRequestSchema = z.object({
  query: z.string().min(2).max(500),
  partySize: z.number().int().min(1).max(20).optional(),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .nullable()
    .optional(),
  intent: IntentSchema.optional(),
});

export const BookingInputSchema = z.object({
  restaurantId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  partySize: z.number().int().min(1).max(20),
  notes: z.string().max(400).optional(),
  phone: z.string().max(40).optional(),
  searchId: z.string().optional(),
  dealId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(8).max(80).optional(),
});

export const EventInputSchema = z.object({
  restaurantId: z.string().uuid(),
  eventType: EventTypeSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
  searchId: z.string().optional(),
});

export const FeedbackInputSchema = z.object({
  restaurantId: z.string().uuid(),
  searchId: z.string().optional(),
  useful: z.boolean(),
  reason: z.string().max(400).optional(),
});

export const ReviewInputSchema = z.object({
  restaurantId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  body: z.string().min(2).max(1000),
  bookingId: z.string().optional(),
});

export const ProfilePatchSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  city: z.string().min(2).max(80).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  notificationEmail: z.boolean().optional(),
  notificationPush: z.boolean().optional(),
  marketingConsent: z.boolean().optional(),
});

export const TravelInputSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nights: z.number().int().min(1).max(7),
  partySize: z.number().int().min(1).max(12),
  notes: z.string().max(300).optional(),
  city: z.string().default("Munich"),
  /** One city per day, repeating if the trip is longer than the list. */
  cities: z.array(z.string().min(2).max(80)).max(5).optional(),
});

export const RestaurantInputSchema = RestaurantSchema.omit({
  createdAt: true,
  updatedAt: true,
  reviewCount: true,
}).partial({ id: true, slug: true, rating: true });

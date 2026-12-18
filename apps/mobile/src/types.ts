export type User = {
  id: string;
  email: string;
  fullName: string;
  onboardingCompleted: boolean;
  plan: "free" | "plus";
  referralCode: string;
  city: string;
  plusCreditMonths: number;
  notificationEmail: boolean;
  notificationPush: boolean;
  marketingConsent: boolean;
  role: "user" | "partner" | "admin";
};

export type Photo = { url: string; alt: string };

export type Restaurant = {
  id: string;
  slug?: string;
  name: string;
  description: string;
  neighborhood: string;
  cuisines: string[];
  priceLevel: number;
  address: string;
  menuHighlights: string[];
  city?: string;
  latitude: number;
  longitude: number;
  rating: number;
  reviewCount: number;
  photos: Photo[];
  typicalSpendMin?: number;
  typicalSpendMax?: number;
  phone?: string | null;
  website?: string | null;
  features?: string[];
  category?: string;
  openingHours?: {
    mon: { open: string; close: string }[] | null;
    tue: { open: string; close: string }[] | null;
    wed: { open: string; close: string }[] | null;
    thu: { open: string; close: string }[] | null;
    fri: { open: string; close: string }[] | null;
    sat: { open: string; close: string }[] | null;
    sun: { open: string; close: string }[] | null;
    special?: Record<string, { open: string; close: string }[] | null>;
    holidayPolicy?: "closed" | "as_usual" | "unknown";
  };
};

export type Slot = { time: string; available: boolean };

export type Card = {
  restaurant: Restaurant;
  matchScore: number;
  reasons: string[];
  tradeoffs: string[];
  summary: string;
  slots: Slot[];
  distanceKm: number;
  tablePath?: { path: "walk_in" | "direct" | "whatsapp" | "email" | "phone" | "ask"; label: string };
  offer?: { id: string; title: string; summary: string; timeEnd: string | null; distanceKm: number } | null;
};

export type SearchIntent = {
  rawQuery: string;
  occasion: string | null;
  partySize: number | null;
  date: string | null;
  time: string | null;
  meal: "breakfast" | "lunch" | "dinner" | "late" | null;
  budgetMin: number | null;
  budgetMax: number | null;
  cuisines: string[];
  excludeCuisines: string[];
  atmospheres: string[];
  dietary: string[];
  features: string[];
  neighborhood: string | null;
  openLate: boolean;
  maxDistanceKm: number | null;
  cuisineHard: boolean;
};

export type SearchResult = {
  searchId: string;
  intent: SearchIntent;
  relaxed: boolean;
  recommendations: Card[];
};

export type Booking = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  time: string;
  status: string;
  referenceCode: string;
  partySize: number;
  notes?: string;
  bookingType?: "table" | "deal";
  termsSnapshot?: string | null;
};

export type Review = { id: string; rating: number; body: string; createdAt?: string };

export type Screen =
  | { name: "boot" }
  | { name: "welcome" }
  | { name: "auth"; mode?: "login" | "signup" }
  | { name: "onboarding" }
  | { name: "home" }
  | { name: "discover" }
  | { name: "saved" }
  | { name: "profile" }
  | { name: "restaurant"; id: string; channel?: "whatsapp" | "email" | "phone"; date?: string; time?: string; partySize?: number; occasion?: string; searchId?: string }
  | { name: "bookings" }
  | { name: "booking"; id: string }
  | { name: "deals" }
  | { name: "membership" }
  | { name: "loyalty" }
  | { name: "collections" }
  | { name: "redeem" }
  | { name: "history" }
  | { name: "travel" }
  | { name: "group" }
  | { name: "groupBoard"; id?: string; token?: string }
  | { name: "passport" }
  | { name: "wallet" }
  | { name: "menu"; id?: string }
  | { name: "channels" }
  | { name: "referrals" }
  | { name: "reservations" }
  | { name: "settings" }
  | { name: "privacy" }
  | { name: "billing" }
  | { name: "notifications" }
  | { name: "identity" }
  | { name: "pricing" }
  | { name: "faq" }
  | { name: "terms" }
  | { name: "privacyPolicy" }
  | { name: "cookies" }
  | { name: "cities" }
  | { name: "city"; slug: string }
  | { name: "house"; id: string; cityName: string }
  | { name: "admin" }
  | { name: "adminRestaurant"; id: string }
  | { name: "adminReviews" }
  | { name: "adminContacts" }
  | { name: "adminFlags" }
  | { name: "adminBookings" }
  | { name: "adminOffers" }
  | { name: "adminLoyalty" }
  | { name: "adminPeople" }
  | { name: "adminDisputes" }
  | { name: "adminFeedback" }
  | { name: "adminAudit" }
  | { name: "desk" };

export function isTab(screen: Screen): boolean {
  return screen.name === "home" || screen.name === "discover" || screen.name === "saved" || screen.name === "profile" || screen.name === "bookings";
}

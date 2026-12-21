import { DEFAULT_PAGE_SIZE, LAUNCH_TIMEZONE, PAGE_SIZE_OPTIONS } from "@dineai/config";
import type { OpeningHours, Slot, Weekday } from "@dineai/types";

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function haversineKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371;
  const dLat = deg(b.latitude - a.latitude);
  const dLon = deg(b.longitude - a.longitude);
  const lat1 = deg(a.latitude);
  const lat2 = deg(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function deg(value: number): number {
  return (value * Math.PI) / 180;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export const MARIENPLATZ = { latitude: 48.137154, longitude: 11.575383 };

export const REFINEMENT_CHIPS = [
  { id: "cheaper", label: "Cheaper" },
  { id: "outdoor", label: "Outdoor seating" },
  { id: "marienplatz", label: "Closer to Marienplatz" },
  { id: "walking", label: "Walking distance from here" },
] as const;

export type RefinementChip = (typeof REFINEMENT_CHIPS)[number]["id"];

export interface RefinableIntent {
  rawQuery: string;
  budgetMax: number | null;
  features: string[];
  neighborhood: string | null;
  maxDistanceKm: number | null;
}

/** Adjust a concierge intent in place. The caller re-runs search with the result. */
export function applyRefinement<T extends RefinableIntent>(intent: T, chip: RefinementChip): T {
  if (chip === "cheaper") {
    const cap = intent.budgetMax ?? 60;
    return { ...intent, budgetMax: Math.max(15, Math.round(cap * 0.75)), rawQuery: `${intent.rawQuery} cheaper`.trim() };
  }
  if (chip === "outdoor") {
    const features = intent.features.includes("outdoor") ? intent.features : [...intent.features, "outdoor"];
    return { ...intent, features, rawQuery: `${intent.rawQuery} outdoor seating`.trim() };
  }
  if (chip === "marienplatz") {
    return {
      ...intent,
      neighborhood: "Altstadt",
      maxDistanceKm: intent.maxDistanceKm ?? 2,
      rawQuery: `${intent.rawQuery} closer to Marienplatz`.trim(),
    };
  }
  return { ...intent, maxDistanceKm: 1.2, rawQuery: `${intent.rawQuery} walking distance`.trim() };
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizePageSize(value: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(value) ? value : DEFAULT_PAGE_SIZE;
}

/** Slice a list into a 1-based page. Page size falls back to 10 when it is not one of the offered sizes. */
export function paginate<T>(items: readonly T[], page: number, pageSize: number) {
  const size = normalizePageSize(pageSize);
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(pages, Math.max(1, Math.floor(page) || 1));
  const start = (current - 1) * size;
  const end = Math.min(total, start + size);
  return { page: current, pageSize: size, pages, total, start, end, items: items.slice(start, end) };
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: Weekday;
  isoDate: string;
  time: string;
}

export function zonedParts(date: Date, timeZone = LAUNCH_TIMEZONE): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  const weekdayMap: Record<string, Weekday> = {
    Sun: "sun",
    Mon: "mon",
    Tue: "tue",
    Wed: "wed",
    Thu: "thu",
    Fri: "fri",
    Sat: "sat",
  };
  const hour = bag.hour === "24" ? 0 : Number(bag.hour);
  const minute = Number(bag.minute);
  const isoDate = `${bag.year}-${bag.month}-${bag.day}`;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute,
    weekday: weekdayMap[bag.weekday ?? "Mon"] ?? "mon",
    isoDate,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

/** Convert a wall-clock time in `timeZone` to a UTC Date. */
export function zonedTimeToUtc(isoDate: string, time: string, timeZone = LAUNCH_TIMEZONE): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0, 0));
  const shown = zonedParts(guess, timeZone);
  const wanted = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0);
  const actual = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
  return new Date(guess.getTime() - (actual - wanted));
}

export function weekdayOf(isoDate: string): Weekday {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return WEEKDAYS[utc.getUTCDay()] ?? "mon";
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function formatTime(time: string): string {
  return time;
}

export function formatEuros(value: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatLongDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(utc);
}

/** WhatsApp treats *words* as bold. Email previews render the same marker as bold text. */
export const SPECIAL_REQUEST_MARK = "*Special request:*";

export const RESERVATION_TEMPLATE_NOTE = "To check the template and adjust according to personal request";

export const RESERVATION_TEMPLATES = [
  { id: "birthday", label: "Birthday" },
  { id: "anniversary", label: "Anniversary" },
  { id: "general", label: "General reservation" },
  { id: "lunch", label: "Lunch date" },
  { id: "dinner", label: "Dinner date" },
] as const;

export type ReservationTemplateId = (typeof RESERVATION_TEMPLATES)[number]["id"];

export type ReservationTemplateInput = {
  restaurantName: string;
  date: string | null;
  time: string | null;
  partySize: number;
  guestName?: string | null;
  phone?: string | null;
  email?: string | null;
  specialRequests?: string | null;
  channel: "whatsapp" | "email";
};

function persons(count: number): string {
  return count === 1 ? "1 person" : `${count} persons`;
}

function templateDate(isoDate: string | null): string {
  if (!isoDate) return "a date to be confirmed";
  try {
    return formatLongDate(isoDate);
  } catch {
    return isoDate;
  }
}

function templateOpening(id: ReservationTemplateId, input: ReservationTemplateInput, when: string): string {
  const people = persons(input.partySize);
  const house = input.restaurantName;
  if (id === "birthday") return `I would like to reserve a table at ${house} for a birthday celebration for ${people}.`;
  if (id === "anniversary") return `I would like to reserve a table at ${house} for an anniversary celebration for ${people}.`;
  if (id === "lunch") return `I would like to reserve a table at ${house} for lunch on ${when} for ${people}.`;
  if (id === "dinner") return `I would like to reserve a table at ${house} for dinner on ${when} for ${people}.`;
  return `I would like to make a reservation at ${house} for ${people}.`;
}

export function reservationTemplateMessage(
  id: ReservationTemplateId,
  input: ReservationTemplateInput,
): { message: string; subject: string } {
  const when = templateDate(input.date);
  const time = input.time ?? "a time to be confirmed";
  const name = input.guestName?.trim() || "Guest";
  const request = input.specialRequests?.trim() || "None";
  const greeting = input.channel === "email" ? `Dear ${input.restaurantName} team,` : "Hello,";
  const details = [`Date: ${when}`, `Time: ${time}`, `Guests: ${persons(input.partySize)}`, `Name: ${name}`];
  if (input.email?.trim()) details.push(`Email: ${input.email.trim()}`);
  if (input.phone?.trim()) details.push(`Phone: ${input.phone.trim()}`);
  const message = [
    greeting,
    "",
    templateOpening(id, input, when),
    "",
    ...details,
    "",
    `${SPECIAL_REQUEST_MARK} ${request}`,
    "",
    "Could you please confirm whether a table is available?",
    "",
    input.channel === "email" ? `Many thanks,\n${name}` : "Thank you!",
  ].join("\n");
  const subjectKind =
    id === "birthday"
      ? "Birthday reservation"
      : id === "anniversary"
        ? "Anniversary reservation"
        : id === "lunch"
          ? "Lunch reservation"
          : id === "dinner"
            ? "Dinner reservation"
            : "Reservation request";
  return {
    message,
    subject: input.channel === "email" ? `${subjectKind} for ${persons(input.partySize)} — ${when}` : "",
  };
}

const DAY_NAMES: Record<Weekday, string> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
};

const WALK_IN_CUISINES = new Set(["bakery", "cafe", "café", "imbiss", "ice-cream"]);

export type ReservationPolicy = "required" | "optional" | "not_required";

export function reservationPolicyOf(place: { features?: string[]; cuisines?: string[] }): ReservationPolicy {
  const features = place.features ?? [];
  if (features.includes("reservation-not-required")) return "not_required";
  if (features.includes("reservation-optional")) return "optional";
  if ((place.cuisines ?? []).some((cuisine) => WALK_IN_CUISINES.has(cuisine))) return "not_required";
  return "required";
}

export function reservationNote(policy: ReservationPolicy): string {
  if (policy === "not_required") return "Reservation not required. Walk in while they are open.";
  if (policy === "optional") return "Reservation is optional. Walk in, or ask them to hold a table.";
  return "Takes reservations.";
}

export type TablePathKind = "walk_in" | "direct" | "whatsapp" | "email" | "phone" | "ask";

export interface TableChannel {
  bookingAvailable?: boolean;
  whatsappAvailable?: boolean;
  whatsappNumber?: string | null;
  emailAvailable?: boolean;
  email?: string | null;
  phoneAvailable?: boolean;
  phone?: string | null;
}

/** The honest next step for getting a table. Contact channels are used only when the house has them. */
export function tablePathOf(
  place: { features?: string[]; cuisines?: string[] },
  contact: TableChannel | null | undefined,
  hasOnlineSlot: boolean,
): { path: TablePathKind; label: string } {
  const policy = reservationPolicyOf(place);
  if (policy === "not_required") return { path: "walk_in", label: "Walk in. Reservation not required." };
  const canBook = contact ? contact.bookingAvailable === true : hasOnlineSlot;
  if (hasOnlineSlot && canBook) return { path: "direct", label: "Book online" };
  if (contact?.whatsappAvailable && contact.whatsappNumber) return { path: "whatsapp", label: "Message on WhatsApp" };
  if (contact?.emailAvailable && contact.email) return { path: "email", label: "Request by email" };
  if (contact?.phoneAvailable && contact.phone) return { path: "phone", label: "Call the restaurant" };
  if (policy === "optional") return { path: "walk_in", label: "Reservation is optional. Walk in while they are open." };
  return { path: "ask", label: "See opening hours" };
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Anonymous Gregorian computus. Month is 1–12. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDate(year, month, day);
}

/** Public holidays observed in Munich (Bavaria). */
export function publicHoliday(iso: string): string | null {
  const year = Number(iso.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  const easter = easterSunday(year);
  const named: Record<string, string> = {
    [isoDate(year, 1, 1)]: "New Year's Day",
    [isoDate(year, 1, 6)]: "Epiphany",
    [addDays(easter, -2)]: "Good Friday",
    [addDays(easter, 1)]: "Easter Monday",
    [isoDate(year, 5, 1)]: "Labour Day",
    [addDays(easter, 39)]: "Ascension Day",
    [addDays(easter, 50)]: "Whit Monday",
    [addDays(easter, 60)]: "Corpus Christi",
    [isoDate(year, 8, 15)]: "Assumption Day",
    [isoDate(year, 10, 3)]: "German Unity Day",
    [isoDate(year, 11, 1)]: "All Saints' Day",
    [isoDate(year, 12, 25)]: "Christmas Day",
    [isoDate(year, 12, 26)]: "Boxing Day",
  };
  return named[iso] ?? null;
}

function windowContains(open: string, close: string, time: string): boolean {
  const needle = minutesOf(time);
  const start = minutesOf(open);
  let end = minutesOf(close);
  if (end <= start) end += 24 * 60;
  const probe = needle < start && end > 24 * 60 ? needle + 24 * 60 : needle;
  return probe >= start && probe < end;
}

export interface ResolvedHours {
  ranges: { open: string; close: string }[] | null;
  holidayName: string | null;
  /** A public holiday whose hours were not stored. */
  holidayUnconfirmed: boolean;
  source: "special" | "holiday" | "weekday";
}

export function resolvedHours(hours: OpeningHours, iso: string): ResolvedHours {
  const holidayName = publicHoliday(iso);
  if (hours.special && Object.prototype.hasOwnProperty.call(hours.special, iso)) {
    return { ranges: hours.special[iso] ?? null, holidayName, holidayUnconfirmed: false, source: "special" };
  }
  if (holidayName) {
    const policy = hours.holidayPolicy ?? "unknown";
    if (policy === "closed") return { ranges: null, holidayName, holidayUnconfirmed: false, source: "holiday" };
    if (policy === "as_usual") return { ranges: hours[weekdayOf(iso)] ?? null, holidayName, holidayUnconfirmed: false, source: "holiday" };
    return { ranges: null, holidayName, holidayUnconfirmed: true, source: "holiday" };
  }
  return { ranges: hours[weekdayOf(iso)] ?? null, holidayName: null, holidayUnconfirmed: false, source: "weekday" };
}

/** True when `time` falls inside a service window. Windows may cross midnight. */
export function isOpenAt(hours: OpeningHours, isoDateValue: string, time: string): boolean {
  const ranges = resolvedHours(hours, isoDateValue).ranges;
  if (!ranges || ranges.length === 0) return false;
  return ranges.some((range) => windowContains(range.open, range.close, time));
}

export function serviceRanges(hours: OpeningHours, isoDateValue: string) {
  return resolvedHours(hours, isoDateValue).ranges ?? [];
}

function formatWindows(ranges: { open: string; close: string }[] | null): string {
  if (!ranges || ranges.length === 0) return "";
  return ranges.map((range) => `${range.open}–${range.close}`).join(", ");
}

export interface PlaceStatus {
  flag: "Open" | "Closed";
  timings: string;
  holidayName: string | null;
  note: string | null;
}

/** Open or closed at `at`, using Europe/Berlin and Munich public holidays. */
export function placeStatus(hours: OpeningHours, at: Date = new Date(), timeZone = LAUNCH_TIMEZONE): PlaceStatus {
  const now = zonedParts(at, timeZone);
  const today = resolvedHours(hours, now.isoDate);
  const windows = formatWindows(today.ranges);
  const usual = formatWindows(hours[now.weekday] ?? null);
  const openNow = Boolean(today.ranges?.some((range) => windowContains(range.open, range.close, now.time)));

  if (today.holidayUnconfirmed) {
    return {
      flag: "Closed",
      timings: usual ? `Usual ${DAY_NAMES[now.weekday]} hours ${usual}` : "No weekly hours listed",
      holidayName: today.holidayName,
      note: "Holiday hours are not listed. Check before you go.",
    };
  }

  if (openNow) {
    const current = today.ranges?.find((range) => windowContains(range.open, range.close, now.time));
    return {
      flag: "Open",
      timings: current ? `Until ${current.close}${windows ? ` · today ${windows}` : ""}` : windows,
      holidayName: today.holidayName,
      note: today.holidayName ? "Open on the hours listed for this public holiday." : null,
    };
  }

  const later = today.ranges?.find((range) => minutesOf(range.open) > minutesOf(now.time));
  if (later) {
    return {
      flag: "Closed",
      timings: `Opens today at ${later.open}${windows ? ` · ${windows}` : ""}`,
      holidayName: today.holidayName,
      note: today.holidayName && today.source === "holiday" && !today.ranges ? null : today.holidayName ? "Hours listed for this public holiday." : null,
    };
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDate = addDays(now.isoDate, offset);
    const next = resolvedHours(hours, nextDate);
    const first = next.ranges?.[0];
    if (!first || next.holidayUnconfirmed) continue;
    const when = offset === 1 ? "tomorrow" : DAY_NAMES[weekdayOf(nextDate)];
    return {
      flag: "Closed",
      timings: `Opens ${when} at ${first.open}`,
      holidayName: today.holidayName,
      note: today.holidayName && !today.ranges ? "Closed on this public holiday." : today.holidayName ? "Closed for the rest of today." : null,
    };
  }

  return {
    flag: "Closed",
    timings: windows || (today.holidayName ? "Closed today" : "Closed today"),
    holidayName: today.holidayName,
    note: today.holidayName ? "Closed on this public holiday." : null,
  };
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface BookingHold {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  status: string;
}

/**
 * Build 30-minute reservation slots from opening hours.
 * A slot has four covers of capacity. Seeded occupancy makes the book feel real
 * without a live reservation provider. Confirmed bookings consume capacity.
 */
export function generateSlots(input: {
  restaurantId: string;
  hours: OpeningHours;
  date: string;
  partySize: number;
  holds?: BookingHold[];
}): Slot[] {
  const ranges = serviceRanges(input.hours, input.date);
  const slots: Slot[] = [];
  for (const range of ranges) {
    let cursor = minutesOf(range.open);
    let end = minutesOf(range.close);
    if (end <= cursor) end += 24 * 60;
    while (cursor + 90 <= end) {
      const minutes = cursor % (24 * 60);
      const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const held = (input.holds ?? [])
        .filter(
          (hold) =>
            hold.restaurantId === input.restaurantId &&
            hold.date === input.date &&
            hold.time === time &&
            hold.status !== "cancelled",
        )
        .reduce((sum, hold) => sum + hold.partySize, 0);
      const seeded =
        hashString(`${input.restaurantId}|${input.date}|${time}`) % 5 === 0
          ? 4
          : hashString(`${input.restaurantId}|${time}`) % 3;
      const taken = seeded + held;
      const capacity = 4;
      slots.push({
        time,
        partySize: input.partySize,
        available: input.partySize <= capacity && taken + input.partySize <= capacity,
      });
      cursor += 30;
    }
  }
  return slots;
}

export interface FeatureSwitch {
  key: string;
  enabled: boolean;
}

export function featureEnabled(flags: FeatureSwitch[], key: string, whenMissing: boolean): boolean {
  const row = flags.find((flag) => flag.key === key);
  return row ? row.enabled : whenMissing;
}

/** The feature flag can turn a tool off. Plus is required only after premium_limits is on. */
export function plusFeatureAccess(
  flags: FeatureSwitch[],
  plan: string,
  featureKey: string,
): { ok: true } | { ok: false; reason: "disabled" | "plus" } {
  if (!featureEnabled(flags, featureKey, true)) return { ok: false, reason: "disabled" };
  if (featureEnabled(flags, "premium_limits", false) && plan !== "plus") return { ok: false, reason: "plus" };
  return { ok: true };
}

const SPEECH_LOCALES: Record<string, string> = {
  en: "en-GB",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
  zh: "zh-CN",
  hi: "hi-IN",
};

export function speechLocale(language: string): string {
  const base = language.trim().toLowerCase().split("-")[0] || "en";
  return SPEECH_LOCALES[base] ?? "en-GB";
}

const MENU_HEADINGS =
  /^(starters?|appetizers?|mains?|main courses?|entrees?|entrées?|desserts?|drinks?|beverages?|wines?|sides?|soups?|salads?|vorspeisen|vorspeise|hauptgerichte|hauptgang|nachspeisen|nachspeise|getränke|getranke|suppen|salate|beilagen|speisekarte|menu|menü)$/i;

const MENU_PRICE =
  /(?:(?:\s|\.{2,}|[·•])+(?:€|eur|\$)?\s*|(?:€|\$)\s*)\d{1,4}(?:[.,]\d{1,2}|[.,][-–—])?\s*(?:€|eur)?\s*$/i;

const MENU_BULLET = /^(?:[-–—*•·]|\d{1,2}[.)])\s+/;

/** Turn OCR text into dish lines. Prices, headings, and blank rows are dropped. Nothing is added. */
export function menuLinesFromOcr(raw: string): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const part of raw.split(/\n+/)) {
    const line = part
      .replace(/\s+/g, " ")
      .trim()
      .replace(MENU_BULLET, "")
      .replace(MENU_PRICE, "")
      .replace(/[.\s·•]{2,}$/g, "")
      .trim();
    if (line.length < 3 || line.length > 160) continue;
    if (MENU_HEADINGS.test(line)) continue;
    if (!/[A-Za-zÀ-ÿ]/.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
    if (lines.length >= 40) break;
  }
  return lines;
}

export function nearestSlots(slots: Slot[], time: string | null, windowMinutes: number): Slot[] {
  const open = slots.filter((slot) => slot.available);
  if (!time) return open.slice(0, 4);
  const target = minutesOf(time);
  return open
    .filter((slot) => Math.abs(minutesOf(slot.time) - target) <= windowMinutes)
    .sort((a, b) => Math.abs(minutesOf(a.time) - target) - Math.abs(minutesOf(b.time) - target));
}

export function mealWindow(meal: "breakfast" | "lunch" | "dinner" | "late"): { start: string; end: string } {
  switch (meal) {
    case "breakfast":
      return { start: "07:30", end: "11:00" };
    case "lunch":
      return { start: "11:30", end: "15:00" };
    case "late":
      return { start: "21:30", end: "23:59" };
    default:
      return { start: "17:30", end: "22:00" };
  }
}

export function slotsInRange(slots: Slot[], start: string, end: string): Slot[] {
  const a = minutesOf(start);
  const b = minutesOf(end);
  return slots.filter((slot) => {
    const t = minutesOf(slot.time);
    return slot.available && t >= a && t <= b;
  });
}

export function referralCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  const bytes = new Uint8Array(8);
  const cryptoObj = (globalThis as unknown as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } }).crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out;
}

export function publicUser<T extends { passwordHash?: unknown }>(user: T): Omit<T, "passwordHash"> {
  const copy = { ...user };
  delete copy.passwordHash;
  return copy;
}

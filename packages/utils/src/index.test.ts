import { describe, expect, it } from "vitest";
import { placeCategory } from "@dineai/config";
import { addDays, applyRefinement, easterSunday, generateSlots, haversineKm, isOpenAt, MARIENPLATZ, menuLinesFromOcr, paginate, placeStatus, plusFeatureAccess, publicHoliday, reservationNote, reservationPolicyOf, reservationTemplateMessage, SPECIAL_REQUEST_MARK, speechLocale, tablePathOf, weekdayOf } from "./index";
import type { OpeningHours } from "@dineai/types";

const hours: OpeningHours = {
  mon: [{ open: "18:00", close: "23:00" }],
  tue: [{ open: "18:00", close: "23:00" }],
  wed: [{ open: "18:00", close: "23:00" }],
  thu: [{ open: "18:00", close: "23:00" }],
  fri: [{ open: "18:00", close: "23:30" }],
  sat: [{ open: "18:00", close: "23:30" }],
  sun: null,
};

describe("refinement chips", () => {
  const intent = {
    rawQuery: "dinner",
    budgetMax: 80,
    features: [] as string[],
    neighborhood: null as string | null,
    maxDistanceKm: null as number | null,
  };

  it("lowers the ceiling and keeps a floor", () => {
    expect(applyRefinement(intent, "cheaper").budgetMax).toBe(60);
    expect(applyRefinement({ ...intent, budgetMax: 16 }, "cheaper").budgetMax).toBe(15);
    expect(applyRefinement({ ...intent, budgetMax: null }, "cheaper").budgetMax).toBe(45);
  });

  it("pins Marienplatz, outdoor seating, and a short walk", () => {
    const outdoor = applyRefinement(intent, "outdoor");
    expect(outdoor.features).toContain("outdoor");
    expect(outdoor.rawQuery).toContain("outdoor seating");
    const square = applyRefinement(intent, "marienplatz");
    expect(square.neighborhood).toBe("Altstadt");
    expect(square.maxDistanceKm).toBe(2);
    expect(MARIENPLATZ.latitude).toBeCloseTo(48.137, 2);
    expect(applyRefinement(intent, "walking").maxDistanceKm).toBe(1.2);
  });
});

describe("geo and dates", () => {
  it("measures a short walk across Marienplatz", () => {
    const km = haversineKm(
      { latitude: 48.1374, longitude: 11.5755 },
      { latitude: 48.1395, longitude: 11.5805 },
    );
    expect(km).toBeGreaterThan(0.2);
    expect(km).toBeLessThan(0.6);
  });

  it("rolls a calendar date without timezone drift", () => {
    expect(addDays("2026-10-07", 1)).toBe("2026-10-08");
    expect(weekdayOf("2026-10-07")).toBe("wed");
  });
});

describe("opening hours", () => {
  it("knows when a kitchen is closed", () => {
    expect(isOpenAt(hours, "2026-10-11", "19:30")).toBe(false);
    expect(isOpenAt(hours, "2026-10-07", "19:30")).toBe(true);
    expect(isOpenAt(hours, "2026-10-07", "12:00")).toBe(false);
  });

  it("names Munich public holidays and keeps Easter in 2026", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(publicHoliday("2026-10-03")).toBe("German Unity Day");
    expect(publicHoliday("2026-12-25")).toBe("Christmas Day");
    expect(publicHoliday("2026-10-07")).toBeNull();
  });

  it("does not claim a kitchen is open when holiday hours are unknown", () => {
    const status = placeStatus(hours, new Date("2026-10-03T17:30:00.000Z"));
    expect(status.flag).toBe("Closed");
    expect(status.holidayName).toBe("German Unity Day");
    expect(status.note).toMatch(/not listed/i);
  });

  it("follows an explicit holiday closure and a walk-in policy", () => {
    const closed: OpeningHours = { ...hours, holidayPolicy: "closed" };
    const status = placeStatus(closed, new Date("2026-10-03T17:30:00.000Z"));
    expect(status.flag).toBe("Closed");
    expect(status.note).toMatch(/public holiday/i);
    expect(isOpenAt(closed, "2026-10-03", "19:30")).toBe(false);
    expect(reservationPolicyOf({ features: ["reservation-not-required"], cuisines: ["bakery"] })).toBe("not_required");
    expect(reservationPolicyOf({ cuisines: ["cafe"] })).toBe("not_required");
    expect(reservationPolicyOf({ features: ["reservation-optional"], cuisines: ["spanish"] })).toBe("optional");
    expect(reservationNote("not_required")).toMatch(/not required/i);
  });

  it("offers bookable slots and respects holds", () => {
    const open = generateSlots({
      restaurantId: "11111111-1111-4111-8111-111111111001",
      hours,
      date: "2026-10-07",
      partySize: 2,
    });
    expect(open.length).toBeGreaterThan(3);
    const blocked = generateSlots({
      restaurantId: "11111111-1111-4111-8111-111111111001",
      hours,
      date: "2026-10-07",
      partySize: 2,
      holds: open
        .filter((slot) => slot.available)
        .slice(0, 1)
        .map((slot) => ({
          restaurantId: "11111111-1111-4111-8111-111111111001",
          date: "2026-10-07",
          time: slot.time,
          partySize: 8,
          status: "confirmed",
        })),
    });
    const target = open.find((slot) => slot.available);
    expect(blocked.find((slot) => slot.time === target?.time)?.available).toBe(false);
  });
});

describe("reservation templates", () => {
  const input = {
    restaurantName: "Namaste",
    date: "2026-10-12",
    time: "19:30",
    partySize: 4,
    guestName: "Ven",
    specialRequests: "Window table",
    channel: "whatsapp" as const,
  };

  it("ends every occasion with a bold special-request line", () => {
    for (const id of ["birthday", "anniversary", "general", "lunch", "dinner"] as const) {
      const message = reservationTemplateMessage(id, input).message;
      expect(message.endsWith("Thank you!")).toBe(true);
      expect(message).toContain(`${SPECIAL_REQUEST_MARK} Window table`);
      expect(message.indexOf(SPECIAL_REQUEST_MARK)).toBeGreaterThan(message.indexOf("Guests:"));
    }
    expect(reservationTemplateMessage("general", input).message).toContain("for 4 persons");
    expect(reservationTemplateMessage("lunch", input).message).toContain("for lunch");
    expect(reservationTemplateMessage("dinner", { ...input, channel: "email" }).subject).toContain("Dinner reservation");
  });
});

describe("table path", () => {
  const fine = { features: [] as string[], cuisines: ["french"] };
  const bakery = { features: ["reservation-not-required"], cuisines: ["bakery"] };
  const bar = { features: ["reservation-optional"], cuisines: ["bar"] };

  it("prefers a walk-in, then a real contact, and never invents one", () => {
    expect(tablePathOf(bakery, { phoneAvailable: true, phone: "+498900" }, true)).toEqual({
      path: "walk_in",
      label: "Walk in. Reservation not required.",
    });
    expect(tablePathOf(fine, { bookingAvailable: true }, true).path).toBe("direct");
    expect(tablePathOf(fine, { bookingAvailable: false, whatsappAvailable: true, whatsappNumber: "+498901" }, true).path).toBe("whatsapp");
    expect(tablePathOf(fine, { bookingAvailable: false, emailAvailable: true, email: "desk@example.com" }, false).path).toBe("email");
    expect(tablePathOf(fine, { bookingAvailable: false, phoneAvailable: true, phone: "+498902" }, false).path).toBe("phone");
    expect(tablePathOf(bar, null, false).path).toBe("walk_in");
    expect(tablePathOf(fine, { bookingAvailable: false, whatsappAvailable: true, whatsappNumber: null }, false)).toEqual({
      path: "ask",
      label: "See opening hours",
    });
  });
});

describe("lists", () => {
  it("pages ten items at a time and clamps the page", () => {
    const rows = Array.from({ length: 25 }, (_, index) => index + 1);
    const first = paginate(rows, 1, 10);
    expect(first.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(first.pages).toBe(3);
    const last = paginate(rows, 9, 10);
    expect(last.page).toBe(3);
    expect(last.items).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(rows, 1, 7).pageSize).toBe(10);
  });

  it("reads a place category from the field or from features", () => {
    expect(placeCategory({ category: "Cafés" })).toBe("cafe");
    expect(placeCategory({ features: ["bar", "wine"] })).toBe("bar");
    expect(placeCategory({ features: ["wine"] })).toBe("restaurant");
    expect(placeCategory({ category: "restaurant", features: ["cafe"] })).toBe("restaurant");
  });
});

describe("speech locale", () => {
  it("maps the app languages and keeps an unknown language in English", () => {
    expect(speechLocale("de")).toBe("de-DE");
    expect(speechLocale("en-US")).toBe("en-GB");
    expect(speechLocale("zh-Hans")).toBe("zh-CN");
    expect(speechLocale("")).toBe("en-GB");
    expect(speechLocale("ja")).toBe("en-GB");
  });
});

describe("menu lines", () => {
  it("keeps dish names and drops prices, headings, and duplicates", () => {
    const lines = menuLinesFromOcr(
      ["STARTERS", "12", "• Burrata, tomato, basil    14", "Walnut tart ........ 9,50", "Comté soufflé €11", "Comté soufflé €11", "Hauptgerichte"].join("\n"),
    );
    expect(lines).toEqual(["Burrata, tomato, basil", "Walnut tart", "Comté soufflé"]);
  });

  it("leaves a number that belongs to the dish", () => {
    expect(menuLinesFromOcr("12-hour brisket")).toEqual(["12-hour brisket"]);
  });
});

describe("plus feature access", () => {
  const flags = [
    { key: "menu_scanner", enabled: true },
    { key: "premium_limits", enabled: false },
  ];

  it("stays open until the free-search cap is on", () => {
    expect(plusFeatureAccess(flags, "free", "menu_scanner")).toEqual({ ok: true });
    expect(plusFeatureAccess([{ key: "premium_limits", enabled: true }], "plus", "menu_scanner")).toEqual({ ok: true });
  });

  it("asks for Plus or stops when the flag is off", () => {
    expect(plusFeatureAccess([{ key: "menu_scanner", enabled: true }, { key: "premium_limits", enabled: true }], "free", "menu_scanner")).toEqual({
      ok: false,
      reason: "plus",
    });
    expect(plusFeatureAccess([{ key: "menu_scanner", enabled: false }], "plus", "menu_scanner")).toEqual({ ok: false, reason: "disabled" });
  });
});

/**
 * AI Reservation Assistant
 *
 * Generates WhatsApp and email reservation message drafts from parsed intent + user profile.
 * Never fabricates contact details. Always requires explicit user confirmation before sending.
 *
 * Architecture:
 *   AI Search → Best Restaurants → Availability?
 *       ↓            ↓                 ↓
 *   WhatsApp      Email             Direct booking
 *       └──────── User confirmation ──────────┘
 *                        ↓
 *                   Restaurant
 */

import { z } from "zod";
import type { Intent } from "@dineai/types";
import { formatLongDate, reservationTemplateMessage, type ReservationTemplateId } from "@dineai/utils";
import type { RestaurantContact, UserContactPreferences } from "../domain";
import { callLLM, isLLMAvailable } from "./llm-client";

// ── Input schema ──────────────────────────────────────────────────────────────

export const DraftMessageInputSchema = z.object({
  restaurantName: z.string().min(1),
  intent: z.object({
    rawQuery: z.string(),
    occasion: z.string().nullable(),
    partySize: z.number().nullable(),
    date: z.string().nullable(),
    time: z.string().nullable(),
    atmospheres: z.array(z.string()),
    features: z.array(z.string()),
  }),
  date: z.string().nullable(),        // ISO YYYY-MM-DD
  time: z.string().nullable(),        // HH:MM
  partySize: z.number().int().min(1),
  specialRequests: z.string().optional(),
  channel: z.enum(["whatsapp", "email"]),
  template: z.enum(["birthday", "anniversary", "general", "lunch", "dinner"]).optional(),
  userPrefs: z.object({
    reservationName: z.string(),
    reservationEmail: z.string().optional(),
    reservationPhone: z.string().optional(),
  }).optional(),
});
export type DraftMessageInput = z.infer<typeof DraftMessageInputSchema>;

/** The guest's own name, email, and phone. Company addresses are left out of the draft. */
export function guestIdentity(prefs: UserContactPreferences | null | undefined): DraftMessageInput["userPrefs"] | undefined {
  if (!prefs) return undefined;
  const email = prefs.reservationEmail?.trim() ?? "";
  const blocked = /@dineai\.(com|app)$/i.test(email);
  return {
    reservationName: prefs.reservationName?.trim() || "Guest",
    reservationEmail: !email || blocked ? undefined : email,
    reservationPhone: prefs.reservationPhone?.trim() || undefined,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function humanDate(isoDate: string | null): string {
  if (!isoDate) return "a date to be confirmed";
  try {
    return formatLongDate(isoDate);
  } catch {
    return isoDate;
  }
}

function humanTime(t: string | null): string {
  return t ?? "a time to be confirmed";
}

function buildSpecialLine(intent: DraftMessageInput["intent"], extra?: string): string {
  const parts: string[] = [];
  if (intent.occasion) parts.push(intent.occasion);
  const prefs = [...intent.atmospheres, ...intent.features].filter(Boolean);
  if (prefs.length > 0) parts.push(prefs.slice(0, 2).join(", ") + " setting preferred");
  if (extra?.trim()) parts.push(extra.trim());
  return parts.join(". ");
}

// ── Fallback template generators (no LLM) ────────────────────────────────────

function whatsappTemplate(input: DraftMessageInput): string {
  const name = input.userPrefs?.reservationName || "a guest";
  const date = humanDate(input.date);
  const time = humanTime(input.time);
  const special = buildSpecialLine(input.intent, input.specialRequests);

  let msg = `Hello,\n\nI would like to make a reservation at ${input.restaurantName}.\n\nDate: ${date}\nTime: ${time}\nGuests: ${input.partySize}\nName: ${name}`;
  if (input.userPrefs?.reservationPhone) msg += `\nPhone: ${input.userPrefs.reservationPhone}`;

  if (special) {
    msg += `\n\n${special.charAt(0).toUpperCase() + special.slice(1)}.`;
  }

  msg += `\n\nCould you please confirm whether a table is available?\n\nThank you!`;
  return msg;
}

function emailSubjectTemplate(input: DraftMessageInput): string {
  const date = humanDate(input.date);
  const time = humanTime(input.time);
  return `Reservation request for ${input.partySize} \u2014 ${date} at ${time}`;
}

function emailBodyTemplate(input: DraftMessageInput): string {
  const name = input.userPrefs?.reservationName || "a guest";
  const date = humanDate(input.date);
  const time = humanTime(input.time);
  const special = buildSpecialLine(input.intent, input.specialRequests);

  let body = `Dear ${input.restaurantName} team,\n\nI would like to request a reservation for ${input.partySize} ${input.partySize === 1 ? "person" : "people"} on ${date} at ${time}.`;

  if (special) {
    body += `\n\n${special.charAt(0).toUpperCase() + special.slice(1)}.`;
  }

  body += `\n\nName: ${name}\nGuests: ${input.partySize}\nDate: ${date}\nTime: ${time}`;

  if (input.userPrefs?.reservationEmail) {
    body += `\nEmail: ${input.userPrefs.reservationEmail}`;
  }
  if (input.userPrefs?.reservationPhone) {
    body += `\nPhone: ${input.userPrefs.reservationPhone}`;
  }

  body += `\n\nPlease let me know if this is available.\n\nMany thanks,\n${name}`;
  return body;
}

// ── LLM-enhanced generator ────────────────────────────────────────────────────

async function llmDraft(input: DraftMessageInput): Promise<{ message: string; subject: string }> {
  const special = buildSpecialLine(input.intent, input.specialRequests);
  const prompt =
    input.channel === "whatsapp"
      ? `Write a polite WhatsApp reservation request message for a restaurant named "${input.restaurantName}".
Details:
- Date: ${humanDate(input.date)}
- Time: ${humanTime(input.time)}
- Party size: ${input.partySize}
- Name: ${input.userPrefs?.reservationName || "Guest"}
${input.userPrefs?.reservationPhone ? `- Callback phone: ${input.userPrefs.reservationPhone}` : ""}
${special ? `- Special context: ${special}` : ""}
Requirements:
- Friendly but professional tone
- Ask the restaurant to confirm availability
- 3-6 sentences maximum
- End with "Thank you!"
- Do NOT invent contact details
Respond with only the message text, no preamble.`
      : `Write a polite email body for a restaurant reservation request to "${input.restaurantName}".
Details:
- Date: ${humanDate(input.date)}
- Time: ${humanTime(input.time)}
- Party size: ${input.partySize}
- Guest name: ${input.userPrefs?.reservationName || "Guest"}
${input.userPrefs?.reservationEmail ? `- Reply email: ${input.userPrefs.reservationEmail}` : ""}
${input.userPrefs?.reservationPhone ? `- Callback phone: ${input.userPrefs.reservationPhone}` : ""}
${special ? `- Special context: ${special}` : ""}
Requirements:
- Professional tone
- Include all details as a summary table at the end
- Ask if the slot is available
- Close with "Many thanks, [Name]"
- Do NOT invent contact details
Respond with only the email body, no subject line.`;

  const text = await callLLM(prompt, 400);

  if (input.channel === "whatsapp") {
    return { message: text, subject: "" };
  }
  return {
    message: text,
    subject: emailSubjectTemplate(input),
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface MessageDraft {
  message: string;
  subject: string;
  /** true = polished by LLM, false = template fallback */
  aiGenerated: boolean;
}

function withIdentity(message: string, prefs: DraftMessageInput["userPrefs"]): string {
  if (!prefs) return message;
  const lines: string[] = [];
  if (prefs.reservationEmail && !message.includes(prefs.reservationEmail)) lines.push(`Email: ${prefs.reservationEmail}`);
  if (prefs.reservationPhone && !message.includes(prefs.reservationPhone)) lines.push(`Phone: ${prefs.reservationPhone}`);
  if (lines.length === 0) return message;
  return `${message.trim()}\n\n${lines.join("\n")}`;
}

export async function draftReservationMessage(input: DraftMessageInput): Promise<MessageDraft> {
  if (input.template) {
    const built = reservationTemplateMessage(input.template as ReservationTemplateId, {
      restaurantName: input.restaurantName,
      date: input.date,
      time: input.time,
      partySize: input.partySize,
      guestName: input.userPrefs?.reservationName,
      phone: input.userPrefs?.reservationPhone,
      email: input.userPrefs?.reservationEmail,
      specialRequests: input.specialRequests,
      channel: input.channel,
    });
    return { message: built.message, subject: built.subject, aiGenerated: false };
  }
  if (await isLLMAvailable()) {
    try {
      const result = await llmDraft(input);
      return { ...result, message: withIdentity(result.message, input.userPrefs), aiGenerated: true };
    } catch {
      // fall through to template
    }
  }

  if (input.channel === "whatsapp") {
    return { message: whatsappTemplate(input), subject: "", aiGenerated: false };
  }
  return {
    message: emailBodyTemplate(input),
    subject: emailSubjectTemplate(input),
    aiGenerated: false,
  };
}

/**
 * Build a mailto: URL that opens the user's own email client.
 * Per the PRD, email must come FROM the user, not an admin address.
 */
export function buildMailtoUrl(contact: RestaurantContact, draft: MessageDraft): string {
  if (!contact.email) return "";
  const params = new URLSearchParams({
    subject: draft.subject,
    body: draft.message,
  });
  return `mailto:${encodeURIComponent(contact.email)}?${params.toString()}`;
}

/**
 * Build a wa.me deep-link for WhatsApp.
 * The user taps this to open WhatsApp with the pre-filled message.
 * Does NOT auto-send — the user must press Send in WhatsApp.
 */
export function buildWhatsAppUrl(contact: RestaurantContact, draft: MessageDraft): string {
  if (!contact.whatsappNumber) return "";
  const number = contact.whatsappNumber.replace(/\D/g, "");
  if (!number) return "";
  return `https://wa.me/${number}?text=${encodeURIComponent(draft.message)}`;
}

/**
 * Parse an intent + contact prefs into a DraftMessageInput.
 * Called by the API route after the user selects their date/time/party.
 */
export function buildDraftInput(opts: {
  restaurantName: string;
  intent: Partial<Intent>;
  date: string | null;
  time: string | null;
  partySize: number;
  specialRequests?: string;
  channel: "whatsapp" | "email";
  userPrefs?: UserContactPreferences | null;
}): DraftMessageInput {
  return {
    restaurantName: opts.restaurantName,
    intent: {
      rawQuery: opts.intent.rawQuery ?? "",
      occasion: opts.intent.occasion ?? null,
      partySize: opts.intent.partySize ?? null,
      date: opts.intent.date ?? null,
      time: opts.intent.time ?? null,
      atmospheres: opts.intent.atmospheres ?? [],
      features: opts.intent.features ?? [],
    },
    date: opts.date,
    time: opts.time,
    partySize: opts.partySize,
    specialRequests: opts.specialRequests,
    channel: opts.channel,
    userPrefs: opts.userPrefs
      ? {
          reservationName: opts.userPrefs.reservationName,
          reservationEmail: opts.userPrefs.reservationEmail || undefined,
          reservationPhone: opts.userPrefs.reservationPhone || undefined,
        }
      : undefined,
  };
}

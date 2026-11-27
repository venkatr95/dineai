"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  RESERVATION_TEMPLATE_NOTE,
  RESERVATION_TEMPLATES,
  SPECIAL_REQUEST_MARK,
  reservationNote,
  type ReservationPolicy,
  type ReservationTemplateId,
} from "@dineai/utils";
import { api, ApiError } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface RestaurantContact {
  restaurantId: string;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website: string | null;
  bookingAvailable: boolean;
  whatsappAvailable: boolean;
  emailAvailable: boolean;
  phoneAvailable: boolean;
  verifiedAt: string | null;
}

interface MessageDraft {
  message: string;
  subject: string;
  aiGenerated: boolean;
}

interface ReservationRequest {
  id: string;
  restaurantId: string;
  restaurantName: string;
  channel: string;
  status: string;
  requestedDate: string | null;
  requestedTime: string | null;
  partySize: number | null;
  createdAt: string;
}

type Channel = "direct" | "whatsapp" | "email" | "phone";

// ── Utilities ─────────────────────────────────────────────────────────────────

const STATUS_ICONS: Record<string, string> = {
  draft: "✏️",
  awaiting_user_approval: "✏️",
  opened_in_channel: "↗️",
  awaiting_confirmation: "💬",
  awaiting_restaurant_response: "💬",
  sent: "📨",
  confirmed: "✅",
  declined: "❌",
  expired: "⏰",
  cancelled: "🚫",
  failed: "⚠️",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  awaiting_user_approval: "Waiting for your approval",
  opened_in_channel: "Composer opened — not confirmed",
  awaiting_confirmation: "Awaiting confirmation",
  awaiting_restaurant_response: "Waiting for the restaurant",
  sent: "Delivery verified",
  confirmed: "Restaurant confirmed",
  failed: "Failed",
  declined: "Declined",
  expired: "Expired",
  cancelled: "Cancelled",
};

function MessageBody({ text, className }: { text: string; className?: string }) {
  const index = text.lastIndexOf(SPECIAL_REQUEST_MARK);
  if (index < 0) return <p className={`whitespace-pre-wrap ${className ?? ""}`}>{text}</p>;
  return (
    <p className={`whitespace-pre-wrap ${className ?? ""}`}>
      {text.slice(0, index)}
      <strong>Special request:</strong>
      {text.slice(index + SPECIAL_REQUEST_MARK.length)}
    </p>
  );
}

function TemplateChoices({
  selected,
  onPick,
}: {
  selected: ReservationTemplateId | null;
  onPick: (id: ReservationTemplateId) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-plum">Pre-defined templates</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {RESERVATION_TEMPLATES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPick(item.id)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              selected === item.id ? "border-plum bg-plum text-white" : "border-line text-plum"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">{RESERVATION_TEMPLATE_NOTE}</p>
    </div>
  );
}

function websiteHost(value: string): string {
  try {
    return new URL(value).host.replace(/^www\./, "");
  } catch {
    return value;
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  } catch {
    return iso;
  }
}

// ── Channel Picker ─────────────────────────────────────────────────────────────

export function ReservationChannelPicker({
  restaurantId,
  restaurantName,
  date,
  time,
  partySize,
  occasion,
  onBookOnline,
  reservationPolicy = "required",
  initialChannel,
}: {
  restaurantId: string;
  restaurantName: string;
  date: string | null;
  time: string | null;
  partySize: number;
  occasion?: string | null;
  onBookOnline: () => void;
  reservationPolicy?: ReservationPolicy;
  initialChannel?: "whatsapp" | "email" | "phone";
}) {
  const [contact, setContact] = useState<RestaurantContact | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const openedChannel = useRef(false);

  useEffect(() => {
    api<{ contact: RestaurantContact | null }>(`/api/restaurants/${restaurantId}/contact`)
      .then((res) => setContact(res.contact))
      .catch(() => setContact(null))
      .finally(() => setLoading(false));
  }, [restaurantId]);

  useEffect(() => {
    if (openedChannel.current || !initialChannel || !contact) return;
    const ready =
      (initialChannel === "whatsapp" && Boolean(contact.whatsappAvailable && contact.whatsappNumber)) ||
      (initialChannel === "email" && Boolean(contact.emailAvailable && contact.email)) ||
      (initialChannel === "phone" && Boolean(contact.phoneAvailable && contact.phone));
    if (!ready) return;
    openedChannel.current = true;
    setSelectedChannel(initialChannel);
  }, [contact, initialChannel]);

  if (loading) {
    return (
      <div className="animate-pulse rounded-[28px] bg-white p-5">
        <div className="h-6 w-40 rounded-full bg-peach" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-peach/50" />
          ))}
        </div>
      </div>
    );
  }

  if (selectedChannel === "phone") {
    return (
      <PhoneHandoff
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        phone={contact?.phone ?? ""}
        date={date}
        time={time}
        partySize={partySize}
        onBack={() => setSelectedChannel(null)}
      />
    );
  }

  if (selectedChannel === "whatsapp" || selectedChannel === "email") {
    return (
      <MessageDraftModal
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        contact={contact}
        channel={selectedChannel}
        date={date}
        time={time}
        partySize={partySize}
        occasion={occasion}
        onBack={() => setSelectedChannel(null)}
      />
    );
  }

  const hasOnlineBooking = contact?.bookingAvailable ?? true;
  const hasWhatsApp = contact?.whatsappAvailable && contact.whatsappNumber;
  const hasEmail = contact?.emailAvailable && contact.email;
  const hasPhone = contact?.phoneAvailable && contact.phone;

  return (
    <div className="rounded-[28px] bg-white p-5 shadow-card">
      <h2 className="serif text-2xl text-plum">
        {reservationPolicy === "not_required"
          ? "Walk in, or ask them to hold a table"
          : reservationPolicy === "optional"
            ? "Reservation is optional"
            : "How would you like to reserve?"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {reservationPolicy === "required"
          ? `Choose how to get your table at ${restaurantName}.`
          : reservationNote(reservationPolicy)}
      </p>

      <div className="mt-5 space-y-3">
        {/* Online booking */}
        <ChannelOption
          emoji="🟢"
          title="Book online"
          subtitle="Instant reservation"
          available={hasOnlineBooking}
          onClick={onBookOnline}
          recommended={reservationPolicy === "required" && hasOnlineBooking}
        />

        {/* WhatsApp */}
        <ChannelOption
          emoji="💬"
          title="WhatsApp"
          subtitle={
            hasWhatsApp
              ? `Message ${restaurantName}`
              : "WhatsApp not available"
          }
          available={Boolean(hasWhatsApp)}
          onClick={() => setSelectedChannel("whatsapp")}
        />

        {/* Email */}
        <ChannelOption
          emoji="✉️"
          title="Email"
          subtitle={
            hasEmail
              ? `Send to ${contact?.email}`
              : "Email not available"
          }
          available={Boolean(hasEmail)}
          onClick={() => setSelectedChannel("email")}
        />

        {/* Phone */}
        {hasPhone ? (
          <ChannelOption
            emoji="☎️"
            title="Call"
            subtitle={contact?.phone ?? ""}
            available
            onClick={() => setSelectedChannel("phone")}
          />
        ) : null}

        {contact?.website ? (
          <a
            className="block rounded-2xl border border-line px-4 py-3 text-sm text-plum underline"
            href={contact.website}
            target="_blank"
            rel="noopener noreferrer"
          >
            Website · {websiteHost(contact.website)}
          </a>
        ) : null}
      </div>

      {contact?.verifiedAt && (
        <p className="mt-4 text-xs text-muted">
          ✓ Contact verified {formatDate(contact.verifiedAt)}
        </p>
      )}
    </div>
  );
}

function ChannelOption({
  emoji,
  title,
  subtitle,
  available,
  onClick,
  recommended,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  available: boolean;
  onClick: () => void;
  recommended?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!available}
      onClick={onClick}
      className={`flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition
        ${
          available
            ? "border-line hover:border-plum/40 hover:bg-peach/20 cursor-pointer"
            : "border-dashed border-line/40 opacity-40 cursor-not-allowed"
        }`}
    >
      <span className="text-2xl">{emoji}</span>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <p className="font-medium text-plum">{title}</p>
          {recommended && available && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">Recommended</span>
          )}
        </div>
        <p className="text-sm text-muted">{subtitle}</p>
      </div>
      {available && <span className="text-muted">→</span>}
    </button>
  );
}

function PhoneHandoff({
  restaurantId,
  restaurantName,
  phone,
  date,
  time,
  partySize,
  onBack,
}: {
  restaurantId: string;
  restaurantName: string;
  phone: string;
  date: string | null;
  time: string | null;
  partySize: number;
  onBack: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const script = `Hello, I would like a table at ${restaurantName}${date ? ` on ${date}` : ""}${time ? ` at ${time}` : ""} for ${partySize}.`;

  async function record() {
    if (!confirmed || done) return;
    try {
      await api("/api/reservation-requests", {
        method: "POST",
        body: JSON.stringify({
          restaurantId,
          approved: true,
          channel: "phone",
          recipient: phone,
          message: script,
          requestedDate: date,
          requestedTime: time,
          partySize,
        }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record the call.");
    }
  }

  return (
    <div className="rounded-[28px] bg-white p-5 shadow-card">
      <button type="button" onClick={onBack} className="text-sm text-muted">← Back</button>
      <h2 className="serif mt-3 text-2xl text-plum">Call {restaurantName}</h2>
      <p className="mt-2 text-sm text-muted">DineAI does not place the call. You open the phone and speak yourself.</p>
      <p className="mt-4 font-medium text-plum">{phone}</p>
      <p className="mt-3 rounded-2xl bg-ivory p-3 text-sm leading-relaxed">{script}</p>
      <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4 accent-plum" />
        <span>I will call myself. DineAI only records that I opened the phone. The restaurant has not confirmed.</span>
      </label>
      <a
        href={`tel:${phone}`}
        onClick={() => void record()}
        className={`mt-4 block w-full rounded-full py-3 text-center text-sm font-medium text-white ${confirmed ? "bg-plum" : "pointer-events-none bg-plum/40"}`}
      >
        Open the phone
      </a>
      {done ? <p className="mt-3 text-sm text-muted">Recorded as opened in the phone app. This is not a confirmation.</p> : null}
      {error ? <p className="mt-3 text-sm text-coral">{error}</p> : null}
    </div>
  );
}

// ── Message Draft Modal ───────────────────────────────────────────────────────

function MessageDraftModal({
  restaurantId,
  restaurantName,
  contact,
  channel,
  date,
  time,
  partySize,
  occasion,
  onBack,
}: {
  restaurantId: string;
  restaurantName: string;
  contact: RestaurantContact | null;
  channel: "whatsapp" | "email";
  date: string | null;
  time: string | null;
  partySize: number;
  occasion?: string | null;
  onBack: () => void;
}) {
  const [step, setStep] = useState<"details" | "draft" | "confirm" | "done">("details");
  const [templateId, setTemplateId] = useState<ReservationTemplateId | null>(null);
  const [specialRequests, setSpecialRequests] = useState(occasion || "");
  const [draft, setDraft] = useState<MessageDraft | null>(null);
  const [mailtoUrl, setMailtoUrl] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [editedMessage, setEditedMessage] = useState("");
  const [editedSubject, setEditedSubject] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if ((occasion || "").trim()) return;
    let active = true;
    api<{ prefs: { defaultSpecialRequests?: string } | null }>("/api/contact-preferences")
      .then((result) => {
        const saved = result.prefs?.defaultSpecialRequests?.trim() ?? "";
        if (active && saved) setSpecialRequests((current) => (current.trim() ? current : saved));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [occasion]);

  const generateDraft = useCallback(async (template: ReservationTemplateId) => {
    setTemplateId(template);
    setGenerating(true);
    setError(null);
    try {
      const result = await api<{ draft: MessageDraft; mailtoUrl: string | null; whatsappUrl: string | null }>(
        "/api/reservation-draft",
        {
          method: "POST",
          body: JSON.stringify({
            restaurantId,
            restaurantName,
            intent: {
              rawQuery: `Reservation at ${restaurantName}`,
              occasion: template,
              partySize,
              date,
              time,
              atmospheres: [],
              features: [],
            },
            date,
            time,
            partySize,
            specialRequests,
            channel,
            template,
          }),
        }
      );
      setDraft(result.draft);
      setMailtoUrl(result.mailtoUrl);
      setWhatsappUrl(result.whatsappUrl);
      setEditedMessage(result.draft.message);
      setEditedSubject(result.draft.subject);
      setStep("draft");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not generate draft.");
    } finally {
      setGenerating(false);
    }
  }, [restaurantId, restaurantName, specialRequests, partySize, date, time, channel]);

  function pickTemplate(id: ReservationTemplateId) {
    void generateDraft(id);
  }

  async function send() {
    if (!confirmed) return;
    setSending(true);
    try {
      await api("/api/reservation-requests", {
        method: "POST",
        body: JSON.stringify({
          restaurantId,
          approved: true,
          channel,
          recipient: channel === "whatsapp" ? contact?.whatsappNumber : contact?.email,
          message: editedMessage,
          subject: editedSubject,
          requestedDate: date,
          requestedTime: time,
          partySize,
          specialRequests,
        }),
      });
      setStep("done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the request.");
    } finally {
      setSending(false);
    }
  }

  const channelIcon = channel === "whatsapp" ? "💬" : channel === "email" ? "✉️" : "☎️";
  const channelLabel = channel === "whatsapp" ? "WhatsApp" : channel === "email" ? "Email" : "Phone";

  return (
    <div className="rounded-[28px] bg-white p-5 shadow-card">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} className="text-sm text-muted hover:text-plum">
          ← Back
        </button>
        <h2 className="serif text-2xl text-plum">
          {channelIcon} {channelLabel} reservation
        </h2>
      </div>

      {/* Step: details */}
      {step === "details" && (
        <div className="mt-5 space-y-4">
          <div className="rounded-2xl bg-peach/30 p-4 text-sm">
            <p className="font-medium text-plum">{restaurantName}</p>
            <p className="mt-1 text-muted">
              {date ? formatDate(date) : "Date TBC"} · {time ?? "Time TBC"} · {partySize} guests
            </p>
          </div>
          <label className="block text-sm">
            Special requests <span className="text-muted">(optional)</span>
            <textarea
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Window table, dietary requirements…"
              rows={3}
              className="mt-1 w-full resize-none rounded-2xl border border-line px-3 py-2"
            />
          </label>
          <TemplateChoices selected={templateId} onPick={pickTemplate} />
          {error && <p className="text-sm text-coral">{error}</p>}
          <p className="text-sm text-muted">{generating ? "Drafting message…" : "Choose a template to fill the message."}</p>
        </div>
      )}

      {/* Step: review draft */}
      {step === "draft" && draft && (
        <div className="mt-5 space-y-4">
          <TemplateChoices selected={templateId} onPick={pickTemplate} />
          <MessageBody text={editedMessage} className="rounded-2xl bg-ivory p-3 text-sm leading-relaxed" />

          {channel === "email" && (
            <label className="block text-sm">
              Subject
              <input
                value={editedSubject}
                onChange={(e) => setEditedSubject(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
              />
            </label>
          )}

          <label className="block text-sm">
            Message
            <textarea
              value={editedMessage}
              onChange={(e) => setEditedMessage(e.target.value)}
              rows={channel === "email" ? 10 : 7}
              className="mt-1 w-full resize-none rounded-2xl border border-line px-3 py-2 font-mono text-sm leading-relaxed"
            />
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep("details")}
              className="flex-1 rounded-full border border-line py-2 text-sm"
            >
              Edit details
            </button>
            <button
              type="button"
              onClick={() => setStep("confirm")}
              className="flex-1 rounded-full bg-coral py-2 text-sm text-white"
            >
              Review &amp; send →
            </button>
          </div>
        </div>
      )}

      {/* Step: confirm */}
      {step === "confirm" && (
        <div className="mt-5 space-y-4">
          <div className="rounded-2xl border-2 border-plum/20 bg-ivory p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Send this reservation request?
            </p>
            <p className="mt-2 font-medium text-plum">To: {restaurantName}</p>
            <p className="text-sm text-muted">
              {channel === "whatsapp" && contact?.whatsappNumber
                ? `WhatsApp: ${contact.whatsappNumber}`
                : channel === "email" && contact?.email
                ? `Email: ${contact.email}`
                : ""}
            </p>
            <div className="mt-3 rounded-xl bg-white p-3">
              {channel === "email" && editedSubject && (
                <p className="mb-2 text-xs font-medium text-muted">Subject: {editedSubject}</p>
              )}
              <MessageBody text={editedMessage} className="text-sm leading-relaxed" />
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-plum"
            />
            <span>I will send this myself. DineAI only records that I opened WhatsApp or email. It is not a confirmed reservation.</span>
          </label>

          {/* Channel-specific action buttons */}
          {channel === "whatsapp" && whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={send}
              className={`block w-full rounded-full py-3 text-center text-sm font-medium text-white transition
                ${confirmed ? "bg-[#25D366]" : "pointer-events-none bg-[#25D366]/40"}`}
            >
              💬 Open WhatsApp to send
            </a>
          )}

          {channel === "email" && mailtoUrl && (
            <a
              href={mailtoUrl}
              onClick={send}
              className={`block w-full rounded-full py-3 text-center text-sm font-medium text-white transition
                ${confirmed ? "bg-plum" : "pointer-events-none bg-plum/40"}`}
            >
              ✉️ Open email client to send
            </a>
          )}

          {!whatsappUrl && !mailtoUrl ? (
            <p className="text-sm text-muted">This house has no WhatsApp number or email on file, so there is nothing to open.</p>
          ) : null}

          {error && <p className="text-sm text-coral">{error}</p>}

          <button type="button" onClick={() => setStep("draft")} className="w-full text-sm text-muted">
            ← Back to message
          </button>
        </div>
      )}

      {/* Step: done */}
      {step === "done" && (
        <div className="mt-6 text-center">
          <p className="text-5xl">📨</p>
          <h3 className="serif mt-4 text-2xl text-plum">Composer opened</h3>
          <p className="mt-2 text-sm text-muted">
            This is a handoff, not proof the message was delivered and not a restaurant confirmation.
          </p>
          <p className="mt-1 text-sm text-muted">
            Track it in your{" "}
            <a href="/app/reservations" className="underline text-plum">
              reservations inbox
            </a>
            .
          </p>
        </div>
      )}
    </div>
  );
}

// ── Reservation Inbox ─────────────────────────────────────────────────────────

export function ReservationInbox() {
  const [requests, setRequests] = useState<ReservationRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ requests: ReservationRequest[] }>("/api/reservation-requests")
      .then((res) => setRequests(res.requests))
      .catch(() => setRequests([]))
      .finally(() => setLoading(false));
  }, []);

  async function cancel(id: string) {
    await api(`/api/reservation-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    });
    setRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r))
    );
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-3xl bg-white" />
        ))}
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <p className="mt-4 text-muted">
        No reservation requests yet. When you message a restaurant, it will appear here.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {requests.map((req) => (
        <li key={req.id} className="rounded-3xl bg-white p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="serif text-xl text-plum">{req.restaurantName}</p>
              <p className="mt-1 text-sm text-muted">
                {req.channel === "whatsapp" ? "💬" : req.channel === "email" ? "✉️" : "☎️"}{" "}
                {req.requestedDate ? formatDate(req.requestedDate) : "Date TBC"} ·{" "}
                {req.requestedTime ?? "Time TBC"} · {req.partySize ?? "?"} guests
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-medium
                  ${
                    req.status === "confirmed"
                      ? "bg-green-100 text-green-800"
                      : req.status === "declined"
                      ? "bg-red-100 text-red-800"
                      : req.status === "sent" || req.status === "awaiting_confirmation"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-peach text-plum"
                  }`}
              >
                {STATUS_ICONS[req.status]} {STATUS_LABELS[req.status]}
              </span>
            </div>
          </div>

          {req.status === "declined" && (
            <div className="mt-3">
              <p className="text-sm text-coral">Restaurant couldn&apos;t accommodate this request.</p>
              <a href="/app" className="mt-2 inline-block text-sm text-plum underline">
                Find another restaurant →
              </a>
            </div>
          )}

          {(req.status === "sent" || req.status === "awaiting_confirmation" || req.status === "opened_in_channel" || req.status === "awaiting_restaurant_response") && (
            <p className="mt-2 text-sm text-muted">
              {req.status === "opened_in_channel"
                ? "Your app was opened. Delivery is not confirmed."
                : "Waiting for restaurant confirmation."}
            </p>
          )}

          {!["confirmed", "declined", "cancelled", "expired"].includes(req.status) && (
            <button
              type="button"
              onClick={() => cancel(req.id)}
              className="mt-3 text-xs text-coral underline"
            >
              Cancel request
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

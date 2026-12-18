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
import { api, ApiError, type TableFallback } from "@/lib/api";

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
  completed: "✓",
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
  searchId,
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
  searchId?: string | null;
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
        searchId={searchId}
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
        searchId={searchId}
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
  searchId,
  onBack,
}: {
  restaurantId: string;
  restaurantName: string;
  phone: string;
  date: string | null;
  time: string | null;
  partySize: number;
  searchId?: string | null;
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
          searchId,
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
  searchId,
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
  searchId?: string | null;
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
  const [delivered, setDelivered] = useState<"composer" | "sent">("composer");
  const [connections, setConnections] = useState<{ provider: "gmail" | "outlook" | "whatsapp"; accountLabel: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (step !== "confirm") return;
    api<{ connections: { provider: "gmail" | "outlook" | "whatsapp"; accountLabel: string }[] }>("/api/channel-connections")
      .then((result) => setConnections(result.connections))
      .catch(() => undefined);
  }, [step]);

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

  async function send(provider?: "gmail" | "outlook" | "whatsapp") {
    if (!confirmed) return;
    setSending(true);
    try {
      const result = await api<{ request: { status: string } }>("/api/reservation-requests", {
        method: "POST",
        body: JSON.stringify({
          restaurantId,
          approved: true,
          deliver: Boolean(provider),
          provider,
          channel,
          recipient: channel === "whatsapp" ? contact?.whatsappNumber : contact?.email,
          message: editedMessage,
          subject: editedSubject,
          requestedDate: date,
          requestedTime: time,
          partySize,
          specialRequests,
          searchId,
        }),
      });
      setDelivered(result.request.status === "sent" ? "sent" : "composer");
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
            <span>
              I confirm this message. Opening my composer does not send it. Sending from a connected account sends it now, from that account, never from admin@dineai.com. Neither one confirms the table.
            </span>
          </label>
          {connections
            .filter((row) => (channel === "email" ? row.provider !== "whatsapp" : row.provider === "whatsapp"))
            .map((row) => (
              <button
                key={row.provider}
                type="button"
                disabled={!confirmed || sending}
                onClick={() => void send(row.provider)}
                className={`block w-full rounded-full py-3 text-sm font-medium text-white ${confirmed ? "bg-coral" : "bg-coral/40"}`}
              >
                Send from {row.accountLabel}
              </button>
            ))}

          {/* Channel-specific action buttons */}
          {channel === "whatsapp" && whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void send()}
              className={`block w-full rounded-full py-3 text-center text-sm font-medium text-white transition
                ${confirmed ? "bg-[#25D366]" : "pointer-events-none bg-[#25D366]/40"}`}
            >
              💬 Open WhatsApp to send
            </a>
          )}

          {channel === "email" && mailtoUrl && (
            <a
              href={mailtoUrl}
              onClick={() => void send()}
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
          <h3 className="serif mt-4 text-2xl text-plum">{delivered === "sent" ? "Sent from your account" : "Composer opened"}</h3>
          <p className="mt-2 text-sm text-muted">
            {delivered === "sent"
              ? "The provider accepted the message. The restaurant has not confirmed the table."
              : "This is a handoff, not proof the message was delivered and not a restaurant confirmation."}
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

// ── Next match and slot watch ─────────────────────────────────────────────────

interface InboxItem {
  id: string;
  kind: "booking" | "request" | "watch";
  restaurantId: string;
  restaurantName: string;
  occasion: string;
  channel: string;
  status: string;
  label: string;
  detail: string;
  date: string | null;
  time: string | null;
  partySize: number | null;
  href: string | null;
  cancellable: boolean;
  fallback: TableFallback | null;
}

const CHANNEL_ICON: Record<string, string> = {
  direct_booking: "🟢",
  whatsapp: "💬",
  email: "✉️",
  phone: "☎️",
  watch: "🔔",
};

export function FallbackPanel({
  fallback,
  origin,
}: {
  fallback: TableFallback;
  origin?: { restaurantId: string; restaurantName: string; date: string; time: string; partySize: number; occasion?: string; searchId?: string | null };
}) {
  const [pending, setPending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function book() {
    setPending(true);
    setError(null);
    try {
      const result = await api<{ booking: { referenceCode: string; status: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId: fallback.restaurantId,
          date: fallback.date,
          time: fallback.time,
          partySize: fallback.partySize,
          notes: fallback.occasion,
          searchId: fallback.searchId ?? undefined,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (result.booking.status === "confirmed") setReference(result.booking.referenceCode);
      else setNote("Finish on the restaurant's site. DineAI has not confirmed this table.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not reserve the next table.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-line bg-ivory p-3">
      <p className="text-sm font-medium text-plum">Next AI Match · {fallback.restaurantName}</p>
      {fallback.summary ? <p className="mt-1 text-sm text-muted">{fallback.summary}</p> : null}
      <p className="mt-1 text-sm text-muted">
        {fallback.sameTime
          ? `${formatDate(fallback.date)} · ${fallback.time} · ${fallback.partySize} guests. Same request.`
          : `${fallback.requestedTime} is full there. ${fallback.time} is open for the same party.`}
      </p>
      {reference ? <p className="mt-2 text-sm text-plum">Table confirmed. Reference {reference}.</p> : null}
      {note ? <p className="mt-2 text-sm text-muted">{note}</p> : null}
      {error ? <p className="mt-2 text-sm text-coral">{error}</p> : null}
      {!reference && !note ? (
        fallback.bookable ? (
          <button type="button" disabled={pending} onClick={() => void book()} className="mt-3 rounded-full bg-plum px-4 py-2 text-sm text-white disabled:opacity-50">
            {pending ? "Holding the table…" : "Book this table"}
          </button>
        ) : (
          <a href={fallback.href} className="mt-3 inline-block rounded-full bg-plum px-4 py-2 text-sm text-white">
            Draft the same request
          </a>
        )
      ) : null}
      {origin ? (
        <SlotWatchButton
          restaurantId={origin.restaurantId}
          date={origin.date}
          time={origin.time}
          partySize={origin.partySize}
          occasion={origin.occasion}
          searchId={origin.searchId}
          label={`Watch ${origin.time} at ${origin.restaurantName}`}
        />
      ) : null}
    </div>
  );
}

export function SlotWatchButton({
  restaurantId,
  date,
  time,
  partySize,
  occasion,
  searchId,
  label,
}: {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  occasion?: string;
  searchId?: string | null;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "saving" | "watching">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function watch() {
    setState("saving");
    setMessage(null);
    try {
      await api("/api/reservation-watches", {
        method: "POST",
        body: JSON.stringify({ restaurantId, date, time, partySize, occasion, searchId }),
      });
      setState("watching");
      setMessage("Watching. This is not a hold. You'll be notified if that time opens.");
    } catch (reason) {
      setState("idle");
      setMessage(reason instanceof ApiError ? reason.message : "Could not start the watch.");
    }
  }

  return (
    <div className="mt-3">
      {state === "watching" ? null : (
        <button type="button" disabled={state === "saving"} onClick={() => void watch()} className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-50">
          {state === "saving" ? "Saving…" : (label ?? "Tell me if this time opens")}
        </button>
      )}
      {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}

// ── Reservation Inbox ─────────────────────────────────────────────────────────

export function ReservationInbox() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    setError(null);
    api<{ items: InboxItem[] }>("/api/reservation-inbox")
      .then((res) => setItems(res.items))
      .catch((reason) => {
        setItems([]);
        setError(reason instanceof ApiError ? reason.message : "Could not load the inbox.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function cancel(item: InboxItem) {
    if (item.kind === "watch") {
      await api(`/api/reservation-watches/${item.id}`, { method: "DELETE" });
    } else {
      await api(`/api/reservation-requests/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "cancelled" }),
      });
    }
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, status: "cancelled", label: "Cancelled", cancellable: false } : row)));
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

  if (error) {
    return (
      <div className="mt-4">
        <p className="text-coral">{error}</p>
        <button type="button" onClick={load} className="mt-2 text-sm text-plum underline">
          Try again
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="mt-4 text-muted">
        No tables in progress. A direct booking, a WhatsApp or email handoff, a call, or a slot watch will show up here.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={`${item.kind}-${item.id}`} className="rounded-3xl bg-white p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="serif text-xl text-plum">{item.restaurantName}</p>
              <p className="mt-1 text-sm text-muted">
                {CHANNEL_ICON[item.channel] ?? "•"} {item.date ? formatDate(item.date) : "Date TBC"} · {item.time ?? "Time TBC"} · {item.partySize ?? "?"} guests
              </p>
            </div>
            <span className="inline-block rounded-full bg-peach px-3 py-1 text-xs font-medium text-plum">
              {STATUS_ICONS[item.status] ?? ""} {item.label}
            </span>
          </div>
          {item.detail ? <p className="mt-2 text-sm text-muted">{item.detail}</p> : null}
          {item.href && item.kind === "booking" ? (
            <a href={item.href} className="mt-2 inline-block text-sm text-plum underline">
              Open this plan
            </a>
          ) : null}
          {item.href && item.kind === "watch" && item.status === "opened" ? (
            <a href={item.href} className="mt-3 inline-block rounded-full bg-plum px-4 py-2 text-sm text-white">
              Book this table
            </a>
          ) : null}
          {item.fallback ? (
            <FallbackPanel
              fallback={item.fallback}
              origin={
                item.date && item.time
                  ? {
                      restaurantId: item.restaurantId,
                      restaurantName: item.restaurantName,
                      date: item.date,
                      time: item.time,
                      partySize: item.partySize ?? item.fallback.partySize,
                      occasion: item.occasion,
                      searchId: item.fallback.searchId,
                    }
                  : undefined
              }
            />
          ) : null}
          {item.cancellable ? (
            <button type="button" onClick={() => void cancel(item)} className="mt-3 text-xs text-coral underline">
              {item.kind === "watch" ? "Stop watching" : "Cancel request"}
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import {
  RESERVATION_TEMPLATE_NOTE,
  RESERVATION_TEMPLATES,
  SPECIAL_REQUEST_MARK,
  reservationNote,
  type ReservationPolicy,
  type ReservationTemplateId,
} from "@dineai/utils";
import { ApiError, api, type TableFallback } from "./api";
import { formatWhen } from "./format";
import { useNav } from "./state";
import { useTheme } from "./theme";
import { Primary } from "./ui";

type RestaurantContact = {
  restaurantId: string;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website?: string | null;
  bookingAvailable: boolean;
  whatsappAvailable: boolean;
  emailAvailable: boolean;
  phoneAvailable: boolean;
  verifiedAt: string | null;
};

type MessageDraft = { message: string; subject: string; aiGenerated: boolean };

type Channel = "direct" | "whatsapp" | "email" | "phone";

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

function MessageBody({ text }: { text: string }) {
  const { styles } = useTheme();
  const index = text.lastIndexOf(SPECIAL_REQUEST_MARK);
  if (index < 0) return <Text style={styles.small}>{text}</Text>;
  return (
    <Text style={styles.small}>
      {text.slice(0, index)}
      <Text style={{ fontWeight: "700" }}>Special request:</Text>
      {text.slice(index + SPECIAL_REQUEST_MARK.length)}
    </Text>
  );
}

function TemplateChoices({
  selected,
  onPick,
}: {
  selected: ReservationTemplateId | null;
  onPick: (id: ReservationTemplateId) => void;
}) {
  const { styles } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.note}>Pre-defined templates</Text>
      <View style={styles.chips}>
        {RESERVATION_TEMPLATES.map((item) => (
          <Pressable key={item.id} onPress={() => onPick(item.id)} style={[styles.chip, selected === item.id ? styles.chipFill : null]}>
            <Text style={styles.chipText}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>{RESERVATION_TEMPLATE_NOTE}</Text>
    </View>
  );
}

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
  const { styles } = useTheme();
  const [contact, setContact] = useState<RestaurantContact | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Channel | null>(null);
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
    setSelected(initialChannel);
  }, [contact, initialChannel]);

  if (loading) {
    return (
      <View style={styles.card}>
        <Text style={styles.note}>Checking how this house takes reservations…</Text>
      </View>
    );
  }

  if (selected === "phone") {
    return (
      <PhoneHandoff
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        phone={contact?.phone ?? ""}
        date={date}
        time={time}
        partySize={partySize}
        searchId={searchId}
        onBack={() => setSelected(null)}
      />
    );
  }

  if (selected === "whatsapp" || selected === "email") {
    return (
      <MessageDraft
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        contact={contact}
        channel={selected}
        date={date}
        time={time}
        partySize={partySize}
        occasion={occasion}
        searchId={searchId}
        onBack={() => setSelected(null)}
      />
    );
  }

  const hasOnline = contact?.bookingAvailable ?? true;
  const hasWhatsApp = Boolean(contact?.whatsappAvailable && contact.whatsappNumber);
  const hasEmail = Boolean(contact?.emailAvailable && contact.email);

  return (
    <View style={styles.card}>
      <Text style={styles.h2}>
        {reservationPolicy === "not_required"
          ? "Walk in, or ask them to hold a table"
          : reservationPolicy === "optional"
            ? "Reservation is optional"
            : "How would you like to reserve?"}
      </Text>
      <Text style={styles.note}>
        {reservationPolicy === "required" ? `Choose how to get your table at ${restaurantName}.` : reservationNote(reservationPolicy)}
      </Text>
      <ChannelOption
        emoji="🟢"
        title="Book online"
        subtitle={reservationPolicy === "required" ? "Instant reservation" : "Optional"}
        available={hasOnline}
        recommended={reservationPolicy === "required" && hasOnline}
        onPress={onBookOnline}
      />
      <ChannelOption
        emoji="💬"
        title="WhatsApp"
        subtitle={hasWhatsApp ? `Message ${restaurantName}` : "WhatsApp not available"}
        available={hasWhatsApp}
        onPress={() => setSelected("whatsapp")}
      />
      <ChannelOption
        emoji="✉️"
        title="Email"
        subtitle={hasEmail ? `Send to ${contact?.email}` : "Email not available"}
        available={hasEmail}
        onPress={() => setSelected("email")}
      />
      {contact?.phone && contact.phoneAvailable ? (
        <ChannelOption emoji="☎️" title="Call" subtitle={contact.phone} available onPress={() => setSelected("phone")} />
      ) : null}
      {contact?.website ? (
        <Pressable onPress={() => void Linking.openURL(contact.website!)}>
          <Text style={styles.note}>Website · {contact.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</Text>
        </Pressable>
      ) : null}
      {contact?.verifiedAt ? <Text style={styles.note}>Contact verified {formatWhen(contact.verifiedAt)}</Text> : null}
    </View>
  );
}

function ChannelOption({
  emoji,
  title,
  subtitle,
  available,
  onPress,
  recommended,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  available: boolean;
  onPress: () => void;
  recommended?: boolean;
}) {
  const { styles, activeColors } = useTheme();
  return (
    <Pressable
      disabled={!available}
      onPress={onPress}
      style={[styles.menu, !available ? { opacity: 0.4 } : null]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.menuText}>
          {emoji} {title}
          {recommended && available ? "  · Recommended" : ""}
        </Text>
        <Text style={styles.note}>{subtitle}</Text>
      </View>
      {available ? <Text style={{ color: activeColors.muted }}>›</Text> : null}
    </Pressable>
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
  const { styles, activeColors } = useTheme();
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
    <View style={styles.card}>
      <Pressable onPress={onBack}>
        <Text style={styles.link}>Back</Text>
      </Pressable>
      <Text style={styles.h2}>Call {restaurantName}</Text>
      <Text style={styles.note}>DineAI does not place the call. You open the phone and speak yourself.</Text>
      <Text style={styles.menuText}>{phone}</Text>
      <Text style={styles.small}>{script}</Text>
      <Pressable onPress={() => setConfirmed((value) => !value)} style={styles.checkRow}>
        <View style={[styles.checkBox, confirmed ? { backgroundColor: activeColors.plum } : null]}>
          {confirmed ? <Text style={{ color: "#fff" }}>✓</Text> : null}
        </View>
        <Text style={[styles.small, { flex: 1 }]}>I will call myself. DineAI only records that I opened the phone. The restaurant has not confirmed.</Text>
      </Pressable>
      <Pressable
        disabled={!confirmed}
        onPress={() => {
          void record();
          void Linking.openURL(`tel:${phone}`);
        }}
        style={[styles.button, !confirmed ? { opacity: 0.4 } : null]}
      >
        <Text style={styles.buttonText}>Open the phone</Text>
      </Pressable>
      {done ? <Text style={styles.note}>Recorded as opened in the phone app. This is not a confirmation.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function MessageDraft({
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
  const { styles, activeColors } = useTheme();
  const nav = useNav();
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

  const channelLabel = channel === "whatsapp" ? "WhatsApp" : channel === "email" ? "Email" : "Phone";
  const channelIcon = channel === "whatsapp" ? "💬" : channel === "email" ? "✉️" : "☎️";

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
        },
      );
      setDraft(result.draft);
      setMailtoUrl(result.mailtoUrl);
      setWhatsappUrl(result.whatsappUrl);
      setEditedMessage(result.draft.message);
      setEditedSubject(result.draft.subject);
      setStep("draft");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not generate draft.");
    } finally {
      setGenerating(false);
    }
  }, [restaurantId, restaurantName, specialRequests, partySize, date, time, channel]);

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
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not send the request.");
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.card}>
      <Pressable onPress={onBack}>
        <Text style={styles.link}>Back</Text>
      </Pressable>
      <Text style={styles.h2}>
        {channelIcon} {channelLabel} reservation
      </Text>
      {step === "details" ? (
        <View style={{ gap: 12 }}>
          <View style={[styles.chip, styles.chipFill, { alignSelf: "stretch" }]}>
            <Text style={styles.menuText}>{restaurantName}</Text>
            <Text style={styles.note}>
              {date ? formatWhen(date) : "Date TBC"} · {time ?? "Time TBC"} · {partySize} guests
            </Text>
          </View>
          <Text style={styles.note}>Special requests (optional)</Text>
          <TextInput
            value={specialRequests}
            onChangeText={setSpecialRequests}
            placeholder="Window table, dietary requirements…"
            placeholderTextColor={activeColors.muted}
            style={[styles.input, { minHeight: 88, textAlignVertical: "top" }]}
            multiline
          />
          <TemplateChoices selected={templateId} onPick={(id) => void generateDraft(id)} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.note}>{generating ? "Drafting message…" : "Choose a template to fill the message."}</Text>
        </View>
      ) : null}
      {step === "draft" && draft ? (
        <View style={{ gap: 12 }}>
          <TemplateChoices selected={templateId} onPick={(id) => void generateDraft(id)} />
          <MessageBody text={editedMessage} />
          {channel === "email" ? (
            <>
              <Text style={styles.note}>Subject</Text>
              <TextInput value={editedSubject} onChangeText={setEditedSubject} style={styles.input} />
            </>
          ) : null}
          <Text style={styles.note}>Message</Text>
          <TextInput
            value={editedMessage}
            onChangeText={setEditedMessage}
            multiline
            style={[styles.input, { minHeight: 160, textAlignVertical: "top" }]}
          />
          <View style={styles.row}>
            <Pressable onPress={() => setStep("details")} style={styles.ghost}>
              <Text style={styles.ghostText}>Edit details</Text>
            </Pressable>
            <Pressable onPress={() => setStep("confirm")} style={styles.button}>
              <Text style={styles.buttonText}>Review and send</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {step === "confirm" ? (
        <View style={{ gap: 12 }}>
          <View style={styles.card}>
            <Text style={styles.eyebrow}>Send this reservation request?</Text>
            <Text style={styles.menuText}>To: {restaurantName}</Text>
            <Text style={styles.note}>
              {channel === "whatsapp" && contact?.whatsappNumber
                ? `WhatsApp: ${contact.whatsappNumber}`
                : channel === "email" && contact?.email
                  ? `Email: ${contact.email}`
                  : ""}
            </Text>
            {channel === "email" && editedSubject ? <Text style={styles.note}>Subject: {editedSubject}</Text> : null}
            <MessageBody text={editedMessage} />
          </View>
          <Pressable onPress={() => setConfirmed((value) => !value)} style={styles.checkRow}>
            <View style={[styles.checkBox, confirmed ? { backgroundColor: activeColors.plum } : null]}>
              {confirmed ? <Text style={{ color: "#fff" }}>✓</Text> : null}
            </View>
            <Text style={[styles.small, { flex: 1 }]}>
              I confirm this message. Opening the composer does not send it. Sending from a connected account sends it now, from that account, never from admin@dineai.com. Neither one confirms the table.
            </Text>
          </Pressable>
          {connections
            .filter((row) => (channel === "email" ? row.provider !== "whatsapp" : row.provider === "whatsapp"))
            .map((row) => (
              <Pressable
                key={row.provider}
                disabled={!confirmed || sending}
                onPress={() => void send(row.provider)}
                style={[styles.button, !confirmed || sending ? { opacity: 0.4 } : null]}
              >
                <Text style={styles.buttonText}>{sending ? "Sending…" : `Send from ${row.accountLabel}`}</Text>
              </Pressable>
            ))}
          {channel === "whatsapp" && whatsappUrl ? (
            <Pressable
              disabled={!confirmed}
              onPress={() => {
                void send();
                void Linking.openURL(whatsappUrl);
              }}
              style={[styles.button, { backgroundColor: confirmed ? "#25D366" : "#25D36666" }]}
            >
              <Text style={styles.buttonText}>Open WhatsApp to send</Text>
            </Pressable>
          ) : null}
          {channel === "email" && mailtoUrl ? (
            <Pressable
              disabled={!confirmed}
              onPress={() => {
                void send();
                void Linking.openURL(mailtoUrl);
              }}
              style={[styles.secondary, !confirmed ? { opacity: 0.4 } : null]}
            >
              <Text style={styles.secondaryText}>Open email to send</Text>
            </Pressable>
          ) : null}
          {!whatsappUrl && !mailtoUrl ? (
            <Text style={styles.note}>This house has no WhatsApp number or email on file, so there is nothing to open.</Text>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={() => setStep("draft")}>
            <Text style={styles.link}>Back to message</Text>
          </Pressable>
        </View>
      ) : null}
      {step === "done" ? (
        <View style={{ gap: 8, alignItems: "center" }}>
          <Text style={{ fontSize: 40 }}>📨</Text>
          <Text style={styles.h2}>{delivered === "sent" ? "Sent from your account" : "Composer opened"}</Text>
          <Text style={[styles.note, { textAlign: "center" }]}>
            {delivered === "sent"
              ? "The provider accepted the message. The restaurant has not confirmed the table."
              : "This is a handoff, not proof the message was delivered and not a restaurant confirmation."}
          </Text>
          <Primary label="Reservations inbox" onPress={() => nav.push({ name: "reservations" })} />
        </View>
      ) : null}
    </View>
  );
}

type InboxItem = {
  id: string;
  kind: "booking" | "request" | "watch";
  restaurantId: string;
  restaurantName: string;
  channel: string;
  status: string;
  label: string;
  detail: string;
  date: string | null;
  time: string | null;
  partySize: number | null;
  occasion: string;
  href: string | null;
  cancellable: boolean;
  fallback: TableFallback | null;
};

function openFallback(nav: ReturnType<typeof useNav>, fallback: TableFallback) {
  const channel = fallback.channel === "whatsapp" || fallback.channel === "email" || fallback.channel === "phone" ? fallback.channel : undefined;
  nav.push({
    name: "restaurant",
    id: fallback.restaurantId,
    channel,
    date: fallback.date,
    time: fallback.time,
    partySize: fallback.partySize,
    occasion: fallback.occasion,
    searchId: fallback.searchId ?? undefined,
  });
}

export function FallbackPanel({
  fallback,
  origin,
}: {
  fallback: TableFallback;
  origin?: { restaurantId: string; restaurantName: string; date: string; time: string; partySize: number; occasion?: string; searchId?: string | null };
}) {
  const { styles } = useTheme();
  const nav = useNav();
  const [pending, setPending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function book() {
    setPending(true);
    setError(null);
    try {
      const result = await api<{ booking: { id: string; referenceCode: string; status: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId: fallback.restaurantId,
          date: fallback.date,
          time: fallback.time,
          partySize: fallback.partySize,
          notes: fallback.occasion,
          searchId: fallback.searchId ?? undefined,
          idempotencyKey: `pivot-${fallback.restaurantId}-${fallback.date}-${fallback.time}-${Date.now().toString(16)}`,
        }),
      });
      if (result.booking.status === "confirmed") {
        setReference(result.booking.referenceCode);
        nav.push({ name: "booking", id: result.booking.id });
      } else setNote("Finish on the restaurant's site. DineAI has not confirmed this table.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not reserve the next table.");
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.cardTitle}>Next AI Match · {fallback.restaurantName}</Text>
      {fallback.summary ? <Text style={styles.note}>{fallback.summary}</Text> : null}
      <Text style={styles.note}>
        {fallback.sameTime
          ? `${fallback.date} · ${fallback.time} · ${fallback.partySize} guests. Same request.`
          : `${fallback.requestedTime} is full there. ${fallback.time} is open for the same party.`}
      </Text>
      {reference ? <Text style={styles.note}>Table confirmed. Reference {reference}.</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!reference && !note ? (
        fallback.bookable ? (
          <Primary label={pending ? "Holding the table…" : "Book this table"} disabled={pending} onPress={() => void book()} />
        ) : (
          <Primary label="Draft the same request" onPress={() => openFallback(nav, fallback)} />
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
    </View>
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
  const { styles } = useTheme();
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
    <View style={{ gap: 6 }}>
      {state === "watching" ? null : (
        <Pressable onPress={() => void watch()} disabled={state === "saving"}>
          <Text style={styles.link}>{state === "saving" ? "Saving…" : (label ?? "Tell me if this time opens")}</Text>
        </Pressable>
      )}
      {message ? <Text style={styles.note}>{message}</Text> : null}
    </View>
  );
}

export function ReservationInbox() {
  const { styles } = useTheme();
  const nav = useNav();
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
    if (item.kind === "watch") await api(`/api/reservation-watches/${item.id}`, { method: "DELETE" });
    else await api(`/api/reservation-requests/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) });
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, status: "cancelled", label: "Cancelled", cancellable: false } : row)));
  }

  if (loading) return <Text style={styles.note}>Loading the inbox…</Text>;
  if (error) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={styles.error}>{error}</Text>
        <Pressable onPress={load}>
          <Text style={styles.link}>Try again</Text>
        </Pressable>
      </View>
    );
  }
  if (items.length === 0) {
    return <Text style={styles.note}>No tables in progress. A direct booking, a handoff, a call, or a slot watch will show up here.</Text>;
  }

  return (
    <View style={{ gap: 12 }}>
      {items.map((item) => (
        <View key={`${item.kind}-${item.id}`} style={styles.card}>
          <Text style={styles.cardTitle}>{item.restaurantName}</Text>
          <Text style={styles.note}>
            {item.channel === "whatsapp" ? "💬" : item.channel === "email" ? "✉️" : item.channel === "phone" ? "☎️" : item.channel === "watch" ? "🔔" : "🟢"}{" "}
            {item.date ? formatWhen(item.date) : "Date TBC"} · {item.time ?? "Time TBC"} · {item.partySize ?? "?"} guests
          </Text>
          <Text style={styles.match}>
            {STATUS_ICONS[item.status] ?? ""} {item.label}
          </Text>
          {item.detail ? <Text style={styles.note}>{item.detail}</Text> : null}
          {item.kind === "booking" ? (
            <Pressable onPress={() => nav.push({ name: "booking", id: item.id })}>
              <Text style={styles.link}>Open this plan</Text>
            </Pressable>
          ) : null}
          {item.kind === "watch" && item.status === "opened" ? (
            <Primary
              label="Book this table"
              onPress={() =>
                nav.push({
                  name: "restaurant",
                  id: item.restaurantId,
                  date: item.date ?? undefined,
                  time: item.time ?? undefined,
                  partySize: item.partySize ?? undefined,
                  occasion: item.occasion,
                })
              }
            />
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
            <Pressable onPress={() => void cancel(item)}>
              <Text style={styles.error}>{item.kind === "watch" ? "Stop watching" : "Cancel request"}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

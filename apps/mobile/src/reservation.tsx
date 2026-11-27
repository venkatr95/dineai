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
import { ApiError, api } from "./api";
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

type ReservationRequest = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  channel: string;
  status: string;
  requestedDate: string | null;
  requestedTime: string | null;
  partySize: number | null;
};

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

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  awaiting_user_approval: "Waiting for your approval",
  opened_in_channel: "Composer opened — not confirmed",
  awaiting_confirmation: "Awaiting confirmation",
  awaiting_restaurant_response: "Waiting for the restaurant",
  sent: "Delivery verified",
  confirmed: "Restaurant confirmed",
  declined: "Declined",
  expired: "Expired",
  cancelled: "Cancelled",
  failed: "Failed",
};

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
            <Text style={[styles.small, { flex: 1 }]}>I will send this myself. DineAI only records that I opened WhatsApp or email. It is not a confirmed reservation.</Text>
          </Pressable>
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
          <Text style={styles.h2}>Composer opened</Text>
          <Text style={[styles.note, { textAlign: "center" }]}>
            This is a handoff, not proof the message was delivered and not a restaurant confirmation.
          </Text>
          <Primary label="Reservations inbox" onPress={() => nav.push({ name: "reservations" })} />
        </View>
      ) : null}
    </View>
  );
}

export function ReservationInbox() {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [requests, setRequests] = useState<ReservationRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ requests: ReservationRequest[] }>("/api/reservation-requests")
      .then((res) => setRequests(res.requests))
      .catch(() => setRequests([]))
      .finally(() => setLoading(false));
  }, []);

  async function cancel(id: string) {
    await api(`/api/reservation-requests/${id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) });
    setRequests((prev) => prev.map((row) => (row.id === id ? { ...row, status: "cancelled" } : row)));
  }

  if (loading) return <Text style={styles.note}>Loading requests…</Text>;
  if (requests.length === 0) {
    return <Text style={styles.note}>No reservation requests yet. When you message a restaurant, it will appear here.</Text>;
  }

  return (
    <View style={{ gap: 12 }}>
      {requests.map((req) => (
        <View key={req.id} style={styles.card}>
          <Text style={styles.cardTitle}>{req.restaurantName}</Text>
          <Text style={styles.note}>
            {req.channel === "whatsapp" ? "💬" : req.channel === "email" ? "✉️" : "☎️"}{" "}
            {req.requestedDate ? formatWhen(req.requestedDate) : "Date TBC"} · {req.requestedTime ?? "Time TBC"} · {req.partySize ?? "?"} guests
          </Text>
          <Text style={[styles.match, { backgroundColor: req.status === "declined" ? activeColors.coral : activeColors.plum }]}>
            {STATUS_ICONS[req.status] ?? ""} {STATUS_LABELS[req.status] ?? req.status}
          </Text>
          {req.status === "declined" ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.error}>Restaurant couldn&apos;t accommodate this request.</Text>
              <Pressable onPress={() => nav.tab("home")}>
                <Text style={styles.link}>Find another restaurant</Text>
              </Pressable>
            </View>
          ) : null}
          {req.status === "sent" || req.status === "awaiting_confirmation" || req.status === "opened_in_channel" || req.status === "awaiting_restaurant_response" ? (
            <Text style={styles.note}>
              {req.status === "opened_in_channel" ? "Your app was opened. Delivery is not confirmed." : "Waiting for restaurant confirmation."}
            </Text>
          ) : null}
          {!["confirmed", "declined", "cancelled", "expired"].includes(req.status) ? (
            <Pressable onPress={() => void cancel(req.id)}>
              <Text style={styles.error}>Cancel request</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

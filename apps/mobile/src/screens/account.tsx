import { useEffect, useState } from "react";
import { Linking, Pressable, Share, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { PLUS_PRICE_EUR, atmosphereLabel, cuisineLabel } from "@dineai/config";
import { ApiError, api, apiText, setToken } from "../api";
import { formatLongDate } from "../format";
import { ReservationInbox } from "../reservation";
import { useNav, useSession } from "../state";
import type { Booking, User } from "../types";
import { useTheme } from "../theme";
import { PagedStack } from "../browse";
import { Back, Check, Field, Ghost, LanguagePicker, MenuRow, Primary, Screen, ScreenLoader, Spinner } from "../ui";

type Taste = {
  preferences: {
    preferredCuisines: string[];
    dislikedCuisines: string[];
    preferredAtmospheres: string[];
    dietaryRequirements: string[];
    budgetMin: number | null;
    budgetMax: number | null;
  } | null;
  learned: {
    cuisines: Record<string, number>;
    atmospheres: Record<string, number>;
    averageSpend: number | null;
    sampleSize: number;
  } | null;
};

export function ProfileScreen() {
  const { t } = useTranslation();
  const { styles, activeColors, mode, toggleTheme } = useTheme();
  const nav = useNav();
  const { user, signOut } = useSession();
  const [taste, setTaste] = useState<Taste | null>(null);
  const [unread, setUnread] = useState(0);
  const [desk, setDesk] = useState(user?.role === "partner" || user?.role === "admin");
  const [tasteLoading, setTasteLoading] = useState(true);

  useEffect(() => {
    api<Taste>("/api/taste")
      .then(setTaste)
      .catch(() => setTaste(null))
      .finally(() => setTasteLoading(false));
    api<{ notifications: { read: boolean }[] }>("/api/notifications")
      .then((result) => setUnread(result.notifications.filter((note) => !note.read).length))
      .catch(() => setUnread(0));
    if (user?.role === "partner" || user?.role === "admin") {
      setDesk(true);
      return;
    }
    if (!user) return;
    api("/api/partner/restaurants")
      .then(() => setDesk(true))
      .catch(() => setDesk(false));
  }, [user]);

  const learned = taste?.learned;
  const bars = [
    ...Object.entries(learned?.cuisines ?? {}).map(([id, score]) => ({ label: cuisineLabel(id), score })),
    ...Object.entries(learned?.atmospheres ?? {}).map(([id, score]) => ({ label: atmosphereLabel(id), score })),
  ].sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  const themeLabel = mode === "system" ? "🌓 Theme" : mode === "dark" ? "☀️ Light mode" : "🌙 Dark mode";

  if (tasteLoading) return <ScreenLoader label="Loading profile..." />;

  return (
    <Screen>
      <Text style={styles.h1}>Taste profile</Text>
      <Text style={styles.note}>
        Learned from {learned?.sampleSize ?? 0} signals. Stated preferences fill the gaps until you have a history.
      </Text>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>You told us</Text>
        <Text style={styles.small}>Cuisines: {taste?.preferences?.preferredCuisines.map(cuisineLabel).join(", ") || "Not set"}</Text>
        <Text style={styles.small}>Avoid: {taste?.preferences?.dislikedCuisines.map(cuisineLabel).join(", ") || "None"}</Text>
        <Text style={styles.small}>Atmosphere: {taste?.preferences?.preferredAtmospheres.map(atmosphereLabel).join(", ") || "Not set"}</Text>
        <Text style={styles.small}>
          Budget: {taste?.preferences?.budgetMin ?? "—"}–{taste?.preferences?.budgetMax ?? "—"} €
        </Text>
        <Text style={styles.small}>Diet: {taste?.preferences?.dietaryRequirements.join(", ") || "None"}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Learned</Text>
        {learned?.averageSpend ? (
          <Text style={styles.small}>Average spend on places you liked: €{learned.averageSpend}</Text>
        ) : (
          <Text style={styles.note}>Save, book, or rate a few places and this fills in.</Text>
        )}
        {bars.slice(0, 10).map((bar) => (
          <View key={bar.label} style={{ gap: 4 }}>
            <View style={styles.between}>
              <Text style={styles.small}>{bar.label}</Text>
              <Text style={styles.note}>
                {bar.score > 0 ? "+" : ""}
                {bar.score.toFixed(2)}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={{
                  height: 8,
                  borderRadius: 999,
                  width: `${Math.min(100, Math.abs(bar.score) * 100)}%`,
                  backgroundColor: bar.score >= 0 ? activeColors.sage : activeColors.coral,
                }}
              />
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.eyebrow}>Your account</Text>
      <Text style={styles.note}>
        {user?.fullName} · {user?.plan === "plus" ? `Plus · €${PLUS_PRICE_EUR.toFixed(2)}` : t("profile.plan_guest")}
      </Text>
      <MenuRow label={t("profile.bookings")} hint={unread ? String(unread) : undefined} onPress={() => nav.push({ name: "bookings" })} />
      <MenuRow label="Offers" onPress={() => nav.push({ name: "deals" })} />
      <MenuRow label="Membership" onPress={() => nav.push({ name: "membership" })} />
      <MenuRow label="Loyalty" onPress={() => nav.push({ name: "loyalty" })} />
      <MenuRow label="Collections" onPress={() => nav.push({ name: "collections" })} />
      {desk ? <MenuRow label="Restaurant desk" onPress={() => nav.push({ name: "desk" })} /> : null}
      {user?.role === "partner" || user?.role === "admin" ? <MenuRow label="Redeem a visit" onPress={() => nav.push({ name: "redeem" })} /> : null}
      {user?.role === "admin" ? <MenuRow label="Admin" onPress={() => nav.push({ name: "admin" })} /> : null}
      <MenuRow label={t("profile.history")} onPress={() => nav.push({ name: "history" })} />
      <MenuRow label={t("profile.travel")} onPress={() => nav.push({ name: "travel" })} />
      <MenuRow label="Group dining" onPress={() => nav.push({ name: "group" })} />
      <MenuRow label="Food passport" onPress={() => nav.push({ name: "passport" })} />
      <MenuRow label="Wallet" onPress={() => nav.push({ name: "wallet" })} />
      <MenuRow label="Send accounts" onPress={() => nav.push({ name: "channels" })} />
      <MenuRow label={t("profile.invite")} onPress={() => nav.push({ name: "referrals" })} />
      <MenuRow label="Reservations" onPress={() => nav.push({ name: "reservations" })} />
      <MenuRow label="Settings" onPress={() => nav.push({ name: "settings" })} />
      <MenuRow label={themeLabel} hint="" onPress={toggleTheme} />
      <LanguagePicker />
      <Pressable onPress={signOut}>
        <Text style={styles.error}>{t("profile.sign_out")}</Text>
      </Pressable>
    </Screen>
  );
}

export function SettingsScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const { user, setUser, signOut } = useSession();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [city, setCity] = useState(user?.city ?? "");
  const [emailNotes, setEmailNotes] = useState(user?.notificationEmail ?? true);
  const [pushNotes, setPushNotes] = useState(user?.notificationPush ?? true);
  const [marketing, setMarketing] = useState(user?.marketingConsent ?? false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function saveProfile() {
    try {
      const result = await api<{ user: User }>("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName,
          city,
          notificationEmail: emailNotes,
          notificationPush: pushNotes,
          marketingConsent: marketing,
        }),
      });
      setUser(result.user);
      setMessage("Saved.");
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Could not save profile.");
    }
  }

  async function savePassword() {
    try {
      await api("/api/auth/password", { method: "POST", body: JSON.stringify({ current, next }) });
      setMessage("Password updated.");
      setCurrent("");
      setNext("");
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Could not update the password.");
    }
  }

  return (
    <Screen>
      <Back label="Back" />
      <Text style={styles.h1}>Settings</Text>
      <View style={styles.row}>
        <Ghost label="Privacy" onPress={() => nav.push({ name: "privacy" })} />
        <Ghost label="Billing" onPress={() => nav.push({ name: "billing" })} />
        <Ghost label="Notifications" onPress={() => nav.push({ name: "notifications" })} />
        <Ghost label="Reservation identity" onPress={() => nav.push({ name: "identity" })} />
      </View>
      <View style={styles.card}>
        <Text style={styles.h2}>Profile</Text>
        <Field label="Name" value={fullName} onChangeText={setFullName} capital="words" />
        <Field label="City" value={city} onChangeText={setCity} capital="words" />
        <Text style={styles.note}>{user?.email}</Text>
        <Check label="Email booking confirmations and reminders" value={emailNotes} onChange={setEmailNotes} />
        <Check label="Push reminders on your phone" value={pushNotes} onChange={setPushNotes} />
        <Check label="Product notes" value={marketing} onChange={setMarketing} />
        <Primary label="Save" onPress={() => void saveProfile()} />
      </View>
      <View style={styles.card}>
        <Text style={styles.h2}>Password</Text>
        <Field label="Current password" value={current} onChangeText={setCurrent} secure />
        <Field label="New password" value={next} onChangeText={setNext} secure placeholder="At least 10 characters" />
        <Ghost label="Update password" onPress={() => void savePassword()} />
      </View>
      {message ? <Text style={styles.small}>{message}</Text> : null}
      <Pressable onPress={signOut}>
        <Text style={styles.error}>Sign out</Text>
      </Pressable>
      <Text style={styles.eyebrow}>About</Text>
      <MenuRow label="FAQ" onPress={() => nav.push({ name: "faq" })} />
      <MenuRow label="Terms" onPress={() => nav.push({ name: "terms" })} />
      <MenuRow label="Privacy policy" onPress={() => nav.push({ name: "privacyPolicy" })} />
      <MenuRow label="Cookies" onPress={() => nav.push({ name: "cookies" })} />
      <MenuRow label="Pricing" onPress={() => nav.push({ name: "pricing" })} />
    </Screen>
  );
}

export function PrivacyScreen() {
  const { styles, activeColors } = useTheme();
  const { signOut } = useSession();
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function download() {
    try {
      const data = await api<unknown>("/api/account/export");
      await Share.share({ message: JSON.stringify(data, null, 2) });
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not export.");
    }
  }

  async function remove() {
    try {
      await api("/api/account/delete", { method: "POST", body: JSON.stringify({ confirm }) });
      await setToken(null);
      signOut();
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Could not delete the account.");
    }
  }

  return (
    <Screen>
      <Back label="Settings" />
      <Text style={styles.h1}>Privacy</Text>
      <Text style={styles.note}>Export is a JSON file of your profile, searches, bookings, and taste. Deletion removes that data from this server.</Text>
      <Primary label="Download my data" onPress={() => void download()} />
      <View style={styles.card}>
        <Text style={styles.h2}>Delete account</Text>
        <Text style={styles.note}>This removes your profile, searches, bookings, and taste. Type DELETE to confirm.</Text>
        <TextInput
          value={confirm}
          onChangeText={setConfirm}
          placeholder="DELETE"
          placeholderTextColor={activeColors.muted}
          autoCapitalize="characters"
          style={styles.input}
        />
        <Primary label="Delete forever" onPress={() => void remove()} />
      </View>
      {message ? <Text style={styles.small}>{message}</Text> : null}
    </Screen>
  );
}

export function BillingScreen() {
  const { styles } = useTheme();
  const { user, setUser, demo } = useSession();
  const [message, setMessage] = useState<string | null>(null);

  async function openUrl(path: string) {
    try {
      const result = await api<{ url: string }>(path, { method: "POST" });
      await Linking.openURL(result.url);
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Billing is unavailable.");
    }
  }

  return (
    <Screen>
      <Back label="Settings" />
      <Text style={styles.h1}>Billing</Text>
      <View style={styles.card}>
        <Text style={styles.h2}>DineAI Plus</Text>
        <Text style={styles.note}>Current plan: {user?.plan ?? "free"}. Plus is €{PLUS_PRICE_EUR.toFixed(2)} a month once search limits are turned on.</Text>
        <Primary label="Subscribe with Stripe" onPress={() => void openUrl("/api/billing/checkout")} />
        {demo ? (
          <Ghost
            label="Activate Plus in demo"
            onPress={() => {
              api<{ user: User | null }>("/api/billing/demo", { method: "POST" })
                .then((result) => {
                  if (result.user) setUser(result.user);
                  setMessage("Plus is active on this demo account.");
                })
                .catch((reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "Demo Plus is unavailable."));
            }}
          />
        ) : null}
        <Ghost label="Manage billing" onPress={() => void openUrl("/api/billing/portal")} />
        {message ? <Text style={styles.small}>{message}</Text> : null}
      </View>
    </Screen>
  );
}

export function NotificationsScreen() {
  const { styles } = useTheme();
  const [rows, setRows] = useState<Array<{ id: string; title: string; body: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ notifications: Array<{ id: string; title: string; body: string; read: boolean }> }>("/api/notifications")
      .then(async (result) => {
        setRows(result.notifications);
        if (result.notifications.some((note) => !note.read)) {
          await api("/api/notifications/read", { method: "POST" });
        }
      })
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading notifications..." />;

  return (
    <Screen>
      <Back label="Settings" />
      <Text style={styles.h1}>Notifications</Text>
      {rows.length === 0 ? <Text style={styles.note}>Booking confirmations and reminders show up here.</Text> : null}
      <PagedStack>
        {rows.map((note) => (
          <View key={note.id} style={styles.card}>
            <Text style={styles.menuText}>{note.title}</Text>
            <Text style={styles.note}>{note.body}</Text>
          </View>
        ))}
      </PagedStack>
    </Screen>
  );
}

type ContactPrefs = {
  reservationName: string;
  reservationEmail: string;
  reservationPhone: string;
  defaultPartySize: number;
  defaultSpecialRequests: string;
};

export function IdentityScreen() {
  const { styles } = useTheme();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [party, setParty] = useState("2");
  const [requests, setRequests] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ prefs: ContactPrefs | null }>("/api/contact-preferences")
      .then((result) => {
        if (!result.prefs) return;
        setName(result.prefs.reservationName);
        setEmail(result.prefs.reservationEmail);
        setPhone(result.prefs.reservationPhone);
        setParty(String(result.prefs.defaultPartySize));
        setRequests(result.prefs.defaultSpecialRequests);
      })
      .catch(() => undefined);
  }, []);

  async function save() {
    setMessage(null);
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (normalized && (normalized.includes("@dineai.com") || normalized.includes("@dineai.app"))) {
      setError("Your reservation email must be your own personal address — not a DineAI address.");
      return;
    }
    try {
      await api("/api/contact-preferences", {
        method: "PUT",
        body: JSON.stringify({
          reservationName: name,
          reservationEmail: normalized,
          reservationPhone: phone,
          defaultPartySize: Number(party) || 2,
          defaultSpecialRequests: requests,
        }),
      });
      setMessage("Saved.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not save preferences.");
    }
  }

  return (
    <Screen>
      <Back label="Settings" />
      <Text style={styles.h1}>Reservation identity</Text>
      <Text style={styles.note}>DineAI uses this information to draft reservation messages. Your email and phone go directly to the restaurant.</Text>
      <View style={styles.card}>
        <Text style={styles.h2}>Reservation identity</Text>
        <Text style={styles.note}>Used when DineAI drafts messages to restaurants on your behalf.</Text>
        <Field label="Your name" value={name} onChangeText={setName} capital="words" placeholder="Alex Smith" />
        <Field label="Your email" value={email} onChangeText={setEmail} keyboard="email-address" placeholder="alex@example.com" />
        <Text style={styles.note}>This must be your own email. Restaurants reply to this address directly. DineAI never sends reservation emails on your behalf.</Text>
        <Field label="Your phone (optional)" value={phone} onChangeText={setPhone} keyboard="phone-pad" placeholder="+49 XXX XXXXX" />
        <Field label="Default party size" value={party} onChangeText={setParty} keyboard="numeric" />
        <Field label="Default special requests (optional)" value={requests} onChangeText={setRequests} multiline placeholder="Window table, quiet corner, gluten-free…" />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.small}>{message}</Text> : null}
        <Primary label="Save" onPress={() => void save()} />
      </View>
      <View style={styles.card}>
        <Text style={styles.h2}>Data and privacy</Text>
        <Text style={styles.note}>Reservation messages are logged for status tracking only. Message content is never shared with third parties.</Text>
      </View>
    </Screen>
  );
}

export function BookingsScreen() {
  const { t } = useTranslation();
  const { styles } = useTheme();
  const nav = useNav();
  const [rows, setRows] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [archivedOpen, setArchivedOpen] = useState(false);

  useEffect(() => {
    api<{ bookings: Booking[] }>("/api/bookings")
      .then((result) => setRows(result.bookings))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const now = new Date();
  const cutoff = new Date();
  cutoff.setFullYear(now.getFullYear() - 2);
  const active = rows.filter((booking) => new Date(booking.date) >= cutoff);
  const archived = rows.filter((booking) => new Date(booking.date) < cutoff);
  const totalPages = Math.max(1, Math.ceil(active.length / pageSize));
  const visible = active.slice((page - 1) * pageSize, page * pageSize);

  if (loading) return <ScreenLoader label="Loading bookings..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>{t("profile.bookings")}</Text>
      {rows.length === 0 ? <Text style={styles.note}>When you reserve, the confirmation lives here.</Text> : null}
      <View style={styles.between}>
        <Text style={styles.menuText}>Active Bookings</Text>
        <View style={styles.row}>
          {[5, 10, 20, 50].map((size) => (
            <Pressable
              key={size}
              onPress={() => {
                setPageSize(size);
                setPage(1);
              }}
              style={[styles.chip, pageSize === size ? styles.chipActive : null]}
            >
              <Text style={pageSize === size ? styles.chipTextActive : styles.chipText}>{size}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {active.length === 0 ? <Text style={styles.note}>No active bookings found.</Text> : null}
      {visible.map((booking) => (
        <Pressable key={booking.id} style={styles.card} onPress={() => nav.push({ name: "booking", id: booking.id })}>
          <Text style={styles.cardTitle}>{booking.restaurantName}</Text>
          <Text style={styles.note}>
            {formatLongDate(booking.date)} · {booking.time} · Party of {booking.partySize} · {booking.status}
          </Text>
        </Pressable>
      ))}
      <View style={styles.between}>
        <Ghost label="Previous" onPress={() => setPage((value) => Math.max(1, value - 1))} />
        <Text style={styles.note}>
          Page {page} of {totalPages}
        </Text>
        <Ghost label="Next" onPress={() => setPage((value) => Math.min(totalPages, value + 1))} />
      </View>
      {archived.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.h2}>Archived (&gt; 2 Years)</Text>
          <Pressable onPress={() => setArchivedOpen((value) => !value)}>
            <Text style={styles.link}>
              {archivedOpen ? "Hide" : "View"} archived bookings ({archived.length})
            </Text>
          </Pressable>
          {archivedOpen
            ? archived.map((booking) => (
                <Pressable key={booking.id} style={styles.card} onPress={() => nav.push({ name: "booking", id: booking.id })}>
                  <Text style={styles.cardTitle}>{booking.restaurantName}</Text>
                  <Text style={styles.note}>
                    {formatLongDate(booking.date)} · {booking.time} · {booking.status}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
    </Screen>
  );
}

export function BookingScreen({ id }: { id: string }) {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [editing, setEditing] = useState(false);
  const [time, setTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function load() {
    api<{ booking: Booking }>(`/api/bookings/${id}`)
      .then((result) => {
        setBooking(result.booking);
        setTime(result.booking.time);
      })
      .catch(() => setError("Booking not found."));
  }

  useEffect(() => {
    load();
  }, [id]);

  if (!booking) {
    if (error) {
      return (
        <Screen>
          <Back />
          <Text style={styles.h1}>Booking</Text>
          <Text style={styles.error}>{error}</Text>
        </Screen>
      );
    }
    return <ScreenLoader label="Loading booking details..." />;
  }

  return (
    <Screen>
      <Back label="Bookings" />
      <Text style={styles.eyebrow}>{booking.referenceCode}</Text>
      <Text style={styles.h1}>{booking.restaurantName}</Text>
      <Text style={styles.body}>
        {formatLongDate(booking.date)} at {booking.time}, party of {booking.partySize}.
      </Text>
      <Text style={styles.note}>Status: {booking.status}</Text>
      <Text style={styles.note}>{booking.bookingType === "deal" ? "Dining-deal visit" : "Table booking"}</Text>
      {booking.termsSnapshot ? <Text style={styles.small}>{booking.termsSnapshot}</Text> : null}
      {booking.bookingType === "deal" && booking.status === "confirmed" ? (
        <Text style={styles.note}>Show {booking.referenceCode} to staff. This screen does not redeem the offer.</Text>
      ) : null}
      {booking.notes ? <Text style={styles.small}>Note: {booking.notes}</Text> : null}
      <View style={styles.row}>
        <Primary
          compact
          label="Add to calendar"
          onPress={() => {
            apiText(`/api/bookings/${booking.id}/calendar`)
              .then((ics) => Share.share({ message: ics }))
              .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not build the calendar file."));
          }}
        />
        <Ghost label="Restaurant" onPress={() => nav.push({ name: "restaurant", id: booking.restaurantId })} />
      </View>
      {booking.status === "confirmed" ? (
        editing ? (
          <View style={styles.card}>
            <Text style={styles.menuText}>Adjust reservation time</Text>
            <TextInput value={time} onChangeText={setTime} placeholder="HH:MM" placeholderTextColor={activeColors.muted} style={styles.input} />
            <View style={styles.row}>
              <Primary
                compact
                label={loading ? "Updating..." : "Save time"}
                disabled={loading || time === booking.time}
                onPress={() => {
                  setLoading(true);
                  setError(null);
                  api<{ booking: Booking }>(`/api/bookings/${booking.id}`, { method: "PATCH", body: JSON.stringify({ time }) })
                    .then((result) => {
                      setBooking(result.booking);
                      setEditing(false);
                    })
                    .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not update time."))
                    .finally(() => setLoading(false));
                }}
              />
              <Ghost
                label="Cancel"
                onPress={() => {
                  setEditing(false);
                  setTime(booking.time);
                }}
              />
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setEditing(true)}>
            <Text style={styles.link}>Update booking time</Text>
          </Pressable>
        )
      ) : null}
      {booking.status === "confirmed" ? (
        <View style={{ gap: 4 }}>
          <Pressable
            onPress={() => {
              api(`/api/bookings/${booking.id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) })
                .then(() => load())
                .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not cancel."));
            }}
          >
            <Text style={styles.error}>Cancel reservation</Text>
          </Pressable>
          <Text style={styles.note}>You can cancel until two hours before the table.</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

export function HistoryScreen() {
  const { styles } = useTheme();
  const [rows, setRows] = useState<Array<{ id: string; query: string; createdAt: string; recommendations: Array<{ id: string; position: number; restaurantName: string; matchScore: number }> }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ searches: typeof rows }>("/api/history")
      .then((result) => setRows(result.searches))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading search history..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>History</Text>
      {rows.length === 0 ? <Text style={styles.note}>Your searches will gather here.</Text> : null}
      <PagedStack>
        {rows.map((search) => (
          <View key={search.id} style={styles.card}>
            <Text style={styles.note}>{new Date(search.createdAt).toLocaleString("en-GB")}</Text>
            <Text style={styles.menuText}>{search.query}</Text>
            {search.recommendations.map((row) => (
              <Text key={row.id} style={styles.note}>
                {row.position}. {row.restaurantName} · {row.matchScore}%
              </Text>
            ))}
          </View>
        ))}
      </PagedStack>
    </Screen>
  );
}

type MealCard = { restaurant: { id: string; name: string }; summary: string; matchScore: number; time: string } | null;
type TravelDay = {
  date: string;
  city: string;
  note: string | null;
  meals: { breakfast: MealCard; lunch: MealCard; dinner: MealCard };
};

export function TravelScreen() {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [startDate, setStartDate] = useState("");
  const [cities, setCities] = useState("Munich");
  const [nights, setNights] = useState("3");
  const [partySize, setPartySize] = useState("2");
  const [notes, setNotes] = useState("");
  const [plan, setPlan] = useState<TravelDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cityList = cities.split(",").map((city) => city.trim()).filter(Boolean);

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Travel planner</Text>
      <Text style={styles.note}>Breakfast, lunch, and dinner. Separate cities with commas. A city with no houses is left blank.</Text>
      <Field label="First day" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />
      <Field label="Cities" value={cities} onChangeText={setCities} placeholder="Munich, Berlin" />
      <Field label="Days" value={nights} onChangeText={setNights} keyboard="numeric" />
      <Field label="Party" value={partySize} onChangeText={setPartySize} keyboard="numeric" />
      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder="Quiet, one splurge, one casual"
        placeholderTextColor={activeColors.muted}
        style={styles.input}
      />
      <Primary
        label="Plan the days"
        onPress={() => {
          api<{ days: TravelDay[] }>("/api/travel", {
            method: "POST",
            body: JSON.stringify({
              startDate,
              nights: Number(nights),
              partySize: Number(partySize),
              notes,
              city: cityList[0] || "Munich",
              cities: cityList,
            }),
          })
            .then((result) => {
              setPlan(result.days);
              setError(null);
            })
            .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not plan the trip."));
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {plan?.map((day) => (
        <View key={day.date} style={styles.card}>
          <Text style={styles.note}>
            {day.date} · {day.city}
          </Text>
          {day.note ? <Text style={styles.body}>{day.note}</Text> : null}
          {(["breakfast", "lunch", "dinner"] as const).map((meal) => {
            const card = day.meals[meal];
            if (!card) {
              return (
                <Text key={meal} style={styles.small}>
                  No {meal}.
                </Text>
              );
            }
            return (
              <Pressable key={meal} onPress={() => nav.push({ name: "restaurant", id: card.restaurant.id, date: day.date, time: card.time })}>
                <Text style={styles.cardTitle}>
                  {meal} · {card.time} · {card.matchScore}% · {card.restaurant.name}
                </Text>
                <Text style={styles.small}>{card.summary}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}

export function ReferralsScreen() {
  const { styles } = useTheme();
  const [link, setLink] = useState("");
  const [credit, setCredit] = useState(0);
  const [joined, setJoined] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ link: string; creditMonths: number; referrals: unknown[] }>("/api/referrals")
      .then((result) => {
        setLink(result.link);
        setCredit(result.creditMonths);
        setJoined(result.referrals.length);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading referral details..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Invite a friend</Text>
      <Text style={styles.note}>You both receive a month of Plus credit when they join with your code.</Text>
      <View style={styles.card}>
        <Text style={styles.small}>{link || "Loading your link…"}</Text>
      </View>
      <Text style={styles.small}>Credit months: {credit}</Text>
      <Text style={styles.note}>Friends joined: {joined}</Text>
      {link ? <Primary label="Share link" onPress={() => void Share.share({ message: link })} /> : null}
    </Screen>
  );
}

export function ReservationsScreen() {
  const { styles } = useTheme();
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Reservations</Text>
      <Text style={styles.note}>Direct bookings, WhatsApp, email, calls, and tables you are watching. Opening a composer is not a confirmation.</Text>
      <ReservationInbox />
    </Screen>
  );
}

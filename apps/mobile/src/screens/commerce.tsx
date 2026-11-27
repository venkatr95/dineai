import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ApiError, api } from "../api";
import { useNav, useSession } from "../state";
import { useTheme } from "../theme";
import { PagedStack } from "../browse";
import { Back, Check, Field, Ghost, MenuRow, Primary, Screen, ScreenLoader, Spinner } from "../ui";

type Deal = {
  id: string;
  restaurantId: string;
  title: string;
  summary: string;
  terms: string;
  memberRequired: boolean;
  dealType: string;
  valueAmount: number;
  partySizeMin: number;
  partySizeMax: number;
  weekdays: string[];
};

type Membership = {
  plan: "free" | "plus";
  points: number;
  redemptions: number;
  recordedSavingsEur: number;
  entitlements: string[];
};

function valueLabel(deal: Deal) {
  if (deal.dealType === "percent_off") return `${deal.valueAmount}% off food`;
  if (deal.dealType === "fixed_off") return `€${deal.valueAmount} off`;
  if (deal.dealType === "set_menu") return `Set menu €${deal.valueAmount}`;
  return "Complimentary item";
}

export function DealsScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ deals: Deal[] }>("/api/deals")
      .then((result) => setDeals(result.deals))
      .catch(() => setMessage("Offers could not be loaded."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading offers..." />;

  return (
    <Screen>
      <Text style={styles.h1}>Offers</Text>
      <Text style={styles.note}>Terms are shown before you book. Staff validate the visit. This list does not redeem anything.</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {deals.length === 0 && !message ? <Text style={styles.note}>No active offers yet.</Text> : null}
      <PagedStack>
        {deals.map((deal) => (
          <View key={deal.id} style={styles.card}>
            <Text style={styles.eyebrow}>{deal.memberRequired ? "Plus" : "Open"} · {valueLabel(deal)}</Text>
            <Text style={styles.cardTitle}>{deal.title}</Text>
            <Text style={styles.small}>{deal.summary}</Text>
            <Text style={styles.note}>
              Parties {deal.partySizeMin}–{deal.partySizeMax}
              {deal.weekdays.length ? ` · ${deal.weekdays.join(", ")}` : " · any open day"}
            </Text>
            <Text style={styles.note}>{deal.terms}</Text>
            <Primary compact label="Open restaurant" onPress={() => nav.push({ name: "restaurant", id: deal.restaurantId })} />
          </View>
        ))}
      </PagedStack>
    </Screen>
  );
}

export function MembershipScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const { user, setUser } = useSession();
  const [summary, setSummary] = useState<Membership | null>(null);
  const [loading, setLoading] = useState(true);
  const [months, setMonths] = useState("1");
  const [code, setCode] = useState("");
  const [dispute, setDispute] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    setLoading(true);
    api<Membership>("/api/membership")
      .then(setSummary)
      .catch(() => setSummary(null))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  if (loading && !summary) return <ScreenLoader label="Loading membership..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Membership</Text>
      <Text style={styles.note}>{user?.plan === "plus" ? "Plus is active on the server." : "Free discovery. Member offers stay locked until Plus is active."}</Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{summary?.plan === "plus" ? "Plus" : "Free"}</Text>
        <Text style={styles.small}>{summary?.points ?? 0} points · {summary?.redemptions ?? 0} redemptions</Text>
        <Text style={styles.note}>Recorded fixed savings €{summary?.recordedSavingsEur ?? 0}. Percent offers are not turned into a euro guess.</Text>
        {(summary?.entitlements ?? []).map((item) => (
          <Text key={item} style={styles.small}>· {item}</Text>
        ))}
      </View>
      <MenuRow label="Billing" onPress={() => nav.push({ name: "billing" })} />
      <MenuRow label="Plan terms" onPress={() => nav.push({ name: "pricing" })} />
      <MenuRow label="Loyalty ledger" onPress={() => nav.push({ name: "loyalty" })} />
      <Text style={styles.h2}>Give Plus</Text>
      <Field label="Months (1, 3, or 12)" value={months} onChangeText={setMonths} />
      <Primary
        label="Create gift code"
        onPress={() => {
          void api<{ gift: { code: string; status: string } }>("/api/gifts", { method: "POST", body: JSON.stringify({ months: Number(months) }) })
            .then((result) => setMessage(result.gift.status === "available" ? `Code ${result.gift.code}` : "Code stays locked until payment is confirmed."))
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not create a gift."));
        }}
      />
      <Field label="Redeem a code" value={code} onChangeText={setCode} />
      <Primary
        label="Redeem gift"
        onPress={() => {
          void api("/api/gifts/redeem", { method: "POST", body: JSON.stringify({ code }) })
            .then(() => {
              setMessage("Plus is active on this account.");
              if (user) setUser({ ...user, plan: "plus" });
              load();
            })
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not redeem."));
        }}
      />
      {message ? <Text style={styles.note}>{message}</Text> : null}
      <Text style={styles.h2}>Something wrong?</Text>
      <Field label="What happened" value={dispute} onChangeText={setDispute} multiline />
      <Primary
        label="Open a dispute"
        onPress={() => {
          void api("/api/disputes", { method: "POST", body: JSON.stringify({ kind: "booking", reason: dispute }) })
            .then(() => {
              setDispute("");
              setMessage("Opened. Support can see the original record.");
            })
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not open a dispute."));
        }}
      />
    </Screen>
  );
}

export function LoyaltyScreen() {
  const { styles } = useTheme();
  const [points, setPoints] = useState(0);
  const [entries, setEntries] = useState<{ id: string; points: number; rule: string; note: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ points: number; entries: { id: string; points: number; rule: string; note: string }[] }>("/api/loyalty")
      .then((result) => {
        setPoints(result.points);
        setEntries(result.entries);
      })
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading loyalty points..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Loyalty</Text>
      <Text style={styles.note}>Plus members earn 25 points when staff redeem a member offer. A reversal subtracts them.</Text>
      <Text style={styles.h2}>{points} points</Text>
      {entries.length === 0 ? <Text style={styles.note}>No points yet.</Text> : null}
      <PagedStack>
        {entries.map((entry) => (
          <View key={entry.id} style={styles.card}>
            <Text style={styles.cardTitle}>{entry.points > 0 ? `+${entry.points}` : entry.points}</Text>
            <Text style={styles.small}>{entry.rule}</Text>
            {entry.note ? <Text style={styles.note}>{entry.note}</Text> : null}
          </View>
        ))}
      </PagedStack>
    </Screen>
  );
}

export function CollectionsScreen() {
  const { styles } = useTheme();
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<{ id: string; title: string; visibility: string; restaurantIds: string[]; names: Record<string, string> }[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    setLoading(true);
    api<{ collections: { id: string; title: string; visibility: string; restaurantIds: string[] }[] }>("/api/collections?mine=1")
      .then(async (result) => {
        const ids = [...new Set(result.collections.flatMap((row) => row.restaurantIds))];
        const names: Record<string, string> = {};
        await Promise.all(
          ids.map(async (id) => {
            try {
              const payload = await api<{ restaurant: { name: string } }>(`/api/restaurants/${id}`);
              names[id] = payload.restaurant.name;
            } catch {
              names[id] = id;
            }
          }),
        );
        setRows(result.collections.map((row) => ({ ...row, names })));
      })
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  if (loading && rows.length === 0) return <ScreenLoader label="Loading collections..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Collections</Text>
      <Text style={styles.note}>Private lists stay on your account and sync after you sign in on another device.</Text>
      <Field label="Title" value={title} onChangeText={setTitle} />
      <Primary
        label="Save private collection"
        onPress={() => {
          void api("/api/collections", { method: "POST", body: JSON.stringify({ title, visibility: "private", restaurantIds: [] }) })
            .then(() => {
              setTitle("");
              setMessage("Saved.");
              load();
            })
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not save."));
        }}
      />
      {message ? <Text style={styles.note}>{message}</Text> : null}
      <PagedStack>
        {rows.map((row) => (
          <View key={row.id} style={styles.card}>
            <Text style={styles.cardTitle}>{row.title}</Text>
            <Text style={styles.note}>{row.visibility} · you</Text>
            {row.restaurantIds.length === 0 ? <Text style={styles.note}>Empty</Text> : null}
            {row.restaurantIds.map((id) => (
              <Text key={id} style={styles.small}>{row.names[id] ?? id}</Text>
            ))}
          </View>
        ))}
      </PagedStack>
    </Screen>
  );
}

export function RedeemScreen() {
  const { styles } = useTheme();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Redeem</Text>
      <Text style={styles.note}>Staff only. Enter the guest reference. A second success on the same booking is rejected.</Text>
      <Text style={styles.note}>Reference</Text>
      <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" style={styles.input} placeholder="DN-ABC123" />
      <Primary
        label={pending ? "Checking…" : "Validate and redeem"}
        disabled={pending || code.trim().length < 4}
        onPress={() => {
          setPending(true);
          setMessage(null);
          void api<{ redemption: { status: string } }>("/api/partner/redemptions", {
            method: "POST",
            body: JSON.stringify({ referenceCode: code.trim(), idempotencyKey: `phone-${code.trim()}-${Date.now()}` }),
          })
            .then((result) => setMessage(result.redemption.status === "succeeded" ? "Redeemed once." : "Not redeemed."))
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not redeem."))
            .finally(() => setPending(false));
        }}
      />
      {message ? <Text style={styles.note}>{message}</Text> : null}
      <Text style={styles.note}>A second attempt on the same booking is rejected. Opening this screen is not a redemption.</Text>
    </Screen>
  );
}

type DeskRestaurant = {
  id: string;
  name: string;
  description: string;
  phone: string | null;
  published: boolean;
  menuHighlights: string[];
};

type DeskBooking = {
  id: string;
  referenceCode: string;
  restaurantName: string;
  date: string;
  time: string;
  status: string;
  notes: string | null;
};

type DeskStaff = {
  id: string;
  userId: string;
  restaurantId: string;
  role: string;
  active: boolean;
};

type DeskDeal = {
  id: string;
  title: string;
  status: string;
  version: number;
  terms: string;
  restaurantId: string;
};

export function DeskScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [restaurants, setRestaurants] = useState<DeskRestaurant[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { description: string; phone: string; menu: string; published: boolean }>>({});
  const [bookings, setBookings] = useState<DeskBooking[]>([]);
  const [staff, setStaff] = useState<DeskStaff[]>([]);
  const [deals, setDeals] = useState<DeskDeal[]>([]);
  const [inviteRestaurant, setInviteRestaurant] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"staff" | "manager">("staff");
  const [offerRestaurant, setOfferRestaurant] = useState("");
  const [offerTitle, setOfferTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    api<{ restaurants: DeskRestaurant[] }>("/api/partner/restaurants")
      .then((result) => {
        setRestaurants(result.restaurants);
        setDrafts((current) => {
          const next = { ...current };
          for (const restaurant of result.restaurants) {
            if (next[restaurant.id]) continue;
            next[restaurant.id] = {
              description: restaurant.description,
              phone: restaurant.phone ?? "",
              menu: restaurant.menuHighlights.join("\n"),
              published: restaurant.published,
            };
          }
          return next;
        });
        setInviteRestaurant((current) => current || result.restaurants[0]?.id || "");
        setOfferRestaurant((current) => current || result.restaurants[0]?.id || "");
      })
      .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not open the desk."));
    api<{ bookings: DeskBooking[] }>("/api/partner/bookings")
      .then((result) =>
        setBookings([...result.bookings].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))),
      )
      .catch(() => setBookings([]));
    api<{ staff: DeskStaff[] }>("/api/partner/staff")
      .then((result) => setStaff(result.staff))
      .catch(() => setStaff([]));
    api<{ deals: DeskDeal[] }>("/api/partner/deals")
      .then((result) => setDeals(result.deals))
      .catch(() => setDeals([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  function saveHouse(restaurant: DeskRestaurant) {
    const draft = drafts[restaurant.id];
    if (!draft) return;
    api(`/api/partner/restaurants/${restaurant.id}`, {
      method: "PUT",
      body: JSON.stringify({
        description: draft.description,
        phone: draft.phone || null,
        published: draft.published,
        menuHighlights: draft.menu.split("\n").map((line) => line.trim()).filter(Boolean),
      }),
    })
      .then(() => setMessage("Saved."))
      .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not save."));
  }

  if (loading && restaurants.length === 0) return <ScreenLoader label="Loading partner desk..." />;

  return (
    <Screen>
      <Back label="Profile" />
      <Text style={styles.h1}>Your book.</Text>
      <Text style={styles.note}>Staff can redeem. Managers can edit the house, offers, and staff. Confirmed bookings keep the terms they were booked with.</Text>
      {restaurants.length === 0 && !message ? <Text style={styles.note}>No house is assigned to this login yet. An admin can set you as the manager.</Text> : null}
      {message ? <Text style={styles.note}>{message}</Text> : null}
      {restaurants.map((restaurant) => {
        const draft = drafts[restaurant.id];
        if (!draft) return null;
        return (
          <View key={restaurant.id} style={styles.card}>
            <Text style={styles.h2}>{restaurant.name}</Text>
            <Field label="Description" value={draft.description} onChangeText={(description) => setDrafts((current) => ({ ...current, [restaurant.id]: { ...draft, description } }))} multiline />
            <Field label="Phone" value={draft.phone} onChangeText={(phone) => setDrafts((current) => ({ ...current, [restaurant.id]: { ...draft, phone } }))} keyboard="phone-pad" />
            <Field label="Menu highlights, one per line" value={draft.menu} onChangeText={(menu) => setDrafts((current) => ({ ...current, [restaurant.id]: { ...draft, menu } }))} multiline />
            <Check label="Published on DineAI" value={draft.published} onChange={(published) => setDrafts((current) => ({ ...current, [restaurant.id]: { ...draft, published } }))} />
            <Primary label="Save house" onPress={() => saveHouse(restaurant)} />
          </View>
        );
      })}
      <Text style={styles.h2}>Reservations</Text>
      {bookings.length === 0 ? <Text style={styles.note}>No reservations yet.</Text> : null}
      <PagedStack>
        {bookings.map((booking) => (
          <View key={booking.id} style={styles.card}>
            <Text style={styles.menuText}>{booking.referenceCode} · {booking.restaurantName}</Text>
            <Text style={styles.note}>{booking.date} {booking.time} · {booking.status}</Text>
            {booking.notes ? <Text style={styles.note}>{booking.notes}</Text> : null}
          </View>
        ))}
      </PagedStack>
      <Text style={styles.h2}>Staff</Text>
      <Text style={styles.note}>Staff can redeem. Managers can edit offers. Access is limited to the restaurants listed here.</Text>
      {restaurants.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.note}>Restaurant</Text>
          {restaurants.map((restaurant) => (
            <Pressable key={restaurant.id} onPress={() => setInviteRestaurant(restaurant.id)}>
              <Text style={styles.small}>{inviteRestaurant === restaurant.id ? "● " : "○ "}{restaurant.name}</Text>
            </Pressable>
          ))}
          <Field label="Email" value={inviteEmail} onChangeText={setInviteEmail} keyboard="email-address" placeholder="person@example.com" />
          <Pressable onPress={() => setInviteRole("staff")}><Text style={styles.small}>{inviteRole === "staff" ? "● " : "○ "}Staff</Text></Pressable>
          <Pressable onPress={() => setInviteRole("manager")}><Text style={styles.small}>{inviteRole === "manager" ? "● " : "○ "}Manager</Text></Pressable>
          <Primary
            label="Add"
            onPress={() => {
              api("/api/partner/staff", { method: "POST", body: JSON.stringify({ restaurantId: inviteRestaurant, email: inviteEmail, role: inviteRole }) })
                .then(() => {
                  setInviteEmail("");
                  setMessage("Staff access saved.");
                  load();
                })
                .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not add staff."));
            }}
          />
        </View>
      ) : null}
      {staff.length === 0 ? <Text style={styles.note}>No extra staff yet.</Text> : null}
      <PagedStack>
        {staff.map((row) => (
          <View key={row.id} style={styles.card}>
            <Text style={styles.small}>{row.userId} · {row.role} · {row.active ? "active" : "inactive"}</Text>
          </View>
        ))}
      </PagedStack>
      <Text style={styles.h2}>Offers</Text>
      <Text style={styles.note}>New draft, 15% off, Tuesday–Thursday, parties of 1–2. Terms are fixed so an incomplete rule cannot be published by accident.</Text>
      {restaurants.map((restaurant) => (
        <Pressable key={`offer-${restaurant.id}`} onPress={() => setOfferRestaurant(restaurant.id)}>
          <Text style={styles.small}>{offerRestaurant === restaurant.id ? "● " : "○ "}{restaurant.name}</Text>
        </Pressable>
      ))}
      <Field label="Offer title" value={offerTitle} onChangeText={setOfferTitle} />
      <Primary
        label="Save draft"
        onPress={() => {
          api("/api/partner/deals", {
            method: "POST",
            body: JSON.stringify({
              restaurantId: offerRestaurant,
              title: offerTitle,
              summary: offerTitle,
              dealType: "percent_off",
              valueAmount: 15,
              partySizeMin: 1,
              partySizeMax: 2,
              memberRequired: true,
              weekdays: ["tue", "wed", "thu"],
              timeStart: "18:00",
              timeEnd: "22:00",
              bookingRequired: true,
              status: "draft",
              terms: "Plus members. Tuesday to Thursday, 18:00–22:00, parties of 1–2. 15% off food. One redemption per confirmed booking. Show the booking reference to staff.",
            }),
          })
            .then(() => {
              setOfferTitle("");
              setMessage("Draft saved. Publish it when the terms are final.");
              load();
            })
            .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not save the offer."));
        }}
      />
      <PagedStack>
        {deals.map((deal) => (
          <View key={deal.id} style={styles.card}>
            <Text style={styles.cardTitle}>{deal.title}</Text>
            <Text style={styles.note}>{deal.status} · version {deal.version}</Text>
            <Text style={styles.small}>{deal.terms}</Text>
            {deal.status !== "active" ? (
              <Ghost
                label="Publish"
                onPress={() => {
                  api(`/api/partner/deals/${deal.id}/status`, { method: "POST", body: JSON.stringify({ status: "active", reason: "Published from the restaurant desk." }) })
                    .then(() => load())
                    .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : "Could not publish."));
                }}
              />
            ) : null}
          </View>
        ))}
      </PagedStack>
      <MenuRow label="Redeem a visit" onPress={() => nav.push({ name: "redeem" })} />
    </Screen>
  );
}

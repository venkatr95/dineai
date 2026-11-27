import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { MUNICH_CENTER, PAGE_SIZE_OPTIONS, PLACE_CATEGORIES, SCORE_WEIGHTS } from "@dineai/config";
import { CategoryBadge, PagedStack, placeKind } from "../browse";
import { ApiError, api } from "../api";
import { useNav } from "../state";
import { useTheme } from "../theme";
import { Back, Check, Field, Ghost, MenuRow, Primary, Screen, ScreenLoader, Spinner } from "../ui";

type AdminRestaurant = {
  id: string;
  slug: string;
  name: string;
  description: string;
  address: string;
  city: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  priceLevel: number;
  typicalSpendMin: number;
  typicalSpendMax: number;
  cuisines: string[];
  features: string[];
  atmospheres: string[];
  dietary: string[];
  openingHours: Record<string, { open: string; close: string }[] | null>;
  photos: { url: string; alt: string }[];
  menuHighlights: string[];
  bookingProvider: "dineai" | "external";
  bookingUrl: string | null;
  phone: string | null;
  website: string | null;
  published: boolean;
  category?: string;
  externalId: string | null;
  managerUserId: string | null;
  rating: number;
  reviewCount: number;
  dataSource: string;
  createdAt: string;
  updatedAt: string;
};

type Contact = {
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website: string | null;
  contactSource: string;
  bookingAvailable: boolean;
  whatsappAvailable: boolean;
  emailAvailable: boolean;
  phoneAvailable: boolean;
  verifiedAt: string | null;
};

type Review = { id: string; userId: string; rating: number; body: string; createdAt: string; restaurantId: string };

type SearchRow = { id: string; name: string; city: string; neighborhood: string; published: boolean; reviewCount: number; menuHighlights: string[]; category?: string; features?: string[] };

const CLOSED_HOURS = { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null };

function lines(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function messageOf(reason: unknown, fallback: string) {
  return reason instanceof ApiError ? reason.message : fallback;
}

export function AdminHomeScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [rows, setRows] = useState<SearchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [category, setCategory] = useState("all");
  const [message, setMessage] = useState<string | null>(null);
  const [stats, setStats] = useState<Array<[string, string | number]>>([]);

  function search(nextPage = 1, nextSize = pageSize, nextCategory = category) {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (city.trim()) params.set("city", city.trim());
    if (nextCategory !== "all") params.set("category", nextCategory);
    params.set("limit", String(nextSize));
    params.set("offset", String((nextPage - 1) * nextSize));
    setMessage(null);
    setPage(nextPage);
    api<{ rows: SearchRow[]; total: number }>(`/api/admin/restaurants?${params.toString()}`)
      .then((result) => {
        setRows(result.rows);
        setTotal(result.total);
        if (result.total === 0) setMessage("No places match.");
      })
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not search the catalog.")));
  }

  useEffect(() => {
    search();
    api<Record<string, string | number | null>>("/api/admin/overview")
      .then((result) => {
        const cards: Array<[string, string | number]> = [
          ["People", result.users ?? 0],
          ["Signups, 7 days", result.signups7d ?? 0],
          ["Weekly active", result.wau ?? 0],
          ["Searches, 7 days", result.searches7d ?? 0],
          ["Searches / active", result.searchesPerActive ?? 0],
          ["Activation", `${result.activationRate ?? 0}%`],
          ["Booking conversion", `${result.bookingConversion ?? 0}%`],
          ["Satisfaction", result.satisfaction == null ? "—" : `${result.satisfaction}%`],
          ["Successful matches", result.successfulMatches ?? 0],
          ["North star", result.northStar ?? 0],
          ["Saves", result.saves ?? 0],
          ["Likes", result.likes ?? 0],
          ["Dislikes", result.dislikes ?? 0],
          ["Bookings", result.bookings ?? 0],
          ["Plus", result.plus ?? 0],
          ["Cached slots", result.availabilityRows ?? 0],
          ["Active offers", result.activeDeals ?? 0],
          ["Redemptions", result.redemptions ?? 0],
          ["Open disputes", result.openDisputes ?? 0],
        ];
        setStats(cards);
      })
      .catch(() => setStats([]));
    // The first page is the catalog index. Later searches use the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen>
      <Back label="Profile" />
      <Text style={styles.h1}>The floor, this week.</Text>
      <Text style={styles.note}>North star is successful dining matches per weekly active guest. A success is a save, a booking, or a “yes, this was useful” in the last seven days.</Text>
      <View style={styles.chips}>
        {stats.map(([label, value]) => (
          <View key={label} style={[styles.chip, styles.chipFill, { alignItems: "flex-start" }]}>
            <Text style={styles.note}>{label}</Text>
            <Text style={styles.menuText}>{value}</Text>
          </View>
        ))}
      </View>
      <MenuRow label="Feature flags and ranking" onPress={() => nav.push({ name: "adminFlags" })} />
      <MenuRow label="Feedback" onPress={() => nav.push({ name: "adminFeedback" })} />
      <MenuRow label="Audit" onPress={() => nav.push({ name: "adminAudit" })} />
      <MenuRow label="Reviews" onPress={() => nav.push({ name: "adminReviews" })} />
      <MenuRow label="Reservation contacts" onPress={() => nav.push({ name: "adminContacts" })} />
      <MenuRow label="Bookings" onPress={() => nav.push({ name: "adminBookings" })} />
      <MenuRow label="Offers" onPress={() => nav.push({ name: "adminOffers" })} />
      <MenuRow label="Loyalty" onPress={() => nav.push({ name: "adminLoyalty" })} />
      <MenuRow label="People" onPress={() => nav.push({ name: "adminPeople" })} />
      <MenuRow label="Disputes" onPress={() => nav.push({ name: "adminDisputes" })} />
      <MenuRow label="Add a restaurant" onPress={() => nav.push({ name: "adminRestaurant", id: "" })} />
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Name, neighborhood, or slug" />
      <Field label="City" value={city} onChangeText={setCity} placeholder="Munich" capital="words" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { paddingRight: 12 }]}>
          <Pressable
            onPress={() => {
              setCategory("all");
              search(1, pageSize, "all");
            }}
            style={[styles.chip, category === "all" ? styles.chipActive : null]}
          >
            <Text style={category === "all" ? styles.chipTextActive : styles.chipText}>All</Text>
          </Pressable>
          {PLACE_CATEGORIES.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                setCategory(item.id);
                search(1, pageSize, item.id);
              }}
              style={[styles.chip, category === item.id ? styles.chipActive : null]}
            >
              <Text style={category === item.id ? styles.chipTextActive : styles.chipText}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <Primary label="Search" onPress={() => search(1)} />
      {total > 0 ? (
        <Text style={styles.note}>
          Showing {(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}.
        </Text>
      ) : null}
      {total > 10 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={[styles.row, { paddingRight: 12 }]}>
            {PAGE_SIZE_OPTIONS.map((size) => (
              <Pressable
                key={size}
                onPress={() => {
                  setPageSize(size);
                  search(1, size, category);
                }}
                style={[styles.chip, pageSize === size ? styles.chipActive : null]}
              >
                <Text style={pageSize === size ? styles.chipTextActive : styles.chipText}>{size}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : null}
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {rows.map((row) => (
        <Pressable key={row.id} style={styles.card} onPress={() => nav.push({ name: "adminRestaurant", id: row.id })}>
          <Text style={styles.cardTitle}>{row.name}</Text>
          <CategoryBadge category={placeKind(row)} />
          <Text style={styles.note}>
            {row.city}
            {row.neighborhood ? ` · ${row.neighborhood}` : ""} · {row.published ? "published" : "hidden"} · {row.reviewCount} reviews · {row.menuHighlights.length} menu lines
          </Text>
        </Pressable>
      ))}
      {total > 10 ? (
        <View style={styles.between}>
          <Pressable onPress={() => search(page - 1)} disabled={page <= 1}>
            <Text style={[styles.link, page <= 1 ? { opacity: 0.4 } : null]}>Previous</Text>
          </Pressable>
          <Text style={styles.note}>
            Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
          </Text>
          <Pressable onPress={() => search(page + 1)} disabled={page * pageSize >= total}>
            <Text style={[styles.link, page * pageSize >= total ? { opacity: 0.4 } : null]}>Next</Text>
          </Pressable>
        </View>
      ) : null}
    </Screen>
  );
}

export function AdminRestaurantScreen({ id }: { id: string }) {
  const { styles } = useTheme();
  const nav = useNav();
  const creating = id.length === 0;
  const [loaded, setLoaded] = useState<AdminRestaurant | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Munich");
  const [neighborhood, setNeighborhood] = useState("");
  const [menu, setMenu] = useState("");
  const [cuisines, setCuisines] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [published, setPublished] = useState(false);
  const [kind, setKind] = useState("restaurant");
  const [contactPhone, setContactPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const [phoneAvailable, setPhoneAvailable] = useState(false);
  const [whatsappAvailable, setWhatsappAvailable] = useState(false);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewBody, setReviewBody] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [pending, setPending] = useState(false);

  function applyContact(next: Contact | null) {
    setContact(next);
    setContactPhone(next?.phone ?? "");
    setWhatsapp(next?.whatsappNumber ?? "");
    setEmail(next?.email ?? "");
    setVerified(Boolean(next?.verifiedAt));
    setPhoneAvailable(next?.phoneAvailable ?? false);
    setWhatsappAvailable(next?.whatsappAvailable ?? false);
    setEmailAvailable(next?.emailAvailable ?? false);
  }

  function load(restaurantId: string) {
    api<{ restaurant: AdminRestaurant; reviews: Review[]; contact: Contact | null }>(`/api/admin/restaurants/${restaurantId}`)
      .then((result) => {
        const restaurant = result.restaurant;
        setLoaded(restaurant);
        setName(restaurant.name);
        setSlug(restaurant.slug);
        setDescription(restaurant.description);
        setAddress(restaurant.address);
        setCity(restaurant.city);
        setNeighborhood(restaurant.neighborhood);
        setMenu(restaurant.menuHighlights.join("\n"));
        setCuisines(restaurant.cuisines.join(", "));
        setPhone(restaurant.phone ?? "");
        setWebsite(restaurant.website ?? "");
        setPublished(restaurant.published);
        setKind(placeKind(restaurant));
        setReviews(result.reviews);
        applyContact(result.contact);
      })
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load the restaurant.")));
  }

  useEffect(() => {
    if (!creating) load(id);
  }, [creating, id]);

  function contactBody() {
    return {
      phone: contactPhone.trim() || null,
      whatsappNumber: whatsapp.trim() || null,
      email: email.trim() || null,
      website: contact?.website ?? null,
      contactSource: contact?.contactSource || "admin",
      bookingAvailable: contact?.bookingAvailable ?? false,
      whatsappAvailable,
      emailAvailable,
      phoneAvailable,
      verified,
    };
  }

  async function save() {
    if (website.trim() && !/^https?:\/\//.test(website.trim())) {
      setMessage("Website needs to start with http:// or https://.");
      return;
    }
    setPending(true);
    setMessage(null);
    const shared = {
      name: name.trim(),
      slug: slug.trim(),
      description: description.trim(),
      address: address.trim(),
      city: city.trim() || "Munich",
      neighborhood: neighborhood.trim(),
      phone: phone.trim() || null,
      website: website.trim() || null,
      published,
      category: kind,
      cuisines: lines(cuisines),
      menuHighlights: menu
        .split(/\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      contact: contactBody(),
    };
    const body = loaded
      ? { ...loaded, ...shared }
      : {
          ...shared,
          latitude: MUNICH_CENTER.latitude,
          longitude: MUNICH_CENTER.longitude,
          priceLevel: 2,
          typicalSpendMin: 25,
          typicalSpendMax: 60,
          features: [],
          atmospheres: [],
          dietary: [],
          openingHours: CLOSED_HOURS,
          photos: [],
          bookingProvider: "dineai",
          bookingUrl: null,
          externalId: null,
          managerUserId: null,
        };
    try {
      const result = await api<{ restaurant: AdminRestaurant }>(creating ? "/api/admin/restaurants" : `/api/admin/restaurants/${id}`, {
        method: creating ? "POST" : "PUT",
        body: JSON.stringify(body),
      });
      setMessage("Saved.");
      if (creating) nav.push({ name: "adminRestaurant", id: result.restaurant.id });
      else load(id);
    } catch (reason) {
      setMessage(messageOf(reason, "Could not save the restaurant."));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setMessage(null);
    try {
      await api(`/api/admin/restaurants/${id}`, { method: "DELETE" });
      nav.back();
    } catch (reason) {
      setMessage(messageOf(reason, "Could not delete the restaurant."));
      setPending(false);
    }
  }

  async function addReview() {
    setMessage(null);
    try {
      await api(`/api/admin/restaurants/${id}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating: Number(reviewRating), body: reviewBody.trim() }),
      });
      setReviewBody("");
      load(id);
    } catch (reason) {
      setMessage(messageOf(reason, "Could not save the review."));
    }
  }

  async function saveReview(review: Review, rating: number, body: string) {
    setMessage(null);
    try {
      await api(`/api/admin/reviews/${review.id}`, {
        method: "PATCH",
        body: JSON.stringify({ restaurantId: id, rating, body }),
      });
      load(id);
    } catch (reason) {
      setMessage(messageOf(reason, "Could not update the review."));
    }
  }

  async function deleteReview(reviewId: string) {
    setMessage(null);
    try {
      await api(`/api/admin/reviews/${reviewId}`, { method: "DELETE" });
      load(id);
    } catch (reason) {
      setMessage(messageOf(reason, "Could not delete the review."));
    }
  }

  if (!creating && !loaded) {
    if (message) {
      return (
        <Screen>
          <Back />
          <Text style={styles.h1}>Restaurant</Text>
          <Text style={styles.error}>{message}</Text>
        </Screen>
      );
    }
    return <ScreenLoader label="Loading restaurant..." />;
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>{creating ? "Add a restaurant" : name || "Restaurant"}</Text>
      {!creating && loaded ? (
        <Text style={styles.note}>
          {loaded.rating.toFixed(1)} · {loaded.reviewCount} reviews · {loaded.dataSource}
        </Text>
      ) : null}
      {creating ? <Text style={styles.note}>Hours start closed and the house stays hidden until you publish it. Set the rest of the room on the web editor if you need photos and opening times.</Text> : null}
      <Field label="Name" value={name} onChangeText={setName} capital="words" />
      <Field label="Slug" value={slug} onChangeText={setSlug} placeholder="Filled from the name if empty" />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Field label="Address" value={address} onChangeText={setAddress} />
      <Field label="City" value={city} onChangeText={setCity} capital="words" />
      <Field label="Neighborhood" value={neighborhood} onChangeText={setNeighborhood} capital="words" />
      <Text style={styles.note}>Place type</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { paddingRight: 12 }]}>
          {PLACE_CATEGORIES.map((item) => (
            <Pressable key={item.id} onPress={() => setKind(item.id)} style={[styles.chip, kind === item.id ? styles.chipActive : null]}>
              <Text style={kind === item.id ? styles.chipTextActive : styles.chipText}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <Field label="Cuisines, comma separated" value={cuisines} onChangeText={setCuisines} />
      <Field label="Menu, one line each" value={menu} onChangeText={setMenu} multiline />
      <Field label="Public phone" value={phone} onChangeText={setPhone} keyboard="phone-pad" />
      <Field label="Public website" value={website} onChangeText={setWebsite} placeholder="https://" />
      <Check label="Published in search and on the city page" value={published} onChange={setPublished} />
      <Text style={styles.h2}>Reservation contact</Text>
      <Field label="Reservation phone" value={contactPhone} onChangeText={setContactPhone} keyboard="phone-pad" />
      <Field label="WhatsApp" value={whatsapp} onChangeText={setWhatsapp} keyboard="phone-pad" />
      <Field label="Reservation email" value={email} onChangeText={setEmail} keyboard="email-address" />
      <Check label="Phone can be offered" value={phoneAvailable} onChange={setPhoneAvailable} />
      <Check label="WhatsApp can be offered" value={whatsappAvailable} onChange={setWhatsappAvailable} />
      <Check label="Email can be offered" value={emailAvailable} onChange={setEmailAvailable} />
      <Check label="Contact details are verified" value={verified} onChange={setVerified} />
      {message ? <Text style={styles.error}>{message}</Text> : null}
      <Primary label={pending ? "Saving…" : creating ? "Add restaurant" : "Save restaurant"} onPress={save} disabled={pending || !name.trim()} />
      {!creating ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.h2}>Reviews</Text>
          {reviews.length === 0 ? <Text style={styles.note}>No reviews yet.</Text> : null}
          {reviews.map((review) => (
            <ReviewCard key={review.id} review={review} onSave={saveReview} onDelete={deleteReview} />
          ))}
          <Field label="New review" value={reviewBody} onChangeText={setReviewBody} multiline />
          <Field label="Rating, 1 to 5" value={reviewRating} onChangeText={setReviewRating} keyboard="numeric" />
          <Ghost label="Post review" onPress={addReview} />
          {armed ? (
            <Primary label={`Delete ${name} permanently`} onPress={remove} disabled={pending} />
          ) : (
            <Ghost label="Delete restaurant" onPress={() => setArmed(true)} />
          )}
          {armed ? <Ghost label="Keep it" onPress={() => setArmed(false)} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}

function ReviewCard({
  review,
  onSave,
  onDelete,
}: {
  review: Review;
  onSave: (review: Review, rating: number, body: string) => void;
  onDelete: (id: string) => void;
}) {
  const { styles } = useTheme();
  const [rating, setRating] = useState(String(review.rating));
  const [body, setBody] = useState(review.body);
  return (
    <View style={styles.card}>
      <Text style={styles.note}>{review.createdAt.slice(0, 10)}</Text>
      <Field label="Rating" value={rating} onChangeText={setRating} keyboard="numeric" />
      <Field label="Note" value={body} onChangeText={setBody} multiline />
      <View style={styles.row}>
        <Ghost label="Save review" onPress={() => onSave(review, Number(rating), body.trim())} />
        <Ghost label="Delete review" onPress={() => onDelete(review.id)} />
      </View>
    </View>
  );
}

export function AdminReviewsScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ reviews: Review[]; names: Record<string, string> }>("/api/admin/reviews")
      .then((result) => {
        setReviews(result.reviews);
        setNames(result.names);
      })
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load reviews.")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading reviews..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Reviews</Text>
      <Text style={styles.note}>Open a house to edit or delete the note.</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {reviews.length === 0 && !message ? <Text style={styles.note}>No reviews yet.</Text> : null}
      <PagedStack>
      {reviews.map((review) => (
        <Pressable key={review.id} style={styles.card} onPress={() => nav.push({ name: "adminRestaurant", id: review.restaurantId })}>
          <Text style={styles.cardTitle}>{review.rating} / 5 · {names[review.restaurantId] ?? "Restaurant"}</Text>
          <Text style={styles.small}>{review.body}</Text>
        </Pressable>
      ))}
      </PagedStack>
    </Screen>
  );
}

export function AdminContactsScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [contacts, setContacts] = useState<Array<Contact & { restaurantId: string }>>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ contacts: Array<Contact & { restaurantId: string }>; names: Record<string, string> }>("/api/admin/contacts")
      .then((result) => {
        setContacts(result.contacts);
        setNames(result.names);
      })
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load contacts.")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ScreenLoader label="Loading contacts..." />;

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Contacts</Text>
      <Text style={styles.note}>These channels are handoffs. A verified contact is not a sent reservation.</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {contacts.length === 0 && !message ? <Text style={styles.note}>No reservation contacts yet.</Text> : null}
      <PagedStack>
      {contacts.map((contact) => (
        <Pressable key={contact.restaurantId} style={styles.card} onPress={() => nav.push({ name: "adminRestaurant", id: contact.restaurantId })}>
          <Text style={styles.cardTitle}>{names[contact.restaurantId] ?? "Restaurant"}</Text>
          <Text style={styles.note}>
            {[contact.phone, contact.whatsappNumber, contact.email].filter(Boolean).join(" · ") || "No details"} · {contact.verifiedAt ? "verified" : "not verified"}
          </Text>
        </Pressable>
      ))}
      </PagedStack>
    </Screen>
  );
}

export function AdminFlagsScreen() {
  const { styles } = useTheme();
  const [flags, setFlags] = useState<Array<{ key: string; enabled: boolean; description: string }>>([]);
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ flags: Array<{ key: string; enabled: boolean; description: string }>; weights: Record<string, number> }>("/api/admin/flags")
      .then((result) => {
        setFlags(result.flags);
        const next: Record<string, string> = {};
        for (const key of Object.keys(SCORE_WEIGHTS)) next[key] = String(result.weights[key] ?? 0);
        setWeights(next);
      })
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not load feature flags.")));
  }

  useEffect(() => {
    load();
  }, []);

  function toggle(flag: { key: string; enabled: boolean }) {
    api("/api/admin/flags", { method: "PUT", body: JSON.stringify({ key: flag.key, enabled: !flag.enabled }) })
      .then(load)
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not update the flag.")));
  }

  function saveWeights() {
    const next: Record<string, number> = {};
    for (const key of Object.keys(SCORE_WEIGHTS)) next[key] = Number(weights[key] ?? 0);
    api("/api/admin/weights", { method: "PUT", body: JSON.stringify(next) })
      .then(() => {
        setMessage("Weights saved.");
        load();
      })
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Weights were rejected.")));
  }

  function ingest(source: "seed" | "feed") {
    setMessage("Syncing…");
    api<{ inserted: number; updated: number }>("/api/admin/ingestion", { method: "POST", body: JSON.stringify({ source }) })
      .then((result) => setMessage(`Inserted ${result.inserted}, updated ${result.updated}.`))
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Sync failed.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Features</Text>
      {flags.map((flag) => (
        <View key={flag.key} style={styles.card}>
          <Text style={styles.cardTitle}>{flag.key}</Text>
          <Text style={styles.note}>{flag.description}</Text>
          <Ghost label={flag.enabled ? "On" : "Off"} onPress={() => toggle(flag)} />
        </View>
      ))}
      <Text style={styles.h2}>Ranking weights</Text>
      <Text style={styles.note}>They need to sum to about 1.</Text>
      {Object.keys(SCORE_WEIGHTS).map((key) => (
        <Field key={key} label={key} value={weights[key] ?? ""} onChangeText={(value) => setWeights((current) => ({ ...current, [key]: value }))} keyboard="numeric" />
      ))}
      <Primary label="Save weights" onPress={saveWeights} />
      <Text style={styles.h2}>Catalog sync</Text>
      <Text style={styles.note}>Seed houses are original. Sync writes into the live catalog.</Text>
      <View style={styles.row}>
        <Ghost label="Sync seed catalog" onPress={() => ingest("seed")} />
        <Ghost label="Sync licensed feed" onPress={() => ingest("feed")} />
      </View>
      {message ? <Text style={styles.error}>{message}</Text> : null}
    </Screen>
  );
}

type AdminBooking = {
  id: string;
  referenceCode: string;
  restaurantName: string;
  date: string;
  time: string;
  partySize: number;
  status: string;
  bookingType?: string;
};

export function AdminBookingsScreen() {
  const { styles } = useTheme();
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ bookings: AdminBooking[] }>("/api/admin/bookings")
      .then((result) => setBookings(result.bookings.slice().sort((a, b) => (a.date < b.date ? 1 : -1))))
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load bookings.")));
  }

  useEffect(() => {
    load();
  }, []);

  function cancel(id: string) {
    api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) })
      .then(load)
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not cancel the booking.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Bookings</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {bookings.length === 0 && !message ? <Text style={styles.note}>No reservations yet.</Text> : null}
      <PagedStack>
      {bookings.map((booking) => (
        <View key={booking.id} style={styles.card}>
          <Text style={styles.cardTitle}>{booking.referenceCode}</Text>
          <Text style={styles.small}>{booking.restaurantName}</Text>
          <Text style={styles.note}>
            {booking.date} {booking.time} · party {booking.partySize} · {booking.status}
            {booking.bookingType === "deal" ? " · deal" : ""}
          </Text>
          {booking.status !== "cancelled" ? <Ghost label="Cancel booking" onPress={() => cancel(booking.id)} /> : null}
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

type AdminDeal = { id: string; title: string; status: string; restaurantId: string; terms: string };

export function AdminOffersScreen() {
  const { styles } = useTheme();
  const [deals, setDeals] = useState<AdminDeal[]>([]);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ deals: AdminDeal[] }>("/api/admin/deals")
      .then((result) => setDeals(result.deals))
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not load offers.")));
  }

  useEffect(() => {
    load();
  }, []);

  function suspend(id: string) {
    api("/api/admin/deals/status", { method: "POST", body: JSON.stringify({ dealId: id, status: "suspended", reason }) })
      .then(() => {
        setReason("");
        load();
      })
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not suspend the offer.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Offers</Text>
      <Text style={styles.note}>Suspending an offer blocks new redemptions. Confirmed bookings keep the terms the guest accepted.</Text>
      <Field label="Reason for the next suspension" value={reason} onChangeText={setReason} />
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {deals.length === 0 && !message ? <Text style={styles.note}>No offers yet.</Text> : null}
      <PagedStack>
      {deals.map((deal) => (
        <View key={deal.id} style={styles.card}>
          <Text style={styles.cardTitle}>{deal.title}</Text>
          <Text style={styles.note}>{deal.status}</Text>
          <Text style={styles.small}>{deal.terms}</Text>
          {deal.status !== "suspended" ? <Ghost label="Suspend" onPress={() => suspend(deal.id)} /> : null}
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

type AdminRedemption = { id: string; status: string; userId: string; restaurantId: string; createdAt: string; reason: string };

export function AdminLoyaltyScreen() {
  const { styles } = useTheme();
  const [userId, setUserId] = useState("");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [redemptions, setRedemptions] = useState<AdminRedemption[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ redemptions: AdminRedemption[] }>("/api/admin/redemptions")
      .then((result) => setRedemptions(result.redemptions))
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not load redemptions.")));
  }

  useEffect(() => {
    load();
  }, []);

  function adjust() {
    api("/api/admin/loyalty", {
      method: "POST",
      body: JSON.stringify({ userId: userId.trim(), points: Number(points), reason: reason.trim() }),
    })
      .then(() => {
        setMessage("Points recorded.");
        setPoints("");
        setReason("");
      })
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not adjust points.")));
  }

  function reverse(id: string) {
    api("/api/admin/redemptions/reverse", { method: "POST", body: JSON.stringify({ redemptionId: id, reason: reason.trim() }) })
      .then(() => {
        setMessage("Redemption reversed.");
        load();
      })
      .catch((reasonError: unknown) => setMessage(messageOf(reasonError, "Could not reverse the redemption.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Loyalty</Text>
      <Text style={styles.note}>Adjustments need a reason. Reversal uses the same reason field and writes a negative points entry when points were earned.</Text>
      <Field label="Guest user id" value={userId} onChangeText={setUserId} />
      <Field label="Points" value={points} onChangeText={setPoints} keyboard="numeric" />
      <Field label="Reason" value={reason} onChangeText={setReason} />
      <Primary label="Record adjustment" onPress={adjust} />
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {redemptions.length === 0 ? <Text style={styles.note}>No redemptions yet.</Text> : null}
      <PagedStack>
      {redemptions.map((redemption) => (
        <View key={redemption.id} style={styles.card}>
          <Text style={styles.cardTitle}>{redemption.status}</Text>
          <Text style={styles.note}>
            {redemption.createdAt.slice(0, 10)} · {redemption.userId}
          </Text>
          {redemption.status === "succeeded" ? <Ghost label="Reverse redemption" onPress={() => reverse(redemption.id)} /> : null}
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

type AdminPerson = { id: string; fullName: string; email: string; role: "user" | "partner" | "admin"; plan: string };

export function AdminPeopleScreen() {
  const { styles } = useTheme();
  const [people, setPeople] = useState<AdminPerson[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ users: AdminPerson[] }>("/api/admin/users")
      .then((result) => setPeople(result.users))
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load people.")));
  }

  useEffect(() => {
    load();
  }, []);

  function setRole(userId: string, role: AdminPerson["role"]) {
    api(`/api/admin/users/${userId}`, { method: "PATCH", body: JSON.stringify({ role }) })
      .then(load)
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not change the role.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>People</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      <PagedStack>
      {people.map((person) => (
        <View key={person.id} style={styles.card}>
          <Text style={styles.cardTitle}>{person.fullName}</Text>
          <Text style={styles.note}>
            {person.email} · {person.plan} · {person.role}
          </Text>
          <View style={styles.row}>
            <Ghost label="Guest" onPress={() => setRole(person.id, "user")} />
            <Ghost label="Partner" onPress={() => setRole(person.id, "partner")} />
            <Ghost label="Admin" onPress={() => setRole(person.id, "admin")} />
          </View>
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

type AdminDispute = { id: string; kind: string; status: string; reason: string; resolution: string | null };

export function AdminDisputesScreen() {
  const { styles } = useTheme();
  const [disputes, setDisputes] = useState<AdminDispute[]>([]);
  const [resolution, setResolution] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ disputes: AdminDispute[] }>("/api/admin/disputes")
      .then((result) => setDisputes(result.disputes))
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load disputes.")));
  }

  useEffect(() => {
    load();
  }, []);

  function resolve(id: string, status: "resolved" | "rejected") {
    api(`/api/admin/disputes/${id}/resolve`, { method: "POST", body: JSON.stringify({ status, resolution }) })
      .then(() => {
        setResolution("");
        load();
      })
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not update the dispute.")));
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Disputes</Text>
      <Field label="Resolution note" value={resolution} onChangeText={setResolution} />
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {disputes.length === 0 && !message ? <Text style={styles.note}>No disputes.</Text> : null}
      <PagedStack>
      {disputes.map((dispute) => (
        <View key={dispute.id} style={styles.card}>
          <Text style={styles.cardTitle}>{dispute.kind} · {dispute.status}</Text>
          <Text style={styles.small}>{dispute.reason}</Text>
          {dispute.resolution ? <Text style={styles.note}>{dispute.resolution}</Text> : null}
          {dispute.status === "open" ? (
            <View style={styles.row}>
              <Ghost label="Resolve" onPress={() => resolve(dispute.id, "resolved")} />
              <Ghost label="Reject" onPress={() => resolve(dispute.id, "rejected")} />
            </View>
          ) : null}
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

export function AdminFeedbackScreen() {
  const { styles } = useTheme();
  const [rows, setRows] = useState<Array<{ id: string; useful: boolean; reason: string }>>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ feedback: Array<{ id: string; useful: boolean; reason: string }> }>("/api/admin/feedback")
      .then((result) => setRows([...result.feedback].reverse()))
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load feedback.")));
  }, []);

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Was this useful?</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {rows.length === 0 && !message ? <Text style={styles.note}>No answers yet.</Text> : null}
      <PagedStack>
      {rows.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.menuText}>{item.useful ? "Useful" : "Not useful"}</Text>
          <Text style={styles.note}>{item.reason || "No note."}</Text>
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

export function AdminAuditScreen() {
  const { styles } = useTheme();
  const [rows, setRows] = useState<Array<{ id: string; action: string; target: string; createdAt: string }>>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ audit: Array<{ id: string; action: string; target: string; createdAt: string }> }>("/api/admin/audit")
      .then((result) => setRows([...result.audit].reverse()))
      .catch((reason: unknown) => setMessage(messageOf(reason, "Could not load the audit log.")));
  }, []);

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Audit</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {rows.length === 0 && !message ? <Text style={styles.note}>No admin actions yet.</Text> : null}
      <PagedStack>
      {rows.map((entry) => (
        <View key={entry.id} style={styles.card}>
          <Text style={styles.menuText}>{entry.action}</Text>
          <Text style={styles.note}>{entry.target} · {entry.createdAt}</Text>
        </View>
      ))}
      </PagedStack>
    </Screen>
  );
}

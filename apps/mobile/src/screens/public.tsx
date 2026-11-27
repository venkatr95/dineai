import { useEffect, useState } from "react";
import { Image, Linking, Pressable, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { CITIES, FREE_SEARCHES_PER_MONTH, PLUS_PRICE_EUR, QUICK_PROMPTS, cuisineLabel, priceLabel } from "@dineai/config";
import { CategoryBadge, CategoryTabs, ListPager, placeKind, useFoodBrowse, usePager } from "../browse";
import { reservationPolicyOf } from "@dineai/utils";
import { PlaceFacts } from "../place-facts";
import { api } from "../api";
import { useNav, useSession } from "../state";
import type { Restaurant, Review } from "../types";
import { useTheme } from "../theme";
import { Back, Field, LanguagePicker, Primary, Screen, ScreenLoader, SkeletonCard, Spinner } from "../ui";

export function WelcomeScreen() {
  const { t } = useTranslation();
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const { setPendingQuery } = useSession();
  const [wish, setWish] = useState("");

  function start(query: string) {
    if (query.trim()) setPendingQuery(query.trim());
    nav.push({ name: "auth", mode: "signup" });
  }

  return (
    <Screen>
      <View style={styles.between}>
        <Text style={styles.brand}>DineAI</Text>
        <Pressable onPress={() => nav.push({ name: "auth", mode: "login" })}>
          <Text style={styles.link}>Sign in</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Pressable onPress={() => nav.push({ name: "pricing" })}>
          <Text style={styles.note}>Pricing</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "cities" })}>
          <Text style={styles.note}>Cities</Text>
        </Pressable>
      </View>
      <LanguagePicker />
      <Text style={styles.eyebrow}>{t("web.munich_tonight")}</Text>
      <Text style={styles.h1}>{t("web.find_somewhere")}</Text>
      <Text style={styles.note}>{t("web.tell_us")}</Text>
      <View style={styles.composer}>
        <TextInput
          value={wish}
          onChangeText={setWish}
          multiline
          placeholder={t("web.placeholder")}
          placeholderTextColor={activeColors.muted}
          style={styles.composerInput}
        />
        <View style={styles.between}>
          <Text style={[styles.note, { flex: 1 }]}>{t("web.no_filter")}</Text>
          <Primary compact label={t("web.find_table")} onPress={() => start(wish)} />
        </View>
      </View>
      <View style={styles.chips}>
        {QUICK_PROMPTS.map((prompt) => (
          <Pressable key={prompt.id} onPress={() => start(prompt.query)} style={[styles.chip, styles.chipFill]}>
            <Text style={styles.chipText}>
              {prompt.emoji} {prompt.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.hero}>
        <Text style={styles.heroKicker}>{t("web.match_not_rating")}</Text>
        <Text style={styles.heroTitle}>94% match</Text>
        <Text style={[styles.h2, { color: "#fff" }]}>Le Jardin</Text>
        <Text style={styles.heroBody}>French · €€€ · Lehel</Text>
        <Text style={styles.heroBody}>
          Quiet, intimate, and French — the three things you keep asking for. A typical dinner sits inside your €70 ceiling. Wine is the point of the list.
        </Text>
        <View style={styles.row}>
          {["19:15", "19:30", "20:00"].map((time) => (
            <View key={time} style={styles.heroSlot}>
              <Text style={styles.heroSlotText}>{time}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.heroBody}>AI Match is personal. It is not a quality score.</Text>
      </View>
      {(
        [
          [t("web.say_plainly"), t("web.say_desc")],
          [t("web.ranked"), t("web.ranked_desc")],
          [t("web.then_book"), t("web.book_desc")],
          [t("web.open_now"), t("web.open_desc")],
        ] as const
      ).map(([title, body]) => (
        <View key={title} style={styles.card}>
          <Text style={styles.h2}>{title}</Text>
          <Text style={styles.note}>{body}</Text>
        </View>
      ))}
      <View style={styles.footer}>
        <Text style={styles.footerTitle}>DineAI</Text>
        <Text style={styles.footerText}>Tell us the night. We find the room and a table.</Text>
        <Text style={styles.footerText}>Product</Text>
        <Pressable onPress={() => nav.push({ name: "city", slug: "munich" })}>
          <Text style={styles.footerLink}>Munich</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "pricing" })}>
          <Text style={styles.footerLink}>Plus</Text>
        </Pressable>
        <Text style={styles.footerText}>Cities next</Text>
        <Pressable onPress={() => nav.push({ name: "cities" })}>
          <Text style={styles.footerLink}>Berlin, Vienna, Zurich, Amsterdam</Text>
        </Pressable>
        <Text style={styles.footerText}>Legal</Text>
        <Pressable onPress={() => nav.push({ name: "privacyPolicy" })}>
          <Text style={styles.footerLink}>Privacy</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "terms" })}>
          <Text style={styles.footerLink}>Terms</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "cookies" })}>
          <Text style={styles.footerLink}>Cookies</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "faq" })}>
          <Text style={styles.footerLink}>FAQ</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const FAQ = [
  ["Can I make multiple bookings in one day?", "No. To ensure fair access to tables for everyone, you are only permitted to hold one active booking per restaurant per day. You cannot reserve two different timeslots for the same day."],
  ["Can I change the time of my reservation?", "Yes. You can adjust the time of your reservation without penalty directly through the app up to 3 hours prior to your scheduled arrival, subject to table availability."],
  ["What happens if I need to cancel at the last minute?", "You can cancel a confirmed DineAI reservation without penalty up to 3 hours before the table. Cancellations made within 3 hours of the reservation start time are late cancellations and are subject to a fee of 1 EUR."],
  ["Is there a maximum party size?", "The standard maximum party size is 20 guests. If you need to book a larger event, contact the restaurant directly."],
  ["What is DineAI Plus?", "DineAI Plus is the premium tier for advanced access, taste profiling, and concierge-level service. It is billed monthly through Stripe."],
] as const;

export function FaqScreen() {
  const { styles } = useTheme();
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Frequently Asked Questions</Text>
      {FAQ.map(([title, body]) => (
        <View key={title} style={styles.card}>
          <Text style={styles.menuText}>{title}</Text>
          <Text style={styles.small}>{body}</Text>
        </View>
      ))}
    </Screen>
  );
}

export function TermsScreen() {
  const { styles } = useTheme();
  const paragraphs = [
    "DineAI is a dining concierge. A confirmed reservation is an agreement between you and the restaurant. The catalog shipped with a fresh install is a set of original houses used to run the product until a licensed feed is connected.",
    "AI Match is a personal fit score. It is not a health inspection, a critic's score, or a promise that you will like the room. Explanations only use attributes stored on the restaurant and the reasons produced by the ranking.",
    "Booking rules: you may hold one active booking per restaurant per calendar day. You may adjust the time up to 3 hours prior to arrival, subject to availability.",
    "Cancellations: you can cancel a confirmed reservation up to 3 hours before the table without penalty. Cancellations inside 3 hours are subject to a late cancellation fee of 1 EUR. External booking links follow that provider's rules.",
    "DineAI Plus is billed monthly through Stripe when you subscribe. You can cancel from the billing portal. Referral credit applies only when a coupon is configured for this deployment.",
    "Do not use the service to harass restaurants, scrape the catalog for resale, or create accounts for other people.",
  ];
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Terms</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph.slice(0, 24)} style={styles.small}>
          {paragraph}
        </Text>
      ))}
    </Screen>
  );
}

export function PrivacyPolicyScreen() {
  const { styles } = useTheme();
  const paragraphs = [
    "DineAI stores the account you create, the taste profile you set, the searches you run, the restaurants you save, and the reservations you make. That data is used to rank restaurants for you and to send booking confirmations and reminders you opted into.",
    "Match scores are personal. They are not sold as a public quality rating, and they are not shared with other guests as a score about you.",
    "You can download a JSON copy of your account from Settings, and you can delete the account. Deletion removes your profile, preferences, searches, bookings, reviews, and notifications from the application database. Payment records held by Stripe follow Stripe's retention rules.",
    "Location is read only when you allow it, and only to measure distance for that search. Marketing email is sent only after you tick the consent box. Cookie consent is stored on this device and recorded as a consent event.",
    "Contact the address in your booking emails to exercise access, correction, or deletion rights if you cannot sign in.",
  ];
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Privacy</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph.slice(0, 24)} style={styles.small}>
          {paragraph}
        </Text>
      ))}
    </Screen>
  );
}

export function CookiesScreen() {
  const { styles } = useTheme();
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Cookies</Text>
      <Text style={styles.small}>The sign-in cookie keeps you logged in. It is required for reservations, saved restaurants, and settings.</Text>
      <Text style={styles.small}>
        A preference on this device remembers whether you accepted optional cookies. Optional cookies are not used for advertising. If error monitoring is configured, it receives technical failure reports, not the text of your searches.
      </Text>
      <Text style={styles.small}>You can choose essential-only from the banner. The choice is stored on this device and recorded as a consent event.</Text>
    </Screen>
  );
}

export function PricingScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  return (
    <Screen>
      <Back />
      <Text style={styles.eyebrow}>DineAI Plus</Text>
      <Text style={styles.h1}>The concierge stays free while we learn the city.</Text>
      <Text style={styles.note}>
        Search, match, and booking are open during launch. Plus is €{PLUS_PRICE_EUR.toFixed(2)} a month when the free-search limit is switched on: {FREE_SEARCHES_PER_MONTH} concierge searches a month on the free plan, unlimited searches and the travel planner on Plus.
      </Text>
      <View style={styles.card}>
        <Text style={styles.h2}>Guest</Text>
        <Text style={styles.note}>€0</Text>
        <Text style={styles.small}>Natural-language search</Text>
        <Text style={styles.small}>Personal AI Match, with reasons</Text>
        <Text style={styles.small}>Reservations at open tables</Text>
        <Text style={styles.small}>Saved restaurants and taste profile</Text>
      </View>
      <View style={styles.hero}>
        <Text style={[styles.h2, { color: "#fff" }]}>Plus</Text>
        <Text style={styles.heroBody}>€{PLUS_PRICE_EUR.toFixed(2)} / month</Text>
        <Text style={styles.heroBody}>Unlimited concierge searches once limits are on</Text>
        <Text style={styles.heroBody}>Multi-night travel planner</Text>
        <Text style={styles.heroBody}>Referral credit toward the first months</Text>
        <Primary label="Create an account" onPress={() => nav.push({ name: "auth", mode: "signup" })} />
      </View>
    </Screen>
  );
}

export function CitiesScreen() {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [query, setQuery] = useState("");
  const rows = CITIES.filter((city) => city.name.toLowerCase().includes(query.trim().toLowerCase()));
  const pager = usePager(rows.length, query);
  const visible = rows.slice(pager.start, pager.end);
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Cities</Text>
      <Text style={styles.note}>Munich is open. The next cities take a note and wait.</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Find a city"
        placeholderTextColor={activeColors.muted}
        style={styles.input}
      />
      <ListPager pager={pager} />
      {visible.map((city) => (
        <Pressable key={city.slug} style={styles.card} onPress={() => nav.push({ name: "city", slug: city.slug })}>
          <Text style={styles.cardTitle}>{city.name}</Text>
          <Text style={styles.note}>
            {city.country} · {city.launched ? "Open" : "Waitlist"}
          </Text>
        </Pressable>
      ))}
    </Screen>
  );
}

export function CityScreen({ slug }: { slug: string }) {
  const { styles } = useTheme();
  const nav = useNav();
  const city = CITIES.find((item) => item.slug === slug);
  const [rows, setRows] = useState<Restaurant[]>([]);
  const browse = useFoodBrowse(rows, placeKind);
  const [loading, setLoading] = useState(Boolean(city?.launched));
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!city?.launched) return;
    setLoading(true);
    api<{ restaurants: Restaurant[] }>(`/api/restaurants?city=${encodeURIComponent(city.name)}`)
      .then((result) => setRows(result.restaurants))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [city?.launched, city?.name]);

  if (!city) {
    return (
      <Screen>
        <Back />
        <Text style={styles.h1}>City</Text>
        <Text style={styles.note}>That city is not in the book.</Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.eyebrow}>{city.country}</Text>
      <Text style={styles.h1}>{city.name}</Text>
      {city.launched ? (
        <>
          <Text style={styles.note}>A short book of rooms in {city.name}. Each one shows whether it is open, today's hours, and whether a reservation is required.</Text>
          <CategoryTabs value={browse.category} onChange={browse.setCategory} counts={browse.counts} total={rows.length} />
          <ListPager pager={browse.pager} />
          {loading && rows.length === 0 ? (
            <View style={{ gap: 12 }}>
              <SkeletonCard height={200} />
              <SkeletonCard height={200} />
            </View>
          ) : null}
          {!loading && rows.length === 0 ? <Text style={styles.note}>No rooms in this book yet.</Text> : null}
          {!loading && rows.length > 0 && browse.filtered.length === 0 ? <Text style={styles.note}>No places in this category.</Text> : null}
          {browse.pageItems.map((restaurant) => (
            <Pressable key={restaurant.id} style={[styles.card, styles.cardFlush]} onPress={() => nav.push({ name: "house", id: restaurant.id, cityName: city.name })}>
              {restaurant.photos[0]?.url ? (
                <Image source={{ uri: restaurant.photos[0].url }} style={styles.photo} accessibilityLabel={restaurant.photos[0].alt || restaurant.name} />
              ) : null}
              <View style={{ padding: 16, gap: 4 }}>
                <CategoryBadge category={placeKind(restaurant)} />
                <Text style={styles.cardTitle}>{restaurant.name}</Text>
                <Text style={styles.note}>
                  {restaurant.cuisines.map(cuisineLabel).join(" · ")} · {priceLabel(restaurant.priceLevel)} · {restaurant.neighborhood}
                </Text>
                <PlaceFacts place={restaurant} />
                {restaurant.website ? (
                  <Text style={styles.note}>Website · {restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </>
      ) : done ? (
        <Text style={styles.small}>You are on the {city.name} list. We will write when the city opens.</Text>
      ) : (
        <>
          <Text style={styles.note}>{city.name} is next. Leave an email and we will open the book there first for you.</Text>
          <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" placeholder="you@example.com" />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Primary
            label="Join the list"
            onPress={() => {
              setError(null);
              api("/api/waitlist", { method: "POST", body: JSON.stringify({ email, city: city.name }) })
                .then(() => setDone(true))
                .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not join the list."));
            }}
          />
        </>
      )}
    </Screen>
  );
}

export function HouseScreen({ id, cityName }: { id: string; cityName: string }) {
  const { styles } = useTheme();
  const nav = useNav();
  const { user, setAfterAuth } = useSession();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ restaurant: Restaurant; reviews: Review[] }>(`/api/restaurants/${id}`)
      .then((result) => {
        setRestaurant(result.restaurant);
        setReviews((result.reviews ?? []).slice(0, 8));
      })
      .catch(() => setRestaurant(null))
      .finally(() => setLoading(false));
  }, [id]);

  function reserve() {
    const dest = { name: "restaurant" as const, id };
    if (user) {
      nav.push(dest);
      return;
    }
    setAfterAuth(dest);
    nav.push({ name: "auth", mode: "login" });
  }

  if (loading) return <ScreenLoader label="Loading house details..." />;

  if (!restaurant) {
    return (
      <Screen>
        <Back />
        <Text style={styles.h1}>Restaurant</Text>
        <Text style={styles.note}>This house could not be opened.</Text>
      </Screen>
    );
  }

  const photo = restaurant.photos[0];
  return (
    <Screen>
      <Back />
      {photo?.url ? <Image source={{ uri: photo.url }} style={[styles.photo, { borderRadius: 28 }]} accessibilityLabel={photo.alt || restaurant.name} /> : null}
      <Text style={styles.note}>
        {cityName} · {restaurant.neighborhood}
      </Text>
      <Text style={styles.h1}>{restaurant.name}</Text>
      <Text style={styles.note}>
        {restaurant.cuisines.map(cuisineLabel).join(" · ")} · {priceLabel(restaurant.priceLevel)}
        {restaurant.typicalSpendMin !== undefined && restaurant.typicalSpendMax !== undefined
          ? ` · about €${restaurant.typicalSpendMin}–${restaurant.typicalSpendMax}`
          : ""}
      </Text>
      <Text style={styles.body}>{restaurant.description}</Text>
      <Text style={styles.note}>{restaurant.address}</Text>
      {restaurant.website ? (
        <Pressable onPress={() => void Linking.openURL(restaurant.website!)}>
          <Text style={styles.note}>Website · {restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</Text>
        </Pressable>
      ) : null}
      <PlaceFacts place={restaurant} />
      {restaurant.menuHighlights.map((item) => (
        <Text key={item} style={styles.small}>
          · {item}
        </Text>
      ))}
      <Primary
        label={reservationPolicyOf(restaurant) === "not_required" ? "Walk in, or hold a table" : "See times and reserve"}
        onPress={reserve}
      />
      <Text style={styles.h2}>From guests</Text>
      {reviews.length === 0 ? <Text style={styles.note}>New on DineAI. Guest notes appear after a meal.</Text> : null}
      {reviews.map((review) => (
        <View key={review.id} style={styles.card}>
          <Text style={styles.menuText}>{review.rating} / 5</Text>
          <Text style={styles.small}>{review.body}</Text>
        </View>
      ))}
    </Screen>
  );
}


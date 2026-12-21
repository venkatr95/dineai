import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { CUISINES, LAUNCH_CITY, QUICK_PROMPTS, cuisineLabel, priceLabel } from "@dineai/config";
import { CategoryBadge, CategoryTabs, ListPager, placeKind, useFoodBrowse } from "../browse";
import { MARIENPLATZ, REFINEMENT_CHIPS, applyRefinement, reservationNote, reservationPolicyOf, speechLocale } from "@dineai/utils";
import { PlaceFacts } from "../place-facts";
import { ApiError, api, type TableFallback } from "../api";
import { distanceKm, todayIso } from "../format";
import { LocationChip, geocode, readDeviceLocation, usePlace } from "../location";
import { loadMapbox } from "../mapbox";
import { ExpoMapboxFallback } from "../components/ExpoMapboxFallback";
import { FallbackPanel, ReservationChannelPicker, SlotWatchButton } from "../reservation";
import { useNav, useSession } from "../state";
import { SpeechSheet } from "../speech-sheet";
import { SPEECH_PAGE, captureSpeech } from "../voice";
import type { Booking, Card, Restaurant, Review, SearchIntent, SearchResult, Slot } from "../types";
import { useTheme } from "../theme";
import { Back, Field, Ghost, Primary, Screen, Secondary, ScreenLoader, SkeletonCard, Spinner } from "../ui";

function recommendationCategory(card: Card): string {
  return placeKind(card.restaurant);
}

function websiteLine(value: string | null | undefined): string | null {
  if (!value) return null;
  const host = value.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  return host ? `Website · ${host}` : null;
}

export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const { pendingQuery, setPendingQuery } = useSession();
  const { place } = usePlace();
  const [query, setQuery] = useState("");
  const [locationString, setLocationString] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [listen, setListen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [voice, setVoice] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const matches = useFoodBrowse(result?.recommendations ?? [], recommendationCategory);
  const [reserve, setReserve] = useState<Card | null>(null);
  const [nextTable, setNextTable] = useState<{ restaurantName: string; date: string; time: string; referenceCode: string; secondsLeft: number } | null>(null);
  const [visitPrompt, setVisitPrompt] = useState<{ bookingId: string; restaurantName: string } | null>(null);
  const [visitNote, setVisitNote] = useState<string | null>(null);
  const ran = useRef<string | null>(null);

  useEffect(() => {
    api<{ flags: { key: string; enabled: boolean }[] }>("/api/flags")
      .then((payload) => setVoice(payload.flags.some((flag) => flag.key === "voice_search" && flag.enabled)))
      .catch(() => undefined);
    api<{ booking: typeof nextTable }>("/api/widget/next")
      .then((result) => setNextTable(result.booking))
      .catch(() => undefined);
    void readDeviceLocation().then((location) => {
      if (!location) return;
      void api<{ prompt: typeof visitPrompt }>(`/api/visits/nearby?lat=${location.latitude}&lng=${location.longitude}`)
        .then((result) => setVisitPrompt(result.prompt))
        .catch(() => undefined);
    });
  }, []);

  const search = useCallback(
    async (text: string, intent?: SearchIntent, pinned?: { latitude: number; longitude: number } | null) => {
      const trimmed = text.trim();
      if (trimmed.length < 2 && !intent) return;
      setLoading(true);
      setError(null);
      let location: { latitude: number; longitude: number } | null = pinned === undefined ? null : pinned;
      if (location == null && locationString.trim()) location = await geocode(locationString);
      if (location == null && !pinned && place) location = { latitude: place.latitude, longitude: place.longitude };
      if (location == null && !pinned) location = await readDeviceLocation();
      try {
        const payload = await api<SearchResult>("/api/recommendations", {
          method: "POST",
          body: JSON.stringify({ query: intent?.rawQuery || trimmed, location, intent, language: i18n.language }),
        });
        setResult(payload);
      } catch (reason) {
        setResult(null);
        setError(reason instanceof ApiError ? reason.message : "The concierge could not search just now.");
      } finally {
        setLoading(false);
      }
    },
    [i18n.language, locationString, place],
  );

  useEffect(() => {
    if (!pendingQuery || ran.current === pendingQuery) return;
    ran.current = pendingQuery;
    setQuery(pendingQuery);
    void search(pendingQuery).finally(() => setPendingQuery(""));
  }, [pendingQuery, search, setPendingQuery]);

  const count = result?.recommendations.length ?? 0;

  return (
    <Screen>
      <LocationChip />
      {nextTable ? (
        <Pressable style={styles.card} onPress={() => nav.push({ name: "bookings" })}>
          <Text style={styles.eyebrow}>Next table</Text>
          <Text style={styles.cardTitle}>{nextTable.restaurantName}</Text>
          <Text style={styles.note}>
            {nextTable.date} · {nextTable.time} · {nextTable.referenceCode} · {Math.floor(nextTable.secondsLeft / 3600)}h left
          </Text>
        </Pressable>
      ) : null}
      {visitPrompt ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Remember {visitPrompt.restaurantName}?</Text>
          <Text style={styles.note}>You are near a place you already visited. This updates your taste profile.</Text>
          <View style={styles.row}>
            <Primary
              compact
              label="Yes"
              onPress={() => {
                void api<{ points: number }>("/api/visits/answer", { method: "POST", body: JSON.stringify({ bookingId: visitPrompt.bookingId, keep: true }) }).then((result) => {
                  setVisitNote(result.points ? `Saved to your taste. +${result.points} points.` : "Saved to your taste.");
                  setVisitPrompt(null);
                });
              }}
            />
            <Ghost
              label="Not for me"
              onPress={() => {
                void api("/api/visits/answer", { method: "POST", body: JSON.stringify({ bookingId: visitPrompt.bookingId, keep: false }) }).then(() => {
                  setVisitNote("Skipped. Your taste profile was updated.");
                  setVisitPrompt(null);
                });
              }}
            />
          </View>
        </View>
      ) : null}
      {visitNote ? <Text style={styles.note}>{visitNote}</Text> : null}
      <Text style={styles.eyebrow}>Concierge</Text>
      <Text style={styles.h1}>{t("home.where_eat")}</Text>
      <Text style={styles.note}>Tell me what kind of experience you&apos;re looking for.</Text>
      <View style={styles.composer}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          multiline
          placeholder='e.g. "Romantic Italian tonight..."'
          placeholderTextColor={activeColors.muted}
          style={styles.composerInput}
        />
        <View style={styles.divider} />
        <TextInput
          value={locationString}
          onChangeText={setLocationString}
          placeholder={t("home.location_placeholder")}
          placeholderTextColor={activeColors.muted}
          style={styles.locationInput}
        />
        <View style={styles.between}>
          {voice ? (
            <Ghost
              label="Speak"
              onPress={() =>
                captureSpeech(
                  (text) => {
                    setQuery(text);
                    setVoiceHint(null);
                    void search(text);
                  },
                  (message) => {
                    if (message === SPEECH_PAGE) {
                      setVoiceHint(null);
                      setListen(true);
                      return;
                    }
                    setVoiceHint(message);
                  },
                  speechLocale(i18n.language),
                )
              }
            />
          ) : (
            <Text style={[styles.note, { flex: 1 }]}>{t("home.dictate")}</Text>
          )}
          <Primary compact label={loading ? t("home.looking") : t("home.find_table")} onPress={() => void search(query)} disabled={loading} />
        </View>
      </View>
      <View style={styles.chips}>
        {QUICK_PROMPTS.map((prompt) => (
          <Pressable
            key={prompt.id}
            style={[styles.chip, styles.chipFill]}
            onPress={() => {
              setQuery(prompt.query);
              void search(prompt.query);
            }}
          >
            <Text style={styles.chipText}>
              {prompt.emoji} {prompt.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chips}>
        {REFINEMENT_CHIPS.map((chip) => (
          <Pressable
            key={chip.id}
            style={styles.chip}
            onPress={() => {
              if (!result) {
                const text = chip.id === "marienplatz" ? "dinner near Marienplatz" : chip.id === "outdoor" ? "outdoor seating tonight" : chip.id === "cheaper" ? "cheaper dinner tonight" : "walking distance dinner";
                setQuery(text);
                void search(text, undefined, chip.id === "marienplatz" ? MARIENPLATZ : undefined);
                return;
              }
              const next = applyRefinement(result.intent, chip.id);
              setQuery(next.rawQuery);
              void search(next.rawQuery, next, chip.id === "marienplatz" ? MARIENPLATZ : chip.id === "walking" ? null : undefined);
            }}
          >
            <Text style={styles.chipText}>{chip.label}</Text>
          </Pressable>
        ))}
      </View>
      {listen ? (
        <SpeechSheet
          lang={speechLocale(i18n.language)}
          onText={(text) => {
            setListen(false);
            setQuery(text);
            setVoiceHint(null);
            void search(text);
          }}
          onClose={(message) => {
            setListen(false);
            if (message) setVoiceHint(message);
          }}
        />
      ) : null}
      {voiceHint ? <Text style={styles.note}>{voiceHint}</Text> : null}
      {error ? (
        <View style={[styles.chip, styles.chipFill, { alignSelf: "stretch" }]}>
          <Text style={styles.small}>{error}</Text>
          {error.toLowerCase().includes("plus") ? (
            <Pressable onPress={() => nav.push({ name: "billing" })}>
              <Text style={styles.link}>See DineAI Plus</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {loading
        ? [0, 1, 2].map((item) => <View key={item} style={[styles.card, { height: 220 }]} />)
        : null}
      {result && !loading ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.h1}>
            {count ? `I found ${count} great ${count === 1 ? "match" : "matches"}.` : "Nothing open fits that request."}
          </Text>
          {result.relaxed ? <Text style={styles.note}>The exact minute was tight, so these are the closest tables.</Text> : null}
          {count === 0 ? <Text style={styles.note}>Try a wider budget, another neighbourhood, or a different night.</Text> : (
            <View style={{ gap: 8 }}>
              <CategoryTabs value={matches.category} onChange={matches.setCategory} counts={matches.counts} total={count} />
              <ListPager pager={matches.pager} />
            </View>
          )}
          {count > 0 && matches.filtered.length === 0 ? <Text style={styles.note}>No matches in this category.</Text> : null}
          {matches.pageItems.map((card) => {
            const photo = card.restaurant.photos[0];
            return (
              <View key={card.restaurant.id} style={[styles.card, styles.cardFlush]}>
                <View>
                  {photo?.url ? (
                    <Image source={{ uri: photo.url }} style={styles.photo} accessibilityLabel={photo.alt || card.restaurant.name} />
                  ) : (
                    <View style={styles.photo} />
                  )}
                  <Text style={styles.photoBadge}>{card.matchScore}% match</Text>
                </View>
                <View style={{ padding: 16, gap: 8 }}>
                  <View style={styles.between}>
                    <View style={{ flex: 1 }}>
                      <CategoryBadge category={placeKind(card.restaurant)} />
                      <Text style={styles.cardTitle}>{card.restaurant.name}</Text>
                      <Text style={styles.note}>
                        {card.restaurant.cuisines.join(" · ")} · {priceLabel(card.restaurant.priceLevel)} · {card.restaurant.neighborhood}
                        {card.restaurant.reviewCount > 0 ? ` · ${card.restaurant.rating} from guests` : " · New on DineAI"}
                      </Text>
                    </View>
                    <Text style={styles.note}>{card.distanceKm} km</Text>
                  </View>
                  <PlaceFacts place={card.restaurant} />
                  {card.restaurant.website ? (
                    <Text
                      style={styles.small}
                      onPress={() => void Linking.openURL(card.restaurant.website!)}
                    >
                      Website · {card.restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
                    </Text>
                  ) : null}
                  {card.tablePath ? <Text style={styles.small}>{card.tablePath.label}</Text> : null}
                  <Text style={styles.small}>{card.summary}</Text>
                  <Text style={styles.note}>Why this fits you</Text>
                  {card.reasons.map((reason) => (
                    <Text key={reason} style={styles.note}>
                      {reason}
                    </Text>
                  ))}
                  {card.tradeoffs.length ? <Text style={styles.small}>Honest trade-off: {card.tradeoffs.join(" ")}</Text> : null}
                  {card.offer ? (
                    <Text style={styles.small}>
                      Right now: {card.offer.title}. {card.offer.distanceKm} km away{card.offer.timeEnd ? ` until ${card.offer.timeEnd}` : ""}.
                    </Text>
                  ) : null}
                  <View style={styles.chips}>
                    {card.slots
                      .filter((slot) => slot.available)
                      .slice(0, 4)
                      .map((slot) => (
                        <Pressable key={slot.time} style={styles.chip} onPress={() => setReserve({ ...card, slots: [slot] })}>
                          <Text style={styles.chipText}>{slot.time}</Text>
                        </Pressable>
                      ))}
                  </View>
                  <View style={styles.row}>
                    <Ghost label="View" onPress={() => nav.push({ name: "restaurant", id: card.restaurant.id })} />
                    {card.tablePath?.path === "walk_in" ? (
                      <>
                        <Secondary label="Walk in" onPress={() => nav.push({ name: "restaurant", id: card.restaurant.id })} />
                        <Ghost label="Hold a table" onPress={() => setReserve(card)} />
                      </>
                    ) : card.tablePath && (card.tablePath.path === "whatsapp" || card.tablePath.path === "email" || card.tablePath.path === "phone") ? (
                      <Secondary
                        label={card.tablePath.label}
                        onPress={() => {
                          if (!card.tablePath || (card.tablePath.path !== "whatsapp" && card.tablePath.path !== "email" && card.tablePath.path !== "phone")) return;
                          nav.push({ name: "restaurant", id: card.restaurant.id, channel: card.tablePath.path });
                        }}
                      />
                    ) : (
                      <Secondary
                        label={reservationPolicyOf(card.restaurant) === "not_required" ? "Hold a table" : "Reserve"}
                        onPress={() => setReserve(card)}
                      />
                    )}
                    <Ghost
                      label={saved[card.restaurant.id] ? "Saved" : "Save"}
                      onPress={() => {
                        const next = !saved[card.restaurant.id];
                        void api("/api/events", {
                          method: "POST",
                          body: JSON.stringify({
                            restaurantId: card.restaurant.id,
                            eventType: next ? "saved" : "unsaved",
                            searchId: result.searchId,
                          }),
                        });
                        setSaved((current) => ({ ...current, [card.restaurant.id]: next }));
                      }}
                    />
                  </View>
                  <Feedback restaurantId={card.restaurant.id} searchId={result.searchId} />
                </View>
              </View>
            );
          })}
          {matches.pager.pages > 1 ? <ListPager pager={matches.pager} /> : null}
        </View>
      ) : null}
      {reserve && result ? (
        <ReserveSheet
          card={reserve}
          date={result.intent.date}
          partySize={result.intent.partySize ?? 2}
          requestedTime={result.intent.time}
          searchId={result.searchId}
          onClose={() => setReserve(null)}
        />
      ) : null}
    </Screen>
  );
}

function Feedback({ restaurantId, searchId }: { restaurantId: string; searchId: string }) {
  const { styles, activeColors } = useTheme();
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  if (done) return <Text style={styles.note}>{done}</Text>;
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.note}>
        Was this useful?{" "}
        <Text
          style={styles.link}
          onPress={() => {
            void api("/api/feedback", { method: "POST", body: JSON.stringify({ restaurantId, searchId, useful: true }) });
            setDone("Glad it helped. That teaches the next search.");
          }}
        >
          Yes
        </Text>
        {" · "}
        <Text style={styles.link} onPress={() => setAsking(true)}>
          No
        </Text>
      </Text>
      {asking ? (
        <View style={{ gap: 8 }}>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="What was off?"
            placeholderTextColor={activeColors.muted}
            style={styles.input}
          />
          <Ghost
            label="Send"
            onPress={() => {
              void api("/api/feedback", {
                method: "POST",
                body: JSON.stringify({ restaurantId, searchId, useful: false, reason }),
              });
              setDone("Noted. The next list will take that into account.");
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function ReserveSheet({
  card,
  date,
  partySize,
  requestedTime,
  searchId,
  onClose,
}: {
  card: Card;
  date: string | null;
  partySize: number;
  requestedTime: string | null;
  searchId: string;
  onClose: () => void;
}) {
  const { styles } = useTheme();
  const nav = useNav();
  const [time, setTime] = useState(card.slots.find((slot) => slot.available)?.time ?? "");
  const [when, setWhen] = useState(date ?? todayIso());
  const [party, setParty] = useState(String(partySize));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<TableFallback | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const missedTime = Boolean(requestedTime && !card.slots.some((slot) => slot.available && slot.time === requestedTime));

  useEffect(() => {
    if (!missedTime || !requestedTime) return;
    let active = true;
    api<{ fallback: TableFallback | null }>("/api/reservation-fallback", {
      method: "POST",
      body: JSON.stringify({
        restaurantId: card.restaurant.id,
        date: when,
        time: requestedTime,
        partySize: Number(party) || 2,
        occasion: notes,
        searchId,
      }),
    })
      .then((result) => {
        if (active) setFallback(result.fallback);
      })
      .catch(() => {
        if (active) setFallback(null);
      });
    return () => {
      active = false;
    };
  }, [missedTime, requestedTime, card.restaurant.id, when, party, notes, searchId]);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const result = await api<{ booking: { id: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId: card.restaurant.id,
          date: when,
          time,
          partySize: Number(party) || 2,
          searchId,
          notes,
        }),
      });
      setBookingId(result.booking.id);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not reserve.");
      if (reason instanceof ApiError && reason.fallback) setFallback(reason.fallback);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <ScrollView style={{ maxHeight: "92%" }} contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
          <Text style={styles.h2}>Reserve {card.restaurant.name}</Text>
          {reservationPolicyOf(card.restaurant) !== "required" ? (
            <Text style={styles.note}>{reservationNote(reservationPolicyOf(card.restaurant))}</Text>
          ) : null}
          {bookingId ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.body}>The table is held.</Text>
              <Primary
                label="View confirmation"
                onPress={() => {
                  onClose();
                  nav.push({ name: "booking", id: bookingId });
                }}
              />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Field label="Date" value={when} onChangeText={setWhen} placeholder="YYYY-MM-DD" />
              <Text style={styles.note}>Time</Text>
              <View style={styles.chips}>
                {card.slots
                  .filter((slot) => slot.available)
                  .map((slot) => (
                    <Pressable key={slot.time} onPress={() => setTime(slot.time)} style={[styles.chip, time === slot.time ? styles.chipActive : null]}>
                      <Text style={time === slot.time ? styles.chipTextActive : styles.chipText}>{slot.time}</Text>
                    </Pressable>
                  ))}
              </View>
              <Field label="Party" value={party} onChangeText={setParty} keyboard="numeric" />
              <Field label="Note for the house" value={notes} onChangeText={setNotes} placeholder="Window, if they have one" />
              <ReservationChannelPicker
                restaurantId={card.restaurant.id}
                restaurantName={card.restaurant.name}
                date={when}
                time={time}
                partySize={Number(party) || 2}
                occasion={notes}
                searchId={searchId}
                onBookOnline={() => void submit()}
              />
              {missedTime ? <Text style={styles.note}>{requestedTime} is not open here.</Text> : null}
              {fallback ? (
                <FallbackPanel
                  fallback={fallback}
                  origin={{
                    restaurantId: card.restaurant.id,
                    restaurantName: card.restaurant.name,
                    date: when,
                    time: requestedTime || time,
                    partySize: Number(party) || 2,
                    occasion: notes,
                    searchId,
                  }}
                />
              ) : null}
              {pending ? <Text style={styles.note}>Holding the table…</Text> : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </View>
          )}
          <Pressable onPress={onClose}>
            <Text style={[styles.note, { textAlign: "center", marginVertical: 12 }]}>Close</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const DiscoverRestaurantCard = React.memo(function DiscoverRestaurantCard({
  item,
  onPress,
  userPlace,
}: {
  item: Restaurant;
  onPress: (id: string) => void;
  userPlace: { latitude: number; longitude: number } | null;
}) {
  const { styles } = useTheme();
  return (
    <Pressable style={[styles.card, { marginBottom: 12 }]} onPress={() => onPress(item.id)}>
      {item.photos[0]?.url ? (
        <Image source={{ uri: item.photos[0].url }} style={{ width: 56, height: 56, borderRadius: 16 }} accessibilityLabel={item.photos[0].alt || item.name} />
      ) : null}
      <Text style={styles.menuText}>{item.name}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <CategoryBadge category={placeKind(item)} />
        {item.address ? <Text style={[styles.note, { flexShrink: 1 }]}>{item.address}</Text> : null}
      </View>
      {websiteLine(item.website) ? <Text style={styles.note}>{websiteLine(item.website)}</Text> : null}
      <Text style={styles.note}>
        {userPlace ? `${distanceKm(userPlace.latitude, userPlace.longitude, item.latitude, item.longitude).toFixed(1)} km · ` : ""}
        {item.neighborhood} · {priceLabel(item.priceLevel)} · {item.cuisines.join(", ")}
      </Text>
      <PlaceFacts place={item} />
      <Text style={styles.note}>{item.reviewCount ? item.rating : "New"}</Text>
    </Pressable>
  );
});

export function DiscoverScreen() {
  const { styles, activeColors, isDark } = useTheme();
  const nav = useNav();
  const { place } = usePlace();
  const MapboxGL = useMemo(() => loadMapbox(), []);
  const [rows, setRows] = useState<Restaurant[]>([]);
  const [cuisine, setCuisine] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const browse = useFoodBrowse(rows, placeKind, `${q}:${cuisine}`);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams({ city: LAUNCH_CITY });
    if (cuisine) params.set("cuisine", cuisine);
    if (q) params.set("q", q);
    setLoading(true);
    api<{ restaurants: Restaurant[] }>(`/api/restaurants?${params}`)
      .then((result) => {
        setRows(result.restaurants);
        setError(null);
      })
      .catch((reason: unknown) => {
        setRows([]);
        setError(reason instanceof Error ? reason.message : "Could not load restaurants");
      })
      .finally(() => setLoading(false));
  }, [cuisine, q]);

  const markers = useMemo(() => {
    return browse.filtered.slice(0, 100).map((r) => ({
      id: r.id,
      coordinate: [Number(r.longitude), Number(r.latitude)] as [number, number],
      title: r.name,
    }));
  }, [browse.filtered]);

  const handleSelectRestaurant = useCallback((id: string) => {
    nav.push({ name: "restaurant", id });
  }, [nav]);

  const renderItem = useCallback(
    ({ item }: { item: Restaurant }) => (
      <DiscoverRestaurantCard item={item} onPress={handleSelectRestaurant} userPlace={place} />
    ),
    [handleSelectRestaurant, place]
  );

  const keyExtractor = useCallback((item: Restaurant) => item.id, []);

  return (
    <FlatList
      contentContainerStyle={styles.pad}
      data={browse.pageItems}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews={true}
      ListFooterComponent={browse.pager.pages > 1 ? <ListPager pager={browse.pager} /> : undefined}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 12 }}>
          <LocationChip />
          <Text style={styles.h1}>Discover {LAUNCH_CITY}</Text>
          <Text style={styles.note}>Browse the launch catalog. The concierge is still the faster way in.</Text>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Name, neighbourhood, dish"
            placeholderTextColor={activeColors.muted}
            style={styles.input}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={[styles.row, { paddingRight: 12 }]}>
              <Pressable onPress={() => setCuisine("")} style={[styles.chip, !cuisine ? styles.chipActive : null]}>
                <Text style={!cuisine ? styles.chipTextActive : styles.chipText}>All cuisines</Text>
              </Pressable>
              {CUISINES.map((item) => (
                <Pressable key={item.id} onPress={() => setCuisine(item.id)} style={[styles.chip, cuisine === item.id ? styles.chipActive : null]}>
                  <Text style={cuisine === item.id ? styles.chipTextActive : styles.chipText}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <CategoryTabs value={browse.category} onChange={browse.setCategory} counts={browse.counts} total={rows.length} />
          <ListPager pager={browse.pager} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={{ height: 384, borderRadius: 28, overflow: "hidden", borderWidth: 1, borderColor: activeColors.line }}>
            {MapboxGL ? (
              <MapboxGL.MapView style={{ flex: 1 }} styleURL={isDark ? MapboxGL.StyleURL.Dark : MapboxGL.StyleURL.Light}>
                <MapboxGL.Camera zoomLevel={12} centerCoordinate={[11.582, 48.1351]} />
                {markers.map((item) => (
                  <MapboxGL.PointAnnotation
                    key={item.id}
                    id={item.id}
                    coordinate={item.coordinate}
                    onSelected={() => handleSelectRestaurant(item.id)}
                  >
                    <View style={{ height: 20, width: 20, borderRadius: 10, backgroundColor: activeColors.coral, borderWidth: 2, borderColor: "#fff" }} />
                  </MapboxGL.PointAnnotation>
                ))}
              </MapboxGL.MapView>
            ) : (
              <ExpoMapboxFallback
                style={{ flex: 1 }}
                center={[11.582, 48.1351]}
                zoom={12}
                isDark={isDark}
                markers={markers}
                onMarkerPress={handleSelectRestaurant}
              />
            )}
          </View>
          {loading && rows.length === 0 ? (
            <View style={{ gap: 12, paddingTop: 4 }}>
              <SkeletonCard height={384} />
              <SkeletonCard height={90} />
              <SkeletonCard height={90} />
              <SkeletonCard height={90} />
            </View>
          ) : null}
          {!loading && browse.filtered.length === 0 ? <Text style={styles.note}>No places match that filter.</Text> : null}
        </View>
      }
    />
  );
}

export function SavedScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [rows, setRows] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const browse = useFoodBrowse(rows, placeKind);
  useEffect(() => {
    api<{ restaurants: Restaurant[] }>("/api/saved")
      .then((result) => setRows(result.restaurants))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <ScreenLoader label="Loading saved..." />;
  return (
    <Screen>
      <Text style={styles.h1}>Saved</Text>
      <CategoryTabs value={browse.category} onChange={browse.setCategory} counts={browse.counts} total={rows.length} />
      <ListPager pager={browse.pager} />
      {rows.length === 0 ? <Text style={styles.note}>Nothing saved yet. When a room feels right, keep it from the concierge.</Text> : null}
      {rows.length > 0 && browse.filtered.length === 0 ? <Text style={styles.note}>Nothing saved in this category.</Text> : null}
      {browse.pageItems.map((item) => (
        <Pressable key={item.id} style={styles.card} onPress={() => nav.push({ name: "restaurant", id: item.id })}>
          <CategoryBadge category={placeKind(item)} />
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.note}>
            {item.neighborhood} · {priceLabel(item.priceLevel)}
          </Text>
          <PlaceFacts place={item} />
          {websiteLine(item.website) ? <Text style={styles.note}>{websiteLine(item.website)}</Text> : null}
        </Pressable>
      ))}
    </Screen>
  );
}

export function RestaurantScreen({
  id,
  channel,
  date,
  time,
  partySize,
  occasion,
  searchId,
}: {
  id: string;
  channel?: "whatsapp" | "email" | "phone";
  date?: string;
  time?: string;
  partySize?: number;
  occasion?: string;
  searchId?: string;
}) {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [when, setWhen] = useState(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayIso());
  const [party, setParty] = useState(String(partySize && partySize > 0 ? partySize : 2));
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [notes, setNotes] = useState(occasion ?? "");
  const [fallback, setFallback] = useState<TableFallback | null>(null);
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deals, setDeals] = useState<{ id: string; title: string; terms: string; memberRequired: boolean }[]>([]);
  const [dealId, setDealId] = useState("");
  const [holdTable, setHoldTable] = useState(false);
  const bookingKey = useRef<string | null>(null);
  const [rating, setRating] = useState("5");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  useEffect(() => {
    api<{ restaurant: Restaurant; reviews: Review[]; slots: Slot[]; date?: string }>(`/api/restaurants/${id}`)
      .then((result) => {
        setRestaurant(result.restaurant);
        setReviews(result.reviews ?? []);
        setSlots(result.slots ?? []);
        if (!date && result.date) setWhen(result.date);
        if (time && (result.slots ?? []).some((slot) => slot.available && slot.time === time)) setSelectedTime(time);
      })
      .catch(() => setMessage("Could not open this house."))
      .finally(() => setPageLoading(false));
    api<{ deals: { id: string; title: string; terms: string; memberRequired: boolean }[] }>(`/api/deals?restaurantId=${id}`)
      .then((result) => setDeals(result.deals))
      .catch(() => setDeals([]));
  }, [id]);

  async function load(nextDate: string, nextParty: string) {
    const payload = await api<{ results: { slots: Slot[] }[] }>("/api/availability", {
      method: "POST",
      body: JSON.stringify({ restaurantIds: [id], date: nextDate, partySize: Number(nextParty) || 2 }),
    });
    setSlots(payload.results[0]?.slots ?? []);
  }

  async function book() {
    if (!selectedTime) return;
    setPending(true);
    setMessage(null);
    bookingKey.current ??= globalThis.crypto?.randomUUID?.() ?? `book-${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
    try {
      const result = await api<{ booking: Booking }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId: id,
          date: when,
          time: selectedTime,
          partySize: Number(party) || 2,
          notes,
          dealId: dealId || undefined,
          searchId,
          idempotencyKey: bookingKey.current,
        }),
      });
      setBookingRef(result.booking.referenceCode);
      await load(when, party);
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Could not reserve.");
      setFallback(reason instanceof ApiError ? reason.fallback : null);
    } finally {
      setPending(false);
    }
  }

  const photo = restaurant?.photos[0];
  const maps = restaurant ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.latitude},${restaurant.longitude}` : "";
  const openSlots = slots.filter((slot) => slot.available);
  const policy = restaurant ? reservationPolicyOf(restaurant) : "required";

  useEffect(() => {
    if (openSlots.length > 0) return;
    let active = true;
    api<{ fallback: TableFallback | null }>("/api/reservation-fallback", {
      method: "POST",
      body: JSON.stringify({
        restaurantId: id,
        date: when,
        time: time || "20:00",
        partySize: Number(party) || 2,
        occasion: notes,
        searchId,
      }),
    })
      .then((result) => {
        if (active) setFallback(result.fallback);
      })
      .catch(() => {
        if (active) setFallback(null);
      });
    return () => {
      active = false;
    };
  }, [openSlots.length, id, when, party, time, notes, searchId]);

  if (pageLoading) return <ScreenLoader label="Loading restaurant..." />;

  return (
    <Screen>
      <Back label="Back" />
      {photo?.url ? <Image source={{ uri: photo.url }} style={[styles.photo, { borderRadius: 28 }]} accessibilityLabel={photo.alt || restaurant?.name} /> : null}
      <Text style={styles.h1}>{restaurant?.name ?? "Restaurant"}</Text>
      <Ghost label="What should I order?" onPress={() => nav.push({ name: "menu", id })} />
      <Text style={styles.note}>
        {restaurant ? restaurant.cuisines.map(cuisineLabel).join(" · ") : ""} · {restaurant ? priceLabel(restaurant.priceLevel) : ""} ·{" "}
        {restaurant?.reviewCount ? `${restaurant.rating} · ${restaurant.reviewCount} guest reviews` : "New on DineAI"}
      </Text>
      <Text style={styles.body}>{restaurant?.description}</Text>
      <Text style={styles.note}>
        {restaurant?.address}
        {restaurant?.neighborhood ? ` · ${restaurant.neighborhood}` : ""}
      </Text>
      {restaurant?.website ? (
        <Pressable onPress={() => void Linking.openURL(restaurant.website!)}>
          <Text style={styles.note}>{restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</Text>
        </Pressable>
      ) : null}
      {restaurant ? <PlaceFacts place={restaurant} /> : null}
      {deals.map((deal) => (
        <View key={deal.id} style={styles.card}>
          <Text style={styles.eyebrow}>{deal.memberRequired ? "Plus offer" : "Offer"}</Text>
          <Text style={styles.cardTitle}>{deal.title}</Text>
          <Text style={styles.note}>{deal.terms}</Text>
        </View>
      ))}
      {restaurant ? (
        <>
          <Text style={styles.h2}>Menu</Text>
          {restaurant.menuHighlights.length > 0 ? (
            <View style={styles.chips}>
              {restaurant.menuHighlights.map((item) => (
                <View key={item} style={[styles.chip, styles.chipFill]}>
                  <Text style={styles.chipText}>{item}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.note}>Menu details are currently unavailable.</Text>
          )}
        </>
      ) : null}
      {policy === "not_required" && !holdTable && !bookingRef && !selectedTime ? (
        <View style={styles.card}>
          <Text style={styles.h2}>Walk in</Text>
          <Text style={styles.note}>{reservationNote("not_required")}</Text>
          <Secondary label="Hold a table anyway" onPress={() => setHoldTable(true)} />
        </View>
      ) : bookingRef ? (
        <View style={[styles.card, { alignItems: "center" }]}>
          <View style={{ backgroundColor: activeColors.plum, width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: "#fff", fontSize: 28 }}>✓</Text>
          </View>
          <Text style={styles.h2}>Reservation Confirmed</Text>
          <Text style={[styles.note, { textAlign: "center" }]}>
            Your table is ready for {when} at {selectedTime} for {party} guests.
          </Text>
          <Text style={styles.eyebrow}>Booking Reference</Text>
          <Text style={styles.h2}>{bookingRef}</Text>
          <Ghost
            label="Make another booking"
            onPress={() => {
              bookingKey.current = null;
              setBookingRef(null);
              setSelectedTime(null);
              setNotes("");
            }}
          />
        </View>
      ) : selectedTime ? (
        <View style={styles.card}>
          <Text style={styles.h2}>Complete your booking</Text>
          <Text style={styles.small}>Date · {when}</Text>
          <Text style={styles.small}>Time · {selectedTime}</Text>
          <Text style={styles.small}>Party size · {party} guests</Text>
          {deals.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.note}>Booking type</Text>
              <Pressable onPress={() => setDealId("")}>
                <Text style={styles.small}>{dealId === "" ? "● " : "○ "}Table booking</Text>
              </Pressable>
              {deals.map((deal) => (
                <Pressable key={deal.id} onPress={() => setDealId(deal.id)}>
                  <Text style={styles.small}>{dealId === deal.id ? "● " : "○ "}{deal.title}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Field label="Special requests or notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Anniversary, dietary restrictions..." />
          {message ? <Text style={styles.error}>{message}</Text> : null}
          {fallback ? (
            <FallbackPanel
              fallback={fallback}
              origin={{
                restaurantId: id,
                restaurantName: restaurant?.name ?? "this house",
                date: when,
                time: selectedTime,
                partySize: Number(party) || 2,
                occasion: notes,
                searchId,
              }}
            />
          ) : null}
          <Primary label={pending ? "Confirming..." : "Confirm Reservation"} onPress={() => void book()} disabled={pending} />
          <Ghost label="Back" onPress={() => { setSelectedTime(null); setMessage(null); }} />
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.h2}>Availability</Text>
          {policy === "optional" ? <Text style={styles.note}>{reservationNote("optional")}</Text> : null}
          <Field
            label="Date"
            value={when}
            onChangeText={(value) => {
              setWhen(value);
              if (/^\d{4}-\d{2}-\d{2}$/.test(value)) void load(value, party);
            }}
            placeholder="YYYY-MM-DD"
          />
          <Field
            label="Party size"
            value={party}
            onChangeText={(value) => {
              setParty(value);
              void load(when, value);
            }}
            keyboard="numeric"
          />
          <View style={styles.chips}>
            {openSlots.length === 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.note}>No open tables that day.</Text>
                <SlotWatchButton restaurantId={id} date={when} time={time || "20:00"} partySize={Number(party) || 2} occasion={notes} searchId={searchId} label={`Tell me if ${time || "20:00"} opens`} />
                {fallback ? <FallbackPanel fallback={fallback} /> : null}
              </View>
            ) : (
              openSlots.map((slot) => (
                <Pressable key={slot.time} style={[styles.chip, styles.chipFill]} onPress={() => setSelectedTime(slot.time)}>
                  <Text style={styles.chipText}>{slot.time}</Text>
                </Pressable>
              ))
            )}
          </View>
          <View style={styles.row}>
            <Secondary
              label={saved ? "Saved" : "Save"}
              onPress={() => {
                void api("/api/events", {
                  method: "POST",
                  body: JSON.stringify({ restaurantId: id, eventType: saved ? "unsaved" : "saved" }),
                });
                setSaved((value) => !value);
              }}
            />
            <Ghost
              label="Not for me"
              onPress={() => {
                void api("/api/events", { method: "POST", body: JSON.stringify({ restaurantId: id, eventType: "disliked" }) });
                setMessage("We'll lean away from this next time.");
              }}
            />
            <Ghost label="Directions" onPress={() => void Linking.openURL(maps)} />
          </View>
          {message ? <Text style={styles.note}>{message}</Text> : null}
        </View>
      )}
      {restaurant ? (
        <ReservationChannelPicker
          restaurantId={id}
          restaurantName={restaurant.name}
          date={when}
          time={selectedTime}
          partySize={Number(party) || 2}
          occasion={notes || null}
          reservationPolicy={policy}
          initialChannel={channel}
          searchId={searchId}
          onBookOnline={() => {
            setHoldTable(true);
            setMessage(selectedTime ? "Confirm the reservation above." : "Pick an open time above to book online.");
          }}
        />
      ) : null}
      <Text style={styles.h2}>Guest notes</Text>
      {reviews.length === 0 ? <Text style={styles.note}>No guest reviews yet.</Text> : (
        <View style={{ gap: 16 }}>
          {(
            [
              ["Top Reviews", [...reviews].sort((a, b) => b.rating - a.rating).slice(0, 3)],
              ["Recent", [...reviews].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).slice(0, 3)],
              ["Lowest Reviews", [...reviews].sort((a, b) => a.rating - b.rating).slice(0, 3)],
            ] as const
          ).map(([title, rows]) => (
            <View key={title} style={{ gap: 8 }}>
              <Text style={styles.menuText}>{title}</Text>
              {rows.map((review) => (
                <View key={`${title}-${review.id}`} style={styles.card}>
                  <Text style={styles.menuText}>{review.rating} / 5</Text>
                  <Text style={styles.small}>{review.body}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
      {reviewed ? (
        <Text style={styles.small}>Review saved. It now feeds your taste profile.</Text>
      ) : (
        <View style={styles.card}>
          <Text style={styles.note}>Your rating</Text>
          <View style={styles.chips}>
            {["5", "4", "3", "2", "1"].map((value) => (
              <Pressable key={value} onPress={() => setRating(value)} style={[styles.chip, rating === value ? styles.chipActive : null]}>
                <Text style={rating === value ? styles.chipTextActive : styles.chipText}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="What should the next guest know?" value={reviewBody} onChangeText={setReviewBody} multiline />
          <Primary
            label="Save review"
            onPress={() => {
              api("/api/reviews", { method: "POST", body: JSON.stringify({ restaurantId: id, rating: Number(rating), body: reviewBody }) })
                .then(() => setReviewed(true))
                .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Could not save the review."));
            }}
          />
        </View>
      )}
    </Screen>
  );
}

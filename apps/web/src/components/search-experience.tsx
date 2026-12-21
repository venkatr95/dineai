"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { QUICK_PROMPTS, placeCategory, priceLabel } from "@dineai/config";
import { MARIENPLATZ, REFINEMENT_CHIPS, applyRefinement, speechLocale } from "@dineai/utils";
import { CategoryBadge } from "@/components/category-badge";
import { reservationPolicyOf } from "@dineai/utils";
import { PlaceFacts } from "@/components/place-facts";
import { CategoryTabs, PageControls, useFoodBrowse } from "@/components/list-pager";
import { WebsiteLine } from "@/components/website-line";
import type { Intent, Restaurant, ScoreBreakdown, Slot } from "@dineai/types";
import { FallbackPanel, ReservationChannelPicker } from "@/components/reservation-assistant";
import { ApiError, api, type TableFallback } from "@/lib/api";
import { Spinner } from "@/components/spinner";

interface Card {
  restaurant: Restaurant;
  matchScore: number;
  reasons: string[];
  tradeoffs: string[];
  summary: string;
  scoreBreakdown: ScoreBreakdown;
  slots: Slot[];
  distanceKm: number;
  position: number;
  tablePath?: { path: "walk_in" | "direct" | "whatsapp" | "email" | "phone" | "ask"; label: string };
  offer?: { id: string; title: string; summary: string; timeEnd: string | null; distanceKm: number } | null;
}

interface Result {
  searchId: string;
  intent: Intent;
  relaxed: boolean;
  recommendations: Card[];
}

function recommendationCategory(card: Card): string {
  return placeCategory(card.restaurant);
}

export function SearchExperience({ initialQuery = "" }: { initialQuery?: string }) {
  const { i18n } = useTranslation();
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reserve, setReserve] = useState<Card | null>(null);
  const browse = useFoodBrowse(result?.recommendations ?? [], recommendationCategory);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [voice, setVoice] = useState(false);
  const [locationString, setLocationString] = useState("");

  useEffect(() => {
    api<{ flags: { key: string; enabled: boolean }[] }>("/api/flags")
      .then((payload) => setVoice(payload.flags.some((flag) => flag.key === "voice_search" && flag.enabled)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (initialQuery) void run(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  async function run(text: string, intent?: Intent, pinned?: { latitude: number; longitude: number } | null) {
    const trimmed = text.trim();
    if (trimmed.length < 2 && !intent) return;
    setLoading(true);
    setError(null);
    let location: { latitude: number; longitude: number } | null = pinned === undefined ? null : pinned;
    
    if (location == null && locationString.trim()) {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(locationString.trim())}`);
        const data = await res.json();
        if (data && data.length > 0) {
          location = { latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) };
        }
      } catch (err) {
        // Fallback to geolocation if geocoding fails
      }
    }

    if (location == null && !pinned && navigator.geolocation) {
      location = await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
          () => resolve(null),
          { timeout: 2500 },
        );
      });
    }

    try {
      const payload = await api<Result>("/api/recommendations", {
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
  }

  function dictate() {
    const Speech = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!Speech) {
      setError("This browser has no speech recognition. You can still type the night you want.");
      return;
    }
    const rec = new Speech();
    rec.lang = speechLocale(i18n.language);
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? "";
      if (!text.trim()) {
        setError("No words came through. You can still type the night you want.");
        return;
      }
      setQuery(text);
      void run(text);
    };
    rec.onerror = () => setError("Could not hear that. You can still type the night you want.");
    try {
      rec.start();
    } catch {
      setError("Speech capture did not start. You can still type the night you want.");
    }
  }

  return (
    <div>
      <form
        className="composer p-3 sm:p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query);
        }}
      >
        <label className="sr-only" htmlFor="mood">
          What are you in the mood for?
        </label>
        <textarea
          id="mood"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          rows={3}
          placeholder='e.g. "Romantic Italian tonight..."'
          className="w-full resize-none bg-transparent px-3 py-2 text-lg outline-none"
        />
        <div className="border-t border-line/40 px-3 py-2">
          <input
            type="text"
            value={locationString}
            onChange={(e) => setLocationString(e.target.value)}
            placeholder="Current location, or type city/pincode/address"
            className="w-full bg-transparent text-sm outline-none text-plum placeholder-muted"
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-2">
          {voice ? (
            <button className="rounded-full border border-line px-3 py-2 text-sm" onClick={dictate} type="button">
              Speak
            </button>
          ) : (
            <span />
          )}
          <button className="rounded-full bg-coral px-5 py-3 text-sm font-medium text-white disabled:opacity-60" disabled={loading} type="submit">
            {loading ? "Finding your table…" : "Find my table"}
          </button>
        </div>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt.id}
            className="rounded-full bg-peach px-3 py-2 text-sm text-plum"
            type="button"
            onClick={() => {
              setQuery(prompt.query);
              void run(prompt.query);
            }}
          >
            {prompt.emoji} {prompt.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {REFINEMENT_CHIPS.map((chip) => (
          <button
            key={chip.id}
            className="rounded-full border border-line px-3 py-2 text-sm"
            type="button"
            onClick={() => {
              if (!result) {
                const text =
                  chip.id === "cheaper"
                    ? "cheaper dinner tonight"
                    : chip.id === "outdoor"
                      ? "outdoor seating tonight"
                      : chip.id === "marienplatz"
                        ? "dinner near Marienplatz"
                        : "walking distance dinner";
                setQuery(text);
                void run(text, undefined, chip.id === "marienplatz" ? MARIENPLATZ : undefined);
                return;
              }
              const next = applyRefinement(result.intent, chip.id);
              setQuery(next.rawQuery);
              void run(next.rawQuery, next, chip.id === "marienplatz" ? MARIENPLATZ : chip.id === "walking" ? null : undefined);
            }}
          >
            {chip.label}
          </button>
        ))}
      </div>
      {error ? (
        <p className="mt-6 rounded-2xl bg-peach px-4 py-3 text-sm text-plum" role="alert">
          {error}
          {error.toLowerCase().includes("plus") ? (
            <>
              {" "}
              <Link className="underline" href="/app/settings/billing">
                See DineAI Plus
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {loading ? (
        <div className="mt-8 flex flex-col items-center justify-center gap-6 py-6" aria-live="polite">
          <div className="flex items-center gap-3 rounded-full bg-peach/60 px-5 py-2.5 shadow-sm">
            <Spinner size="md" color="coral" label="Consulting concierge..." />
            <span className="text-sm font-medium text-plum">Finding the best matches...</span>
          </div>
          <div className="grid w-full gap-4">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-64 animate-pulse rounded-[28px] bg-white shadow-card" />
            ))}
          </div>
        </div>
      ) : null}
      {result && !loading ? (
        <section className="mt-8" aria-live="polite">
          <h2 className="serif text-4xl text-plum">
            {result.recommendations.length
              ? `I found ${result.recommendations.length} great ${result.recommendations.length === 1 ? "match" : "matches"}.`
              : "Nothing open fits that request."}
          </h2>
          {result.relaxed ? (
            <p className="mt-2 text-sm text-muted">The exact minute was tight, so these are the closest tables.</p>
          ) : null}
          {result.recommendations.length === 0 ? (
            <p className="mt-4 text-muted">Try a wider budget, another neighbourhood, or a different night.</p>
          ) : (
            <div className="mt-4">
              <CategoryTabs
                value={browse.category}
                onChange={browse.setCategory}
                counts={browse.counts}
                total={result.recommendations.length}
              />
              <PageControls pager={browse.pager} />
            </div>
          )}
          {result.recommendations.length > 0 && browse.filtered.length === 0 ? (
            <p className="mt-4 text-muted">No matches in this category.</p>
          ) : null}
          <div className="mt-6 grid gap-5">
            {browse.pageItems.map((card) => (
              <article key={card.restaurant.id} className="card-rise overflow-hidden rounded-[28px] bg-white shadow-card">
                <div className="relative h-56">
                  <img
                    src={card.restaurant.photos[0]?.url}
                    alt={card.restaurant.photos[0]?.alt || card.restaurant.name}
                    className="h-full w-full object-cover"
                  />
                  <p className="absolute left-4 top-4 rounded-full bg-plum px-3 py-1 text-sm text-white">
                    {card.matchScore}% match
                  </p>
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CategoryBadge category={placeCategory(card.restaurant)} />
                      <h3 className="serif text-3xl text-plum">{card.restaurant.name}</h3>
                      <p className="text-sm text-muted">
                        {card.restaurant.cuisines.join(" · ")} · {priceLabel(card.restaurant.priceLevel)} ·{" "}
                        {card.restaurant.neighborhood}
                        {card.restaurant.reviewCount > 0 ? ` · ${card.restaurant.rating} from guests` : " · New on DineAI"}
                      </p>
                    </div>
                    <p className="text-sm text-muted">{card.distanceKm} km</p>
                  </div>
                  <PlaceFacts place={card.restaurant} compact />
                  <WebsiteLine href={card.restaurant.website} linked />
                  {card.tablePath ? <p className="mt-3 text-sm font-medium text-plum">{card.tablePath.label}</p> : null}
                  <p className="mt-3 text-sm leading-relaxed">{card.summary}</p>
                  <p className="mt-3 text-sm font-medium text-plum">Why this fits you</p>
                  <ul className="mt-1 space-y-1 text-sm text-muted">
                    {card.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  {card.tradeoffs.length ? (
                    <>
                      <p className="mt-2 text-sm font-medium text-plum">Honest trade-off</p>
                      <p className="text-sm text-plum/80">{card.tradeoffs.join(" ")}</p>
                    </>
                  ) : null}
                  {card.offer ? (
                    <p className="mt-2 text-sm text-plum">
                      Right now: {card.offer.title}. {card.offer.distanceKm} km away{card.offer.timeEnd ? ` until ${card.offer.timeEnd}` : ""}.
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {card.slots.filter((slot) => slot.available).slice(0, 4).map((slot) => (
                      <button
                        key={slot.time}
                        className="rounded-full border border-line px-3 py-2 text-sm"
                        type="button"
                        onClick={() => setReserve({ ...card, slots: [slot] })}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link className="rounded-full border border-line px-4 py-2 text-sm" href={`/app/restaurants/${card.restaurant.id}?search=${result.searchId}`}>
                      View
                    </Link>
                    {card.tablePath?.path === "walk_in" ? (
                      <>
                        <Link className="rounded-full bg-plum px-4 py-2 text-sm text-white" href={`/app/restaurants/${card.restaurant.id}?search=${result.searchId}`}>
                          Walk in
                        </Link>
                        <button className="rounded-full border border-line px-4 py-2 text-sm" type="button" onClick={() => setReserve(card)}>
                          Hold a table
                        </button>
                      </>
                    ) : card.tablePath && (card.tablePath.path === "whatsapp" || card.tablePath.path === "email" || card.tablePath.path === "phone") ? (
                      <Link
                        className="rounded-full bg-plum px-4 py-2 text-sm text-white"
                        href={`/app/restaurants/${card.restaurant.id}?channel=${card.tablePath.path}&search=${result.searchId}`}
                      >
                        {card.tablePath.label}
                      </Link>
                    ) : (
                      <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="button" onClick={() => setReserve(card)}>
                        {reservationPolicyOf(card.restaurant) === "not_required" ? "Hold a table" : "Reserve"}
                      </button>
                    )}
                    <button
                      className="rounded-full border border-line px-4 py-2 text-sm"
                      type="button"
                      onClick={async () => {
                        await api("/api/events", {
                          method: "POST",
                          body: JSON.stringify({
                            restaurantId: card.restaurant.id,
                            eventType: saved[card.restaurant.id] ? "unsaved" : "saved",
                            searchId: result.searchId,
                          }),
                        });
                        setSaved((current) => ({ ...current, [card.restaurant.id]: !current[card.restaurant.id] }));
                      }}
                    >
                      {saved[card.restaurant.id] ? "Saved" : "Save"}
                    </button>
                  </div>
                  <Feedback searchId={result.searchId} restaurantId={card.restaurant.id} />
                </div>
              </article>
            ))}
          </div>
          {browse.pager.pages > 1 ? <PageControls pager={browse.pager} /> : null}
        </section>
      ) : null}
      {reserve && result ? (
        <ReserveDialog
          card={reserve}
          date={result.intent.date}
          partySize={result.intent.partySize ?? 2}
          requestedTime={result.intent.time}
          searchId={result.searchId}
          onClose={() => setReserve(null)}
        />
      ) : null}
    </div>
  );
}

function Feedback({ restaurantId, searchId }: { restaurantId: string; searchId: string }) {
  const [done, setDone] = useState<string | null>(null);
  if (done) return <p className="mt-4 text-xs text-muted">{done}</p>;
  return (
    <div className="mt-4 text-xs text-muted">
      Was this useful?{" "}
      <button
        className="underline"
        type="button"
        onClick={async () => {
          await api("/api/feedback", { method: "POST", body: JSON.stringify({ restaurantId, searchId, useful: true }) });
          setDone("Glad it helped. That teaches the next search.");
        }}
      >
        Yes
      </button>
      {" · "}
      <button
        className="underline"
        type="button"
        onClick={async () => {
          const reason = window.prompt("What was off?") ?? "";
          await api("/api/feedback", {
            method: "POST",
            body: JSON.stringify({ restaurantId, searchId, useful: false, reason }),
          });
          setDone("Noted. The next list will take that into account.");
        }}
      >
        No
      </button>
    </div>
  );
}

function ReserveDialog({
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
  const [time, setTime] = useState(card.slots.find((slot) => slot.available)?.time ?? "");
  const [when, setWhen] = useState(date ?? new Date().toISOString().slice(0, 10));
  const [party, setParty] = useState(partySize);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<TableFallback | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const missedTime = requestedTime && !card.slots.some((slot) => slot.available && slot.time === requestedTime);

  useEffect(() => {
    if (!missedTime || !date) return;
    let active = true;
    api<{ fallback: TableFallback | null }>("/api/reservation-fallback", {
      method: "POST",
      body: JSON.stringify({
        restaurantId: card.restaurant.id,
        date: when,
        time: requestedTime,
        partySize: party,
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
  }, [missedTime, date, card.restaurant.id, when, requestedTime, party, notes, searchId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await api<{ booking: { id: string; referenceCode: string; status: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ restaurantId: card.restaurant.id, date: when, time, partySize: party, searchId, notes }),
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
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-plum/40 p-4 sm:items-center" role="dialog" aria-modal="true">
      <form className="w-full max-w-md rounded-[28px] bg-ivory p-6" onSubmit={submit}>
        <h3 className="serif text-3xl text-plum">Reserve {card.restaurant.name}</h3>
        {reservationPolicyOf(card.restaurant) !== "required" ? (
          <p className="mt-2 text-sm text-muted">Reservation is optional here. You can walk in while they are open.</p>
        ) : null}
        {bookingId ? (
          <div className="mt-4">
            <p>The table is held.</p>
            <Link className="mt-4 inline-block rounded-full bg-plum px-4 py-2 text-sm text-white" href={`/app/bookings/${bookingId}`}>
              View confirmation
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-sm">
              Date
              <input className="mt-1 w-full rounded-2xl border border-line px-3 py-2" type="date" value={when} onChange={(event) => setWhen(event.target.value)} required />
            </label>
            <label className="block text-sm">
              Time
              <select className="mt-1 w-full rounded-2xl border border-line px-3 py-2" value={time} onChange={(event) => setTime(event.target.value)} required>
                {card.slots.filter((slot) => slot.available).map((slot) => (
                  <option key={slot.time}>{slot.time}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Party
              <input className="mt-1 w-full rounded-2xl border border-line px-3 py-2" type="number" min={1} max={12} value={party} onChange={(event) => setParty(Number(event.target.value))} />
            </label>
            <label className="block text-sm">
              Note for the house
              <input className="mt-1 w-full rounded-2xl border border-line px-3 py-2" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Window, if they have one" />
            </label>
            <div className="mt-4">
              <ReservationChannelPicker
                restaurantId={card.restaurant.id}
                restaurantName={card.restaurant.name}
                date={when}
                time={time}
                partySize={party}
                occasion={notes}
                searchId={searchId}
                onBookOnline={() => submit(new Event("submit") as unknown as React.FormEvent)}
              />
            </div>
            {missedTime ? <p className="text-sm text-muted">{requestedTime} is not open here.</p> : null}
            {fallback ? (
              <FallbackPanel
                fallback={fallback}
                origin={{
                  restaurantId: card.restaurant.id,
                  restaurantName: card.restaurant.name,
                  date: when,
                  time: requestedTime || time,
                  partySize: party,
                  occasion: notes,
                  searchId,
                }}
              />
            ) : null}
            {pending ? <p className="mt-2 text-sm text-muted">Holding the table…</p> : null}
          </div>
        )}
        <button className="mt-3 w-full text-sm text-muted" type="button" onClick={onClose}>
          Close
        </button>
      </form>
    </div>
  );
}

interface SpeechRec {
  lang: string;
  start: () => void;
  onresult: (event: { results: { 0?: { 0?: { transcript: string } } } }) => void;
  onerror: () => void;
}

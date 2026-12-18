"use client";

import { useEffect, useRef, useState } from "react";
import type { Slot } from "@dineai/types";
import { reservationNote, type ReservationPolicy } from "@dineai/utils";
import { FallbackPanel, ReservationChannelPicker, SlotWatchButton } from "@/components/reservation-assistant";
import { ApiError, api, type TableFallback } from "@/lib/api";

export function DetailActions({
  restaurantId,
  restaurantName,
  initialSlots,
  date,
  mapsUrl,
  deals = [],
  reservationPolicy = "required",
  initialChannel,
  initialParty = 2,
  initialTime = null,
  initialOccasion = "",
  searchId = null,
}: {
  restaurantId: string;
  restaurantName?: string;
  initialSlots: Slot[];
  date: string;
  mapsUrl: string;
  deals?: { id: string; title: string; terms: string; memberRequired: boolean }[];
  reservationPolicy?: ReservationPolicy;
  initialChannel?: "whatsapp" | "email" | "phone";
  initialParty?: number;
  initialTime?: string | null;
  initialOccasion?: string;
  searchId?: string | null;
}) {
  const [slots, setSlots] = useState(initialSlots);
  const [when, setWhen] = useState(date);
  const [party, setParty] = useState(initialParty);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [notes, setNotes] = useState(initialOccasion);
  const [dealId, setDealId] = useState<string>("");
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [wantsTable, setWantsTable] = useState(reservationPolicy !== "not_required");
  const [fallback, setFallback] = useState<TableFallback | null>(null);
  const bookingKey = useRef<string | null>(null);
  const pendingScroll = useRef(false);
  const appliedTime = useRef(false);

  useEffect(() => {
    if (appliedTime.current || !initialTime) return;
    if (slots.some((slot) => slot.available && slot.time === initialTime)) {
      appliedTime.current = true;
      setSelectedTime(initialTime);
    }
  }, [initialTime, slots]);

  useEffect(() => {
    if (slots.some((slot) => slot.available)) {
      setFallback(null);
      return;
    }
    let active = true;
    api<{ fallback: TableFallback | null }>("/api/reservation-fallback", {
      method: "POST",
      body: JSON.stringify({
        restaurantId,
        date: when,
        time: initialTime || "20:00",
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
  }, [restaurantId, when, party, notes, searchId, initialTime, slots]);

  function bookOnline() {
    setWantsTable(true);
    const target = selectedTime ? "reserve" : "availability";
    const node = document.getElementById(target);
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    pendingScroll.current = true;
  }

  useEffect(() => {
    if (!pendingScroll.current) return;
    pendingScroll.current = false;
    document.getElementById(selectedTime ? "reserve" : "availability")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [wantsTable, selectedTime]);

  const channels = restaurantName ? (
    <div className="mt-6">
      <ReservationChannelPicker
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        date={when}
        time={selectedTime}
        partySize={party}
        occasion={notes || null}
        reservationPolicy={reservationPolicy}
        initialChannel={initialChannel}
        searchId={searchId}
        onBookOnline={bookOnline}
      />
    </div>
  ) : null;

  async function load(nextDate: string, nextParty: number) {
    const payload = await api<{ results: { slots: Slot[] }[] }>("/api/availability", {
      method: "POST",
      body: JSON.stringify({ restaurantIds: [restaurantId], date: nextDate, partySize: nextParty }),
    });
    setSlots(payload.results[0]?.slots ?? []);
  }

  async function book() {
    if (!selectedTime) return;
    setPending(true);
    setMessage(null);
    bookingKey.current ??= crypto.randomUUID();
    try {
      const result = await api<{ booking: { referenceCode: string; id: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId,
          date: when,
          time: selectedTime,
          partySize: party,
          notes,
          dealId: dealId || undefined,
          searchId: searchId ?? undefined,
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

  if (bookingRef) {
    return (
      <div className="rounded-[28px] bg-peach/20 p-8 text-center border border-peach/50">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-plum text-white text-2xl">✓</div>
        <h2 className="serif text-3xl text-plum mb-2">Reservation Confirmed</h2>
        <p className="text-muted text-lg">Your table is ready for {when} at {selectedTime} for {party} guests.</p>
        <div className="mt-6 mb-6 inline-block bg-white px-6 py-3 rounded-2xl border border-line">
          <p className="text-sm text-muted uppercase tracking-wider mb-1">Booking Reference</p>
          <p className="text-2xl font-bold text-plum">{bookingRef}</p>
        </div>
        <div>
          <button className="rounded-full border border-line px-6 py-2 text-sm transition-colors hover:bg-gray-50" onClick={() => { bookingKey.current = null; setBookingRef(null); setSelectedTime(null); setNotes(""); }}>Make another booking</button>
        </div>
      </div>
    );
  }

  if (selectedTime) {
    return (
      <>
      <div id="reserve" className="rounded-[28px] bg-white p-6 border border-line">
        <h2 className="serif text-3xl text-plum mb-4">Complete your booking</h2>
        <div className="rounded-2xl bg-peach/20 p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-muted">Date</span>
            <span className="font-medium text-plum">{when}</span>
          </div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-muted">Time</span>
            <span className="font-medium text-plum">{selectedTime}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted">Party Size</span>
            <span className="font-medium text-plum">{party} guests</span>
          </div>
        </div>
        {deals.length > 0 ? (
          <label className="mb-4 block text-sm text-plum">
            Booking type
            <select value={dealId} onChange={(event) => setDealId(event.target.value)} className="mt-2 w-full rounded-2xl border border-line px-4 py-3">
              <option value="">Table booking — no offer</option>
              {deals.map((deal) => (
                <option key={deal.id} value={deal.id}>
                  Dining deal — {deal.title}{deal.memberRequired ? " (Plus)" : ""}
                </option>
              ))}
            </select>
            {dealId ? <span className="mt-2 block text-muted">{deals.find((deal) => deal.id === dealId)?.terms}</span> : null}
          </label>
        ) : null}
        <label className="block text-sm mb-6 text-plum">
          Special requests or notes (optional)
          <textarea 
            className="mt-2 w-full rounded-2xl border border-line px-4 py-3 outline-none focus:border-plum transition-colors" 
            rows={3} 
            value={notes} 
            onChange={e => setNotes(e.target.value)} 
            placeholder="Anniversary, dietary restrictions..."
          />
        </label>
        {message ? <p className="text-coral text-sm mb-4">{message}</p> : null}
        {fallback ? (
          <FallbackPanel
            fallback={fallback}
            origin={{ restaurantId, restaurantName: restaurantName ?? "this house", date: when, time: selectedTime, partySize: party, occasion: notes, searchId }}
          />
        ) : null}
        <div className="flex gap-3">
          <button disabled={pending} className="flex-1 rounded-full bg-coral px-6 py-3 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50" onClick={() => void book()}>
            {pending ? "Confirming..." : "Confirm Reservation"}
          </button>
          <button disabled={pending} className="rounded-full border border-line px-6 py-3 text-sm transition-colors hover:bg-gray-50 disabled:opacity-50" onClick={() => { setSelectedTime(null); setMessage(null); }}>
            Back
          </button>
        </div>
      </div>
      {channels}
      </>
    );
  }

  if (reservationPolicy === "not_required" && !wantsTable) {
    return (
      <>
      <div className="rounded-[28px] bg-white p-5">
        <h2 className="serif text-3xl text-plum">Walk in</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{reservationNote("not_required")}</p>
        <button type="button" className="mt-4 rounded-full border border-line px-4 py-2 text-sm" onClick={() => setWantsTable(true)}>
          Hold a table anyway
        </button>
      </div>
      {channels}
      </>
    );
  }

  return (
    <>
    <div id="availability" className="rounded-[28px] bg-white p-5">
      <h2 className="serif text-3xl text-plum">Availability</h2>
      {reservationPolicy === "optional" ? <p className="mt-2 text-sm text-muted">{reservationNote("optional")}</p> : null}
      <div className="mt-3 flex gap-2">
        <input
          type="date"
          value={when}
          aria-label="Date"
          className="rounded-full border border-line px-3 py-2"
          onChange={(event) => {
            setWhen(event.target.value);
            void load(event.target.value, party);
          }}
        />
        <input
          type="number"
          min={1}
          max={12}
          value={party}
          aria-label="Party size"
          className="w-20 rounded-full border border-line px-3 py-2"
          onChange={(event) => {
            const next = Number(event.target.value);
            setParty(next);
            void load(when, next);
          }}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {slots.filter((slot) => slot.available).length === 0 ? (
          <div>
            <p className="text-sm text-muted">No open tables that day.</p>
            <SlotWatchButton restaurantId={restaurantId} date={when} time={initialTime || "20:00"} partySize={party} occasion={notes} searchId={searchId} label={`Tell me if ${initialTime || "20:00"} opens`} />
            {fallback ? <FallbackPanel fallback={fallback} /> : null}
          </div>
        ) : (
          slots
            .filter((slot) => slot.available)
            .map((slot) => (
              <button key={slot.time} className="rounded-full bg-peach px-3 py-2 text-sm transition-colors hover:bg-peach/80" type="button" onClick={() => setSelectedTime(slot.time)}>
                {slot.time}
              </button>
            ))
        )}
      </div>
      <div className="mt-6 flex flex-wrap gap-2 pt-4 border-t border-line/50">
        <button
          className="rounded-full bg-plum px-4 py-2 text-sm text-white transition-opacity hover:opacity-90"
          type="button"
          onClick={async () => {
            await api("/api/events", {
              method: "POST",
              body: JSON.stringify({ restaurantId, eventType: saved ? "unsaved" : "saved" }),
            });
            setSaved((value) => !value);
          }}
        >
          {saved ? "Saved" : "Save"}
        </button>
        <button
          className="rounded-full border border-line px-4 py-2 text-sm transition-colors hover:bg-gray-50"
          type="button"
          onClick={() => api("/api/events", { method: "POST", body: JSON.stringify({ restaurantId, eventType: "disliked" }) })}
        >
          Not for me
        </button>
        <a className="rounded-full border border-line px-4 py-2 text-sm transition-colors hover:bg-gray-50" href={mapsUrl} target="_blank" rel="noopener noreferrer">
          Directions
        </a>
      </div>
    </div>
    {channels}
    </>
  );
}

export function ReviewBox({ restaurantId }: { restaurantId: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (done) return <p className="mt-4 text-sm">Review saved. It now feeds your taste profile.</p>;
  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
          await api("/api/reviews", {
            method: "POST",
            body: JSON.stringify({
              restaurantId,
              rating: Number(form.get("rating")),
              body: String(form.get("body") || ""),
            }),
          });
          setDone(true);
        } catch (reason) {
          setError(reason instanceof ApiError ? reason.message : "Could not save the review.");
        }
      }}
    >
      <label className="block text-sm">
        Your rating
        <select name="rating" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" defaultValue="5">
          {[5, 4, 3, 2, 1].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        What should the next guest know?
        <textarea name="body" required minLength={2} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" rows={3} />
      </label>
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
        Publish review
      </button>
    </form>
  );
}

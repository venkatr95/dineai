"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";

interface ContactPrefs {
  reservationName: string;
  reservationEmail: string;
  reservationPhone: string;
  defaultPartySize: number;
  defaultSpecialRequests: string;
}

/**
 * Contact Preferences form.
 *
 * Critical: reservation_email must be the USER's own email, never admin@dineai.com.
 * This is enforced both here (client hint) and on the server (hard reject).
 */
export function ContactPrefsForm({ initial }: { initial: ContactPrefs | null }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const defaults: ContactPrefs = initial ?? {
    reservationName: "",
    reservationEmail: "",
    reservationPhone: "",
    defaultPartySize: 2,
    defaultSpecialRequests: "",
  };

  return (
    <form
      className="space-y-4 rounded-3xl bg-white p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setMessage(null);
        setError(null);
        const form = new FormData(e.currentTarget);
        const email = String(form.get("reservationEmail") || "").toLowerCase();
        if (email && (email.includes("@dineai.com") || email.includes("@dineai.app"))) {
          setError("Your reservation email must be your own personal address — not a DineAI address.");
          return;
        }
        try {
          await api("/api/contact-preferences", {
            method: "PUT",
            body: JSON.stringify({
              reservationName: form.get("reservationName"),
              reservationEmail: email,
              reservationPhone: form.get("reservationPhone"),
              defaultPartySize: Number(form.get("defaultPartySize")),
              defaultSpecialRequests: form.get("defaultSpecialRequests"),
            }),
          });
          setMessage("Saved.");
        } catch (reason) {
          setError(reason instanceof ApiError ? reason.message : "Could not save preferences.");
        }
      }}
    >
      <div>
        <h2 className="serif text-3xl text-plum">Reservation identity</h2>
        <p className="mt-1 text-sm text-muted">
          Used when DineAI drafts messages to restaurants on your behalf.
        </p>
      </div>

      <label className="block text-sm">
        Your name
        <input
          name="reservationName"
          defaultValue={defaults.reservationName}
          placeholder="Alex Smith"
          className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
        />
      </label>

      <div>
        <label className="block text-sm">
          Your email <span className="text-coral">*</span>
          <input
            name="reservationEmail"
            type="email"
            defaultValue={defaults.reservationEmail}
            placeholder="alex@example.com"
            className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
          />
        </label>
        <p className="mt-1 text-xs text-muted">
          ⚠️ This must be <strong>your own email</strong>. Restaurants will reply to this address directly.
          DineAI never sends reservation emails on your behalf.
        </p>
      </div>

      <label className="block text-sm">
        Your phone <span className="text-muted">(optional)</span>
        <input
          name="reservationPhone"
          type="tel"
          defaultValue={defaults.reservationPhone}
          placeholder="+49 XXX XXXXX"
          className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
        />
      </label>

      <label className="block text-sm">
        Default party size
        <input
          name="defaultPartySize"
          type="number"
          min={1}
          max={20}
          defaultValue={defaults.defaultPartySize}
          className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
        />
      </label>

      <label className="block text-sm">
        Default special requests <span className="text-muted">(optional)</span>
        <textarea
          name="defaultSpecialRequests"
          defaultValue={defaults.defaultSpecialRequests}
          placeholder="Window table, quiet corner, gluten-free…"
          rows={2}
          className="mt-1 w-full resize-none rounded-2xl border border-line px-3 py-2"
        />
      </label>

      {error && <p className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-coral">{error}</p>}
      {message && <p className="text-sm text-green-700">{message}</p>}

      <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="submit">
        Save
      </button>
    </form>
  );
}

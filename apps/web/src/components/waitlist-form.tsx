"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export function WaitlistForm({ city }: { city: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return done ? (
    <p className="mt-6 rounded-2xl bg-peach px-4 py-3 text-plum">You are on the {city} list. We will write when the city opens.</p>
  ) : (
    <form
      className="mt-6 flex flex-col gap-3 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault();
        const email = new FormData(event.currentTarget).get("email");
        setError(null);
        api("/api/waitlist", { method: "POST", body: JSON.stringify({ email, city }) })
          .then(() => setDone(true))
          .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not join the list."));
      }}
    >
      <label className="sr-only" htmlFor="waitlist-email">
        Email
      </label>
      <input
        id="waitlist-email"
        name="email"
        type="email"
        required
        placeholder="you@example.com"
        className="w-full rounded-full border border-line bg-white px-4 py-3"
      />
      <button className="rounded-full bg-coral px-5 py-3 text-white" type="submit">
        Join the list
      </button>
      {error ? <p className="text-sm text-coral">{error}</p> : null}
    </form>
  );
}

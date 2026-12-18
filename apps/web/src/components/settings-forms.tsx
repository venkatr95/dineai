"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PLUS_PRICE_EUR } from "@dineai/config";
import type { User } from "@dineai/types";
import { PasswordInput } from "@/components/password-field";
import { ApiError, api } from "@/lib/api";

export function ProfileForm({ user }: { user: User }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="space-y-3 rounded-3xl bg-white p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        await api("/api/profile", {
          method: "PATCH",
          body: JSON.stringify({
            fullName: form.get("fullName"),
            city: form.get("city"),
            notificationEmail: form.get("notificationEmail") === "on",
            notificationPush: form.get("notificationPush") === "on",
            marketingConsent: form.get("marketingConsent") === "on",
          }),
        });
        setMessage("Saved.");
      }}
    >
      <h2 className="serif text-3xl text-plum">Profile</h2>
      <label className="block text-sm">
        Name
        <input name="fullName" defaultValue={user.fullName} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="block text-sm">
        City
        <input name="city" defaultValue={user.city} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <p className="text-sm text-muted">{user.email}</p>
      <label className="flex gap-2 text-sm">
        <input name="notificationEmail" type="checkbox" defaultChecked={user.notificationEmail} />
        Email booking confirmations and reminders
      </label>
      <label className="flex gap-2 text-sm">
        <input name="notificationPush" type="checkbox" defaultChecked={user.notificationPush} />
        Push reminders on your phone
      </label>
      <label className="flex gap-2 text-sm">
        <input name="marketingConsent" type="checkbox" defaultChecked={user.marketingConsent} />
        Product notes
      </label>
      <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="submit">
        Save
      </button>
      {message ? <p className="text-sm">{message}</p> : null}
    </form>
  );
}

export function PasswordForm() {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mt-4 space-y-3 rounded-3xl bg-white p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
          await api("/api/auth/password", {
            method: "POST",
            body: JSON.stringify({ current: form.get("current"), next: form.get("next") }),
          });
          setMessage("Password updated.");
        } catch (reason) {
          setMessage(reason instanceof ApiError ? reason.message : "Could not update the password.");
        }
      }}
    >
      <h2 className="serif text-3xl text-plum">Password</h2>
      <PasswordInput name="current" label="Current password" required placeholder="Current password" className="w-full rounded-2xl border border-line px-3 py-2" />
      <PasswordInput name="next" label="New password" required minLength={10} placeholder="New password" className="w-full rounded-2xl border border-line px-3 py-2" />
      <button className="rounded-full border border-line px-4 py-2 text-sm" type="submit">
        Update password
      </button>
      {message ? <p className="text-sm">{message}</p> : null}
    </form>
  );
}

export function SignOutButton({ className, label = "Sign out" }: { className?: string; label?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      className={className || "mt-4 text-sm text-coral"}
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          await api("/api/auth/logout", { method: "POST" });
        } finally {
          window.location.assign("/");
        }
      }}
    >
      {pending ? "Signing out…" : label}
    </button>
  );
}

export function PrivacyActions() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <a className="inline-block rounded-full bg-plum px-4 py-2 text-sm text-white" href="/api/account/export">
        Download my data
      </a>
      <form
        className="rounded-3xl bg-white p-5"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await api("/api/account/delete", { method: "POST", body: JSON.stringify({ confirm }) });
            router.push("/");
          } catch (reason) {
            setMessage(reason instanceof ApiError ? reason.message : "Could not delete the account.");
          }
        }}
      >
        <h2 className="serif text-3xl text-plum">Delete account</h2>
        <p className="mt-2 text-sm text-muted">This removes your profile, searches, bookings, and taste. Type DELETE to confirm.</p>
        <input value={confirm} onChange={(event) => setConfirm(event.target.value)} className="mt-3 w-full rounded-2xl border border-line px-3 py-2" />
        <button className="mt-3 rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
          Delete forever
        </button>
        {message ? <p className="mt-2 text-sm">{message}</p> : null}
      </form>
    </div>
  );
}

export function BillingPanel({ plan, demo }: { plan: string; demo: boolean }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="rounded-3xl bg-white p-5">
      <h2 className="serif text-3xl text-plum">DineAI Plus</h2>
      <p className="mt-2 text-sm text-muted">Current plan: {plan}. Plus is €{PLUS_PRICE_EUR.toFixed(2)} a month once search limits are turned on.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          className="rounded-full bg-coral px-4 py-2 text-sm text-white"
          type="button"
          onClick={async () => {
            try {
              const result = await api<{ url: string }>("/api/billing/checkout", { method: "POST" });
              window.location.href = result.url;
            } catch (reason) {
              setMessage(reason instanceof ApiError ? reason.message : "Checkout is unavailable.");
            }
          }}
        >
          Subscribe with Stripe
        </button>
        {demo ? (
          <button
            className="rounded-full border border-line px-4 py-2 text-sm"
            type="button"
            onClick={async () => {
              await api("/api/billing/demo", { method: "POST" });
              setMessage("Plus is active on this demo account.");
            }}
          >
            Activate Plus in demo
          </button>
        ) : null}
        <button
          className="rounded-full border border-line px-4 py-2 text-sm"
          type="button"
          onClick={async () => {
            try {
              const result = await api<{ url: string }>("/api/billing/portal", { method: "POST" });
              window.location.href = result.url;
            } catch (reason) {
              setMessage(reason instanceof ApiError ? reason.message : "No billing portal yet.");
            }
          }}
        >
          Manage billing
        </button>
      </div>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
    </div>
  );
}

type Meal = { restaurant: { id: string; name: string }; summary: string; matchScore: number; time: string } | null;
type Day = { date: string; city: string; note: string | null; meals: { breakfast: Meal; lunch: Meal; dinner: Meal } };

export function TravelForm() {
  const [days, setDays] = useState<Day[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const cities = String(form.get("cities") || "Munich")
            .split(",")
            .map((city) => city.trim())
            .filter(Boolean);
          try {
            const result = await api<{ days: Day[] }>("/api/travel", {
              method: "POST",
              body: JSON.stringify({
                startDate: form.get("startDate"),
                nights: Number(form.get("nights")),
                partySize: Number(form.get("partySize")),
                notes: form.get("notes"),
                city: cities[0] ?? "Munich",
                cities,
              }),
            });
            setDays(result.days);
            setError(null);
          } catch (reason) {
            setError(reason instanceof ApiError ? reason.message : "Could not plan the trip.");
          }
        }}
      >
        <label className="block text-sm">
          First day
          <input name="startDate" type="date" required className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          Days
          <input name="nights" type="number" min={1} max={7} defaultValue={3} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          Cities
          <input name="cities" defaultValue="Munich" placeholder="Munich, Berlin" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          Party
          <input name="partySize" type="number" min={1} max={12} defaultValue={2} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          Notes
          <input name="notes" placeholder="Quiet, one splurge, one casual" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
          Plan the days
        </button>
      </form>
      {error ? <p className="mt-3 text-sm text-coral">{error}</p> : null}
      <ol className="mt-6 space-y-3">
        {days?.map((day) => (
          <li key={day.date} className="rounded-3xl bg-white p-4">
            <p className="text-sm text-muted">
              {day.date} · {day.city}
            </p>
            {day.note ? <p className="text-sm">{day.note}</p> : null}
            {(["breakfast", "lunch", "dinner"] as const).map((meal) => {
              const pick = day.meals[meal];
              return (
                <div key={meal} className="mt-3">
                  <p className="text-xs uppercase tracking-wide text-muted">{meal}</p>
                  {pick ? (
                    <a className="block" href={`/app/restaurants/${pick.restaurant.id}?date=${day.date}&time=${pick.time}&party=2`}>
                      <p className="serif text-2xl text-plum">
                        {pick.matchScore}% · {pick.restaurant.name}
                      </p>
                      <p className="text-sm">{pick.summary}</p>
                    </a>
                  ) : (
                    <p className="text-sm">No table for {meal}.</p>
                  )}
                </div>
              );
            })}
          </li>
        ))}
      </ol>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SCORE_WEIGHTS } from "@dineai/config";
import { api } from "@/lib/api";

export function RoleSelect({ userId, role }: { userId: string; role: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="text-sm">
      <span className="sr-only">Role</span>
      <select
        className="rounded-full border border-line bg-white px-3 py-2"
        defaultValue={role}
        onChange={(event) => {
          setError(null);
          api(`/api/admin/users/${userId}`, {
            method: "PATCH",
            body: JSON.stringify({ role: event.target.value }),
          })
            .then(() => router.refresh())
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not change the role."));
        }}
      >
        <option value="user">Guest</option>
        <option value="partner">Partner</option>
        <option value="admin">Admin</option>
      </select>
      {error ? <span className="ml-2 text-coral">{error}</span> : null}
    </label>
  );
}

export function FlagToggle({ flagKey, enabled }: { flagKey: string; enabled: boolean }) {
  const router = useRouter();
  return (
    <button
      className={`rounded-full px-4 py-2 text-sm ${enabled ? "bg-plum text-white" : "bg-white text-plum"}`}
      type="button"
      onClick={() => {
        api("/api/admin/flags", { method: "PUT", body: JSON.stringify({ key: flagKey, enabled: !enabled }) }).then(() => router.refresh());
      }}
    >
      {enabled ? "On" : "Off"}
    </button>
  );
}

export function WeightsForm({ weights }: { weights: Record<string, number> }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const keys = Object.keys(SCORE_WEIGHTS);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const next: Record<string, number> = {};
        for (const key of keys) next[key] = Number(form.get(key));
        setError(null);
        api("/api/admin/weights", { method: "PUT", body: JSON.stringify(next) })
          .then(() => router.refresh())
          .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Weights were rejected."));
      }}
    >
      {keys.map((key) => (
        <label key={key} className="text-sm">
          {key}
          <input
            name={key}
            type="number"
            step="0.01"
            min="0"
            max="1"
            defaultValue={weights[key] ?? 0}
            className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
          />
        </label>
      ))}
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      <button className="rounded-full bg-coral px-4 py-2 text-white" type="submit">
        Save weights
      </button>
    </form>
  );
}

export function IngestButtons() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  function run(source: "seed" | "feed") {
    setMessage("Syncing…");
    api<{ inserted: number; updated: number }>("/api/admin/ingestion", { method: "POST", body: JSON.stringify({ source }) })
      .then((result) => {
        setMessage(`Inserted ${result.inserted}, updated ${result.updated}.`);
        router.refresh();
      })
      .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Sync failed."));
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="button" onClick={() => run("seed")}>
        Sync seed catalog
      </button>
      <button className="rounded-full border border-line bg-white px-4 py-2 text-sm" type="button" onClick={() => run("feed")}>
        Sync licensed feed
      </button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </div>
  );
}

export function PublishRestaurantButton({ id, published }: { id: string; published: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        className="rounded-full border border-line bg-white px-3 py-1 text-sm"
        type="button"
        onClick={() => {
          setError(null);
          api(`/api/admin/restaurants/${id}`, { method: "PUT", body: JSON.stringify({ published: !published }) })
            .then(() => router.refresh())
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not update publication."));
        }}
      >
        {published ? "Hide" : "Publish"}
      </button>
      {error ? <span className="ml-2 text-sm text-coral">{error}</span> : null}
    </span>
  );
}

export function DeleteRestaurantButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {armed ? (
        <button
          className="rounded-full bg-coral px-4 py-2 text-sm text-white"
          type="button"
          onClick={() => {
            setError(null);
            api(`/api/admin/restaurants/${id}`, { method: "DELETE" })
              .then(() => router.push("/admin/catalog"))
              .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not delete the restaurant."));
          }}
        >
          Delete {name} permanently
        </button>
      ) : (
        <button className="rounded-full border border-coral px-4 py-2 text-sm text-coral" type="button" onClick={() => setArmed(true)}>
          Delete restaurant
        </button>
      )}
      {armed ? (
        <button className="text-sm text-muted underline" type="button" onClick={() => setArmed(false)}>
          Keep it
        </button>
      ) : null}
      {error ? <p className="text-sm text-coral">{error}</p> : null}
    </div>
  );
}

export function CancelBookingButton({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        className="text-sm text-coral underline"
        type="button"
        onClick={() => {
          setError(null);
          api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) })
            .then(() => router.refresh())
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not cancel."));
        }}
      >
        Cancel booking
      </button>
      {error ? <span className="ml-2 text-sm text-coral">{error}</span> : null}
    </span>
  );
}

export function LoyaltyAdjustForm({ userId = "" }: { userId?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError(null);
        setMessage(null);
        api("/api/admin/loyalty", {
          method: "POST",
          body: JSON.stringify({
            userId: String(form.get("userId") ?? "").trim(),
            points: Number(form.get("points")),
            reason: String(form.get("reason") ?? "").trim(),
          }),
        })
          .then(() => {
            setMessage("Points recorded.");
            router.refresh();
          })
          .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not adjust points."));
      }}
    >
      <label className="text-sm">
        Guest user id
        <input name="userId" required defaultValue={userId} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="text-sm">
        Points, positive or negative
        <input name="points" required type="number" step="1" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="text-sm sm:col-span-2">
        Reason
        <input name="reason" required minLength={2} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      {message ? <p className="text-sm text-plum">{message}</p> : null}
      <button className="rounded-full bg-coral px-4 py-2 text-white" type="submit">
        Record adjustment
      </button>
    </form>
  );
}

export function ReverseRedemptionForm({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
        setError(null);
        api("/api/admin/redemptions/reverse", {
          method: "POST",
          body: JSON.stringify({ redemptionId: id, reason }),
        })
          .then(() => router.refresh())
          .catch((reasonError: unknown) => setError(reasonError instanceof Error ? reasonError.message : "Could not reverse the redemption."));
      }}
    >
      <label className="text-sm">
        Reason
        <input name="reason" required minLength={2} className="mt-1 rounded-2xl border border-line px-3 py-2" />
      </label>
      <button className="rounded-full border border-coral px-4 py-2 text-sm text-coral" type="submit">
        Reverse redemption
      </button>
      {error ? <span className="text-sm text-coral">{error}</span> : null}
    </form>
  );
}

export function RestaurantJsonForm({ restaurant }: { restaurant?: any }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const raw = new FormData(event.currentTarget).get("json");
        setError(null);
        setMessage(null);
        try {
          const body = JSON.parse(String(raw));
          const isEdit = !!restaurant?.id;
          const endpoint = isEdit ? `/api/admin/restaurants/${restaurant.id}` : "/api/admin/restaurants";
          const method = isEdit ? "PUT" : "POST";
          api(endpoint, { method, body: JSON.stringify(body) })
            .then(() => {
              setMessage("Saved!");
              router.refresh();
            })
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not save the restaurant."));
        } catch {
          setError("That is not JSON.");
        }
      }}
    >
      <label className="block text-sm">
        Restaurant JSON
        <textarea 
          name="json" 
          rows={16} 
          className="mt-1 w-full rounded-2xl border border-line p-3 font-mono text-xs" 
          defaultValue={restaurant ? JSON.stringify(restaurant, null, 2) : ""} 
          required 
        />
      </label>
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      {message ? <p className="text-sm text-green-600">{message}</p> : null}
      <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
        {restaurant ? "Save changes" : "Add restaurant"}
      </button>
    </form>
  );
}

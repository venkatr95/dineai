"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Restaurant } from "@dineai/types";
import { api } from "@/lib/api";

export function PartnerEditor({ restaurant }: { restaurant: Restaurant }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      className="space-y-3 rounded-[28px] bg-white p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setMessage(null);
        api(`/api/partner/restaurants/${restaurant.id}`, {
          method: "PUT",
          body: JSON.stringify({
            description: form.get("description"),
            phone: form.get("phone") || null,
            published: form.get("published") === "on",
            menuHighlights: String(form.get("menu") || "")
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
          }),
        })
          .then(() => {
            setMessage("Saved.");
            router.refresh();
          })
          .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Could not save."));
      }}
    >
      <h2 className="serif text-3xl text-plum">{restaurant.name}</h2>
      <label className="block text-sm">
        Description
        <textarea name="description" defaultValue={restaurant.description} rows={4} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="block text-sm">
        Phone
        <input name="phone" defaultValue={restaurant.phone ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="block text-sm">
        Menu highlights, one per line
        <textarea name="menu" defaultValue={restaurant.menuHighlights.join("\n")} rows={4} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="published" type="checkbox" defaultChecked={restaurant.published} />
        Published on DineAI
      </label>
      <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
        Save house
      </button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </form>
  );
}

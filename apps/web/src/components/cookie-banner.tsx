"use client";

import { useEffect, useState } from "react";

export function CookieBanner() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem("dineai-consent")) setOpen(true);
  }, []);
  if (!open) return null;
  async function choose(granted: boolean) {
    localStorage.setItem("dineai-consent", granted ? "all" : "essential");
    await fetch("/api/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "cookies", granted }),
    }).catch(() => undefined);
    setOpen(false);
  }
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 rounded-3xl bg-plum p-5 text-peach shadow-card sm:flex-row sm:items-center">
        <p className="text-sm text-peach/90">
          We use a single essential cookie to keep you signed in. Analytics stay on our server.{" "}
          <a className="underline" href="/cookies">
            Cookie details
          </a>
        </p>
        <div className="flex shrink-0 gap-2">
          <button className="rounded-full border border-white/20 px-4 py-2 text-sm" onClick={() => choose(false)} type="button">
            Essential only
          </button>
          <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" onClick={() => choose(true)} type="button">
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

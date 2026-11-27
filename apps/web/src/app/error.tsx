"use client";

import { ThemeToggle } from "@/components/theme-toggle";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-xl px-5 py-16">
      <div className="mb-8 flex justify-end">
        <ThemeToggle />
      </div>
      <h1 className="serif text-5xl text-plum">Something slipped.</h1>
      <p className="mt-4 text-muted">{error.message || "Try that again in a moment."}</p>
      <button className="mt-6 rounded-full bg-coral px-5 py-3 text-white" type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}

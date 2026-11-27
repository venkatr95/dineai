"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ATMOSPHERES, BUDGET_TIERS, CUISINES, DIETS } from "@dineai/config";
import { api } from "@/lib/api";

const steps = ["Taste", "Cuisines", "Atmosphere", "Budget", "Ready"];

export function OnboardingWizard({ name }: { name: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(name);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [disliked, setDisliked] = useState<string[]>([]);
  const [atmospheres, setAtmospheres] = useState<string[]>([]);
  const [tier, setTier] = useState(3);
  const [dietary, setDietary] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const pending = new URLSearchParams(window.location.search).get("q");
    if (pending) sessionStorage.setItem("dineai-q", pending);
  }, []);

  function toggle(list: string[], id: string, set: (next: string[]) => void) {
    set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function finish() {
    const budget = tier === 1 ? [0, 25] : tier === 2 ? [25, 45] : tier === 3 ? [45, 85] : [85, 160];
    try {
      await api("/api/preferences", {
        method: "PUT",
        body: JSON.stringify({
          fullName,
          city: "Munich",
          budgetMin: budget[0],
          budgetMax: budget[1],
          preferredCuisines: cuisines,
          dislikedCuisines: disliked,
          preferredAtmospheres: atmospheres,
          dietaryRequirements: dietary,
          noisePreference: atmospheres.includes("quiet") ? "quiet" : atmospheres.includes("lively") ? "lively" : "moderate",
          distancePreferenceKm: null,
        }),
      });
      const pending = sessionStorage.getItem("dineai-q");
      sessionStorage.removeItem("dineai-q");
      router.push(pending ? `/app?q=${encodeURIComponent(pending)}` : "/app");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your taste.");
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <p className="text-xs uppercase tracking-[0.18em] text-coral">
        {step + 1} / {steps.length}
      </p>
      {step === 0 ? (
        <>
          <h1 className="serif mt-3 text-5xl text-plum">Let&apos;s get to know your taste.</h1>
          <label className="mt-6 block text-sm">
            What should we call you?
            <input className="mt-2 w-full rounded-2xl border border-line px-4 py-3" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
          <p className="mt-4 text-sm text-muted">Munich is the live city. Your recommendations get sharper every time you dine.</p>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h1 className="serif mt-3 text-5xl text-plum">Cuisines you crave.</h1>
          <div className="mt-6 flex flex-wrap gap-2">
            {CUISINES.map((cuisine) => (
              <button
                key={cuisine.id}
                type="button"
                className={`rounded-full border px-3 py-2 text-sm ${cuisines.includes(cuisine.id) ? "border-plum bg-plum text-white" : "border-line bg-white text-ink"}`}
                onClick={() => toggle(cuisines, cuisine.id, setCuisines)}
              >
                {cuisine.emoji} {cuisine.label}
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">Tap again in the row below to mark a cuisine you would rather skip.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CUISINES.map((cuisine) => (
              <button
                key={cuisine.id}
                type="button"
                className={`rounded-full border px-3 py-2 text-xs ${disliked.includes(cuisine.id) ? "border-coral bg-coral text-white" : "border-line bg-peach text-ink"}`}
                onClick={() => toggle(disliked, cuisine.id, setDisliked)}
              >
                Skip {cuisine.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h1 className="serif mt-3 text-5xl text-plum">The room.</h1>
          <div className="mt-6 flex flex-wrap gap-2">
            {ATMOSPHERES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`rounded-full border px-3 py-2 text-sm ${atmospheres.includes(item.id) ? "border-plum bg-plum text-white" : "border-line bg-white text-ink"}`}
                onClick={() => toggle(atmospheres, item.id, setAtmospheres)}
              >
                {item.emoji} {item.label}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {DIETS.map((diet) => (
              <button
                key={diet.id}
                type="button"
                className={`rounded-full border px-3 py-2 text-sm ${dietary.includes(diet.id) ? "border-sage bg-sage !text-plum" : "border-line bg-white text-ink"}`}
                onClick={() => toggle(dietary, diet.id, setDietary)}
              >
                {diet.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <h1 className="serif mt-3 text-5xl text-plum">A usual spend.</h1>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {BUDGET_TIERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`rounded-3xl border px-3 py-6 ${tier === item.id ? "border-plum bg-plum text-white" : "border-line bg-white text-ink"}`}
                onClick={() => setTier(item.id)}
              >
                <span className="serif text-3xl">{item.label}</span>
                <span className="mt-2 block text-xs">{item.hint}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <h1 className="serif mt-3 text-5xl text-plum">You&apos;re ready.</h1>
          <p className="mt-4 text-muted">Your recommendations will get smarter every time you dine.</p>
        </>
      ) : null}
      {error ? <p className="mt-4 text-sm text-coral">{error}</p> : null}
      <div className="mt-8 flex justify-between">
        <button className="text-sm text-muted" type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
          Back
        </button>
        {step < 4 ? (
          <button className="rounded-full bg-coral px-5 py-3 text-white" type="button" onClick={() => setStep((value) => value + 1)}>
            Continue
          </button>
        ) : (
          <button className="rounded-full bg-coral px-5 py-3 text-white" type="button" onClick={() => void finish()}>
            Find my first table
          </button>
        )}
      </div>
    </div>
  );
}

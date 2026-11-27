import { atmosphereLabel, cuisineLabel } from "@dineai/config";
import { getActor } from "@/server/actor";
import { tasteProfile } from "@/server/services/concierge";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const taste = await tasteProfile(getStore(), await getActor());
  const learned = taste.learned;
  const bars = [
    ...Object.entries(learned?.cuisines ?? {}).map(([id, score]) => ({ label: cuisineLabel(id), score: score as number })),
    ...Object.entries(learned?.atmospheres ?? {}).map(([id, score]) => ({ label: atmosphereLabel(id), score: score as number })),
  ].sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  return (
    <>
      <h1 className="serif text-5xl text-plum">Taste profile</h1>
      <p className="mt-2 text-sm text-muted">
        Learned from {learned?.sampleSize ?? 0} signals. Stated preferences fill the gaps until you have a history.
      </p>
      <section className="mt-6 rounded-3xl bg-white p-5">
        <h2 className="text-sm uppercase tracking-[0.16em] text-coral">You told us</h2>
        <p className="mt-3 text-sm">
          Cuisines: {taste.preferences?.preferredCuisines.map(cuisineLabel).join(", ") || "Not set"}
        </p>
        <p className="text-sm">
          Avoid: {taste.preferences?.dislikedCuisines.map(cuisineLabel).join(", ") || "None"}
        </p>
        <p className="text-sm">
          Atmosphere: {taste.preferences?.preferredAtmospheres.map(atmosphereLabel).join(", ") || "Not set"}
        </p>
        <p className="text-sm">
          Budget: {taste.preferences?.budgetMin ?? "—"}–{taste.preferences?.budgetMax ?? "—"} €
        </p>
        <p className="text-sm">Diet: {taste.preferences?.dietaryRequirements.join(", ") || "None"}</p>
      </section>
      <section className="mt-4 rounded-3xl bg-white p-5">
        <h2 className="text-sm uppercase tracking-[0.16em] text-coral">Learned</h2>
        {learned?.averageSpend ? (
          <p className="mt-3 text-sm">Average spend on places you liked: €{learned.averageSpend}</p>
        ) : (
          <p className="mt-3 text-sm text-muted">Save, book, or rate a few places and this fills in.</p>
        )}
        <ul className="mt-4 space-y-3">
          {bars.slice(0, 10).map((bar) => (
            <li key={bar.label}>
              <div className="flex justify-between text-sm">
                <span>{bar.label}</span>
                <span>{bar.score > 0 ? "+" : ""}{bar.score.toFixed(2)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-peach">
                <div
                  className={`h-2 rounded-full ${bar.score >= 0 ? "bg-sage" : "bg-coral"}`}
                  style={{ width: `${Math.min(100, Math.abs(bar.score) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

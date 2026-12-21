import { FlagToggle, IngestButtons, WeightsForm } from "@/components/admin-controls";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Features" };

export default async function FeaturesPage() {
  const store = getStore();
  const [flags, weights, jobs] = await Promise.all([store.listFlags(), store.getWeights(), store.listJobs()]);
  return (
    <div className="space-y-10">
      <section>
        <h1 className="serif text-5xl text-plum">Features</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          These switches control concierge limits, voice search, the menu scanner, travel planning, referrals, dining offers, and the optional language model. Ranking still uses the weights below.
        </p>
      </section>
      <section>
        <h2 className="serif text-3xl text-plum">Feature flags</h2>
        <ul className="mt-4 space-y-3">
          {flags.map((flag) => (
            <li key={flag.key} className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-3">
              <div>
                <p className="text-sm text-plum">{flag.key}</p>
                <p className="text-xs text-muted">{flag.description}</p>
              </div>
              <FlagToggle flagKey={flag.key} enabled={flag.enabled} />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="serif text-3xl text-plum">Ranking weights</h2>
        <p className="mt-2 text-sm text-muted">They need to sum to about 1. Scores stay labeled as an AI match.</p>
        <div className="mt-4">
          <WeightsForm weights={weights} />
        </div>
      </section>
      <section>
        <h2 className="serif text-3xl text-plum">Catalog sync</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Seed houses are original. A licensed feed replaces them when RESTAURANT_FEED_URL is set. Sync writes into the live catalog.
        </p>
        <div className="mt-4">
          <IngestButtons />
        </div>
      </section>
      <section>
        <h2 className="serif text-3xl text-plum">Ingestion jobs</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {jobs.length === 0 ? <li className="text-muted">No jobs yet.</li> : null}
          {jobs
            .slice()
            .reverse()
            .map((job) => (
              <li key={job.id} className="rounded-2xl bg-white px-4 py-3">
                {job.source} · {job.status} · +{job.inserted} / ~{job.updated} · {job.message}
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}

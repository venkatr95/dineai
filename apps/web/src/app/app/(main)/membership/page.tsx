import { PLUS_PRICE_EUR } from "@dineai/config";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DisputeForm, GiftForm } from "@/components/commerce-forms";
import { getActor } from "@/server/actor";
import { membershipSummary } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function MembershipPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const summary = await membershipSummary(getStore(), actor);
  return (
    <>
      <h1 className="serif text-5xl text-plum">Membership</h1>
      <p className="mt-3 text-sm text-muted">
        Plus is €{PLUS_PRICE_EUR.toFixed(2)} a month. The server, not this screen, decides whether the plan is active.
      </p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-[24px] bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-muted">Plan</dt>
          <dd className="serif mt-2 text-3xl text-plum">{summary.plan === "plus" ? "Plus" : "Free"}</dd>
        </div>
        <div className="rounded-[24px] bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-muted">Points</dt>
          <dd className="serif mt-2 text-3xl text-plum">{summary.points}</dd>
        </div>
      </dl>
      <ul className="mt-6 list-disc space-y-1 pl-5 text-sm">
        {summary.entitlements.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Redeemed visits: {summary.redemptions}. Recorded fixed-amount savings: €{summary.recordedSavingsEur}. Percent offers are not converted into a euro guess.
      </p>
      <p className="mt-4 text-sm">
        <Link href="/app/settings/billing" className="underline">Billing and cancellation</Link>
        {" · "}
        <Link href="/pricing" className="underline">Plan terms</Link>
      </p>
      <GiftForm />
      <section className="mt-8">
        <h2 className="serif text-3xl text-plum">Something wrong?</h2>
        <DisputeForm />
      </section>
    </>
  );
}

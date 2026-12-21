import Link from "next/link";
import { FREE_SEARCHES_PER_MONTH, PLUS_PRICE_EUR } from "@dineai/config";
import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <PublicShell>
      <p className="text-sm uppercase tracking-[0.22em] text-coral">DineAI Plus</p>
      <h1 className="serif mt-3 text-5xl text-plum">The concierge stays free while we learn the city.</h1>
      <p className="mt-4 text-lg text-muted">
        Search, match, and booking are open during launch. Plus is €{PLUS_PRICE_EUR.toFixed(2)} a month when the free-search
        limit is switched on: {FREE_SEARCHES_PER_MONTH} concierge searches a month on the free plan, unlimited searches, the
        travel planner, and menu photo scanning on Plus.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <article className="rounded-[28px] border border-line bg-white p-6">
          <h2 className="serif text-3xl text-plum">Guest</h2>
          <p className="mt-2 text-sm text-muted">€0</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li>Natural-language search</li>
            <li>Personal AI Match, with reasons</li>
            <li>Reservations at open tables</li>
            <li>Saved restaurants and taste profile</li>
          </ul>
        </article>
        <article className="rounded-[28px] bg-plum p-6 text-peach">
          <h2 className="serif text-3xl text-white">Plus</h2>
          <p className="mt-2 text-sm">€{PLUS_PRICE_EUR.toFixed(2)} / month</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li>Unlimited concierge searches once limits are on</li>
            <li>Multi-night travel planner</li>
            <li>Menu photo scanner when the free-search cap is on</li>
            <li>Referral credit toward the first months</li>
          </ul>
          <Link href="/signup" className="mt-6 inline-block rounded-full bg-coral px-5 py-3 text-white">
            Create an account
          </Link>
        </article>
      </div>
    </PublicShell>
  );
}

import Link from "next/link";
import { adminOverview } from "@/server/services/ops";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const stats = await adminOverview(getStore());
  const cards: Array<[string, string | number]> = [
    ["People", stats.users],
    ["Signups, 7 days", stats.signups7d],
    ["Weekly active", stats.wau],
    ["Searches, 7 days", stats.searches7d],
    ["Searches / active", stats.searchesPerActive],
    ["Activation", `${stats.activationRate}%`],
    ["Booking conversion", `${stats.bookingConversion}%`],
    ["Satisfaction", stats.satisfaction == null ? "—" : `${stats.satisfaction}%`],
    ["Successful matches", stats.successfulMatches],
    ["North star", stats.northStar],
    ["Saves", stats.saves],
    ["Likes", stats.likes],
    ["Dislikes", stats.dislikes],
    ["Bookings", stats.bookings],
    ["Plus", stats.plus],
    ["Cached slots", stats.availabilityRows],
    ["Active offers", stats.activeDeals],
    ["Redemptions", stats.redemptions],
    ["Open disputes", stats.openDisputes],
  ];
  return (
    <>
      <h1 className="serif text-5xl text-plum">The floor, this week.</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        North star is successful dining matches per weekly active guest. A success is a save, a booking, or a “yes, this was useful” in the last seven days.
      </p>
      <p className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/admin/catalog" className="text-coral underline">Catalog</Link>
        <Link href="/admin/reviews" className="text-coral underline">Reviews</Link>
        <Link href="/admin/contacts" className="text-coral underline">Contacts</Link>
        <Link href="/admin/features" className="text-coral underline">Features</Link>
        <Link href="/admin/loyalty" className="text-coral underline">Loyalty</Link>
      </p>
      <dl className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-[24px] bg-white p-4">
            <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
            <dd className="serif mt-2 text-3xl text-plum">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

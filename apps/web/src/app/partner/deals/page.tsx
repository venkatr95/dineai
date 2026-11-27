import Link from "next/link";
import { DealEditor, PublishDealButton } from "@/components/commerce-forms";
import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { accessibleRestaurants } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function PartnerDealsPage() {
  const actor = await getActor();
  if (!actor) return null;
  const store = getStore();
  const restaurants = await accessibleRestaurants(store, actor, "manager");
  const ids = new Set(restaurants.map((restaurant) => restaurant.id));
  const deals = (await store.listDeals()).filter((deal) => actor.role === "admin" || ids.has(deal.restaurantId));
  return (
    <>
      <Link href="/partner" className="text-sm text-muted">Desk</Link>
      <h1 className="serif mt-2 text-5xl text-plum">Offers</h1>
      <p className="mt-2 text-sm text-muted">Confirmed bookings keep the terms they were booked with. Pausing an offer does not rewrite those bookings. Suspending an offer stops redemption.</p>
      {restaurants.map((restaurant) => (
        <section key={restaurant.id} className="mt-8">
          <h2 className="serif text-3xl text-plum">{restaurant.name}</h2>
          <DealEditor restaurantId={restaurant.id} />
        </section>
      ))}
      <PagedList listClassName="mt-8 space-y-3">
        {deals.map((deal) => (
          <li key={deal.id} className="rounded-[28px] bg-white p-4 text-sm">
            <p className="serif text-2xl text-plum">{deal.title}</p>
            <p className="text-muted">{deal.status} · version {deal.version}</p>
            <p className="mt-2">{deal.terms}</p>
            {deal.status !== "active" ? <PublishDealButton id={deal.id} /> : null}
          </li>
        ))}
      </PagedList>
    </>
  );
}

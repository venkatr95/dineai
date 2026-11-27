import Link from "next/link";
import { SuspendDealButton } from "@/components/commerce-forms";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Offers" };

export default async function AdminDealsPage() {
  const store = getStore();
  const deals = await store.listDeals();
  const restaurants = await store.listRestaurants({ ids: [...new Set(deals.map((deal) => deal.restaurantId))] });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));
  return (
    <>
      <h1 className="serif text-5xl text-plum">Offers</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">Partners publish offers from the restaurant desk. Suspending an offer blocks new redemptions. Confirmed bookings keep the terms the guest accepted.</p>
      {deals.length === 0 ? <p className="mt-6 text-sm text-muted">No offers yet.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {deals.map((deal) => (
          <li key={deal.id} className="rounded-[28px] bg-white p-4 text-sm">
            <p className="serif text-2xl text-plum">{deal.title}</p>
            <p className="text-muted">
              {deal.status} · {names.get(deal.restaurantId) ?? "Restaurant removed"}
            </p>
            <p className="mt-2">{deal.terms}</p>
            <Link href={`/admin/catalog/${deal.restaurantId}`} className="mt-2 inline-block text-coral underline">
              Open restaurant
            </Link>
            {deal.status !== "suspended" ? <SuspendDealButton id={deal.id} /> : null}
          </li>
        ))}
      </PagedList>
    </>
  );
}

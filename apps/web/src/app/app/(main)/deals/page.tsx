import Link from "next/link";
import { DealList } from "@/components/deal-list";
import { PagedList } from "@/components/list-pager";
import { publicDeals } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function DealsPage() {
  const store = getStore();
  const deals = await publicDeals(store);
  const restaurants = await store.listRestaurants({ ids: [...new Set(deals.map((deal) => deal.restaurantId))] });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));
  return (
    <>
      <h1 className="serif text-5xl text-plum">Offers</h1>
      <p className="mt-2 text-sm text-muted">Terms are shown before you book. A booking reference is not a redemption until staff validate it.</p>
      <PagedList listClassName="mt-4 space-y-6">
        {deals.map((deal) => (
          <li key={deal.id}>
            <Link href={`/app/restaurants/${deal.restaurantId}`} className="text-sm text-plum underline">
              {names.get(deal.restaurantId) ?? "Restaurant"}
            </Link>
            <DealList deals={[deal]} />
          </li>
        ))}
      </PagedList>
      {deals.length === 0 ? <p className="mt-6 text-sm text-muted">No active offers in this city yet.</p> : null}
    </>
  );
}

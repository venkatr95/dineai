import { LoyaltyAdjustForm, ReverseRedemptionForm } from "@/components/admin-controls";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Loyalty" };

export default async function AdminLoyaltyPage({ searchParams }: { searchParams: Promise<{ userId?: string }> }) {
  const params = await searchParams;
  const store = getStore();
  const redemptions = (await store.listRedemptions()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const restaurants = await store.listRestaurants({ ids: [...new Set(redemptions.map((row) => row.restaurantId))] });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));

  return (
    <div className="space-y-10">
      <section>
        <h1 className="serif text-5xl text-plum">Loyalty</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          Adjustments are ledger entries with a reason. Reversing a redemption removes the successful visit and writes a negative points entry when points were earned.
        </p>
        <div className="mt-6 max-w-3xl rounded-[28px] bg-white p-5">
          <LoyaltyAdjustForm userId={params.userId ?? ""} />
        </div>
      </section>
      <section>
        <h2 className="serif text-3xl text-plum">Redemptions</h2>
        {redemptions.length === 0 ? <p className="mt-4 text-sm text-muted">No redemptions yet.</p> : null}
        <PagedList listClassName="mt-4 space-y-3">
          {redemptions.map((redemption) => (
            <li key={redemption.id} className="rounded-[28px] bg-white p-4 text-sm">
              <p className="text-plum">
                {redemption.status} · {names.get(redemption.restaurantId) ?? redemption.restaurantId}
              </p>
              <p className="text-muted">
                {redemption.createdAt.slice(0, 10)} · guest {redemption.userId} · booking {redemption.bookingId}
              </p>
              {redemption.reason ? <p className="mt-2">{redemption.reason}</p> : null}
              {redemption.status === "succeeded" ? <ReverseRedemptionForm id={redemption.id} /> : null}
            </li>
          ))}
        </PagedList>
      </section>
    </div>
  );
}

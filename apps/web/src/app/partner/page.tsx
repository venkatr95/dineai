import { formatLongDate } from "@dineai/utils";
import { PagedList } from "@/components/list-pager";
import { PartnerEditor } from "@/components/partner-desk";
import { getActor } from "@/server/actor";
import { accessibleRestaurants } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Restaurant desk" };

export default async function PartnerPage() {
  const actor = await getActor();
  const store = getStore();
  const restaurants = actor ? await accessibleRestaurants(store, actor, "staff") : [];
  const ids = new Set(restaurants.map((restaurant) => restaurant.id));
  const bookings = (await store.listBookings())
    .filter((booking) => ids.has(booking.restaurantId))
    .sort((a, b) => (a.reservationAt < b.reservationAt ? 1 : -1));
  return (
    <div className="space-y-8">
      <h1 className="serif text-5xl text-plum">Your book.</h1>
      {restaurants.length === 0 ? (
        <p className="text-sm text-muted">No house is assigned to this login yet. An admin can set you as the manager.</p>
      ) : null}
      {restaurants.map((restaurant) => (
        <PartnerEditor key={restaurant.id} restaurant={restaurant} />
      ))}
      <section>
        <h2 className="serif text-3xl text-plum">Reservations</h2>
        {bookings.length === 0 ? <p className="mt-4 text-sm text-muted">No reservations yet.</p> : null}
        <PagedList listClassName="mt-4 divide-y divide-line rounded-[28px] bg-white">
          {bookings.map((booking) => (
            <li key={booking.id} className="px-4 py-3 text-sm">
              {booking.referenceCode} · {booking.restaurantName} · {formatLongDate(booking.date)} {booking.time} · {booking.status}
              {booking.notes ? <span className="block text-muted">{booking.notes}</span> : null}
            </li>
          ))}
        </PagedList>
      </section>
    </div>
  );
}

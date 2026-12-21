import Link from "next/link";
import { notFound } from "next/navigation";
import { cuisineLabel, priceLabel } from "@dineai/config";
import { reservationPolicyOf, zonedParts } from "@dineai/utils";
import { DealList } from "@/components/deal-list";
import { MenuAdvisor } from "@/components/platform";
import { DetailActions, ReviewBox } from "@/components/detail-actions";
import { PlaceFacts } from "@/components/place-facts";
import { publicDeals } from "@/server/services/commerce";
import { availability } from "@/server/services/concierge";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function RestaurantPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ channel?: string; date?: string; time?: string; party?: string; occasion?: string; searchId?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const channel = query.channel === "whatsapp" || query.channel === "email" || query.channel === "phone" ? query.channel : undefined;
  const party = Math.max(1, Math.min(20, Number(query.party) || 2));
  const requestedDate = /^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? query.date! : zonedParts(new Date()).isoDate;
  const store = getStore();
  const restaurant = await store.getRestaurant(id);
  if (!restaurant || !restaurant.published) notFound();
  const date = requestedDate;
  const slots = (await availability(store, { restaurantIds: [restaurant.id], date, partySize: party }))[0]?.slots ?? [];
  const reviews = await store.listReviews(restaurant.id);
  const deals = await publicDeals(store, restaurant.id);
  const maps = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(restaurant.address + ", " + restaurant.city)}`;
  const reservationPolicy = reservationPolicyOf(restaurant);
  return (
    <>
      <Link href="/app/discover" className="text-sm text-muted">
        Back to discover
      </Link>
      <div className="mt-3 overflow-hidden rounded-[28px]">
        <img src={restaurant.photos[0]?.url} alt={restaurant.photos[0]?.alt || restaurant.name} className="h-72 w-full object-cover" />
      </div>
      <h1 className="serif mt-5 text-5xl text-plum">{restaurant.name}</h1>
      <p className="mt-2 text-muted">
        {restaurant.cuisines.map(cuisineLabel).join(" · ")} · {priceLabel(restaurant.priceLevel)} ·{" "}
        {restaurant.reviewCount ? `${restaurant.rating} · ${restaurant.reviewCount} guest reviews` : "New on DineAI"}
      </p>
      <p className="mt-4 leading-relaxed">{restaurant.description}</p>
      <p className="mt-2 text-sm text-muted">
        {restaurant.address} · {restaurant.neighborhood}
      </p>
      {restaurant.website ? (
        <a className="mt-2 inline-block text-sm text-plum underline" href={restaurant.website} target="_blank" rel="noopener noreferrer">
          {restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
        </a>
      ) : null}
      <PlaceFacts place={restaurant} />
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        {restaurant.menuHighlights.map((item) => (
          <li key={item} className="rounded-full bg-peach px-3 py-1">
            {item}
          </li>
        ))}
      </ul>

      {/* Availability + direct booking */}
      <div className="mt-6">
        <DetailActions
          restaurantId={restaurant.id}
          restaurantName={restaurant.name}
          initialSlots={slots}
          date={date}
          mapsUrl={maps}
          deals={deals}
          reservationPolicy={reservationPolicy}
          initialChannel={channel}
          initialParty={party}
          initialTime={/^\d{2}:\d{2}$/.test(query.time ?? "") ? query.time! : null}
          initialOccasion={query.occasion ?? ""}
          searchId={query.searchId ?? null}
        />
        <DealList deals={deals} />
        <a className="mt-3 inline-block text-sm underline" href={maps} target="_blank" rel="noopener noreferrer">
          Directions
        </a>
      </div>

      <section className="mt-8">
        <h2 className="serif text-3xl text-plum">Menu</h2>
        {restaurant.menuHighlights.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            {restaurant.menuHighlights.map((item) => (
              <li key={item} className="rounded-full bg-peach px-3 py-1">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Menu details are currently unavailable. Paste the lines below, or scan a photo.</p>
        )}
        <MenuAdvisor restaurantId={restaurant.id} />
      </section>

      <section className="mt-8">
        <h2 className="serif text-3xl text-plum">Guest notes</h2>
        {reviews.length === 0 ? <p className="mt-2 text-sm text-muted">No guest reviews yet.</p> : (
          <div className="mt-4 space-y-6">
            <div>
              <h3 className="font-medium text-lg mb-2">Top Reviews</h3>
              <ul className="space-y-3">
                {[...reviews].sort((a, b) => b.rating - a.rating).slice(0, 3).map((review) => (
                  <li key={`top-${review.id}`} className="rounded-3xl bg-white p-4 text-sm shadow-sm">
                    <span className="text-plum font-semibold">{review.rating} / 5</span>
                    <p className="mt-1">{review.body}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-medium text-lg mb-2">Recent</h3>
              <ul className="space-y-3">
                {[...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((review) => (
                  <li key={`recent-${review.id}`} className="rounded-3xl bg-white p-4 text-sm shadow-sm">
                    <span className="text-plum font-semibold">{review.rating} / 5</span>
                    <p className="mt-1">{review.body}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-medium text-lg mb-2">Lowest Reviews</h3>
              <ul className="space-y-3">
                {[...reviews].sort((a, b) => a.rating - b.rating).slice(0, 3).map((review) => (
                  <li key={`lowest-${review.id}`} className="rounded-3xl bg-white p-4 text-sm shadow-sm">
                    <span className="text-plum font-semibold">{review.rating} / 5</span>
                    <p className="mt-1">{review.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <div className="mt-6">
          <ReviewBox restaurantId={restaurant.id} />
        </div>
      </section>
    </>
  );
}


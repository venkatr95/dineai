import Link from "next/link";
import { notFound } from "next/navigation";
import { CITIES, cuisineLabel, priceLabel } from "@dineai/config";
import { reservationPolicyOf } from "@dineai/utils";
import { PlaceFacts } from "@/components/place-facts";
import { DealList } from "@/components/deal-list";
import { JsonLd } from "@/components/json-ld";
import { publicDeals } from "@/server/services/commerce";
import { PublicShell } from "@/components/public-shell";
import { appUrl } from "@/server/env";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; restaurant: string }> }) {
  const { slug, restaurant: restaurantSlug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) return { title: "Restaurant" };
  const restaurant = await getStore().getRestaurantBySlug(city.name, restaurantSlug);
  if (!restaurant) return { title: "Restaurant" };
  return {
    title: `${restaurant.name} in ${restaurant.neighborhood}`,
    description: restaurant.description,
  };
}

export default async function PublicRestaurantPage({ params }: { params: Promise<{ slug: string; restaurant: string }> }) {
  const { slug, restaurant: restaurantSlug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city?.launched) notFound();
  const store = getStore();
  const restaurant = await store.getRestaurantBySlug(city.name, restaurantSlug);
  if (!restaurant || !restaurant.published) notFound();
  const reviews = (await store.listReviews(restaurant.id)).slice(0, 8);
  const deals = await publicDeals(store, restaurant.id);
  const guestAverage = reviews.length
    ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
    : null;
  const url = `${appUrl()}/cities/${city.slug}/${restaurant.slug}`;
  return (
    <PublicShell wide>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Restaurant",
          name: restaurant.name,
          description: restaurant.description,
          url,
          servesCuisine: restaurant.cuisines.map(cuisineLabel),
          address: {
            "@type": "PostalAddress",
            streetAddress: restaurant.address,
            addressLocality: restaurant.city,
          },
          geo: { "@type": "GeoCoordinates", latitude: restaurant.latitude, longitude: restaurant.longitude },
          priceRange: priceLabel(restaurant.priceLevel),
          telephone: restaurant.phone ?? undefined,
          ...(guestAverage
            ? {
                aggregateRating: {
                  "@type": "AggregateRating",
                  ratingValue: guestAverage,
                  reviewCount: reviews.length,
                },
              }
            : {}),
        }}
      />
      {restaurant.photos[0] ? (
        <img src={restaurant.photos[0].url} alt={restaurant.photos[0].alt} className="h-72 w-full rounded-[28px] object-cover" />
      ) : null}
      <p className="mt-6 text-sm text-muted">
        <Link href={`/cities/${city.slug}`}>{city.name}</Link> · {restaurant.neighborhood}
      </p>
      <h1 className="serif mt-2 text-5xl text-plum">{restaurant.name}</h1>
      <p className="mt-2 text-sm text-muted">
        {restaurant.cuisines.map(cuisineLabel).join(" · ")} · {priceLabel(restaurant.priceLevel)} · about €{restaurant.typicalSpendMin}–{restaurant.typicalSpendMax}
      </p>
      <p className="mt-4 max-w-2xl">{restaurant.description}</p>
      <p className="mt-4 text-sm text-muted">{restaurant.address}</p>
      {restaurant.website ? (
        <a className="mt-2 inline-block text-sm text-plum underline" href={restaurant.website} target="_blank" rel="noopener noreferrer">
          {restaurant.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
        </a>
      ) : null}
      <PlaceFacts place={restaurant} />
      <DealList deals={deals} />
      {restaurant.menuHighlights.length ? (
        <ul className="mt-4 list-disc pl-5 text-sm">
          {restaurant.menuHighlights.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <Link href={`/app/restaurants/${restaurant.id}`} className="mt-6 inline-block rounded-full bg-coral px-5 py-3 text-white">
        {reservationPolicyOf(restaurant) === "not_required" ? "Walk in, or hold a table" : "See times and reserve"}
      </Link>
      <section className="mt-10">
        <h2 className="serif text-3xl text-plum">From guests</h2>
        {reviews.length === 0 ? <p className="mt-3 text-sm text-muted">New on DineAI. Guest notes appear after a meal.</p> : null}
        <ul className="mt-4 space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl bg-white p-4 text-sm">
              <p className="text-plum">{review.rating} / 5</p>
              <p className="mt-1">{review.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </PublicShell>
  );
}

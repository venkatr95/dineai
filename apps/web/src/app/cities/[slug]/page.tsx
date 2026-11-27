import { notFound } from "next/navigation";
import { CITIES } from "@dineai/config";
import { FoodPlaceCards } from "@/components/food-place-cards";
import { PublicShell } from "@/components/public-shell";
import { WaitlistForm } from "@/components/waitlist-form";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return CITIES.map((city) => ({ slug: city.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  return { title: city ? city.name : "City" };
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) notFound();
  const restaurants = city.launched
    ? await getStore().listRestaurants({ city: city.name, published: true })
    : [];
  return (
    <PublicShell wide>
      <p className="text-sm uppercase tracking-[0.22em] text-coral">{city.country}</p>
      <h1 className="serif mt-3 text-5xl text-plum">{city.name}</h1>
      {city.launched ? (
        <>
          <p className="mt-4 max-w-xl text-muted">
            A short book of rooms in {city.name}. Each one shows whether it is open, today's hours, and whether a reservation is required.
          </p>
          <FoodPlaceCards
            places={restaurants}
            variant="city"
            citySlug={city.slug}
            emptyLabel={`No published places in ${city.name} yet.`}
          />
        </>
      ) : (
        <>
          <p className="mt-4 text-muted">{city.name} is next. Leave an email and we will open the book there first for you.</p>
          <WaitlistForm city={city.name} />
        </>
      )}
    </PublicShell>
  );
}

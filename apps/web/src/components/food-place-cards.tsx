"use client";

import Link from "next/link";
import { cuisineLabel, placeCategory, priceLabel } from "@dineai/config";
import { CategoryBadge } from "@/components/category-badge";
import type { Restaurant } from "@dineai/types";
import { PlaceFacts } from "@/components/place-facts";
import { WebsiteLine } from "@/components/website-line";
import { CategoryTabs, PageControls, useFoodBrowse } from "@/components/list-pager";

function listedCategory(place: Restaurant): string {
  return placeCategory(place);
}

export function FoodPlaceCards({
  places,
  variant,
  citySlug,
  emptyLabel,
}: {
  places: Restaurant[];
  variant: "city" | "saved";
  citySlug?: string;
  emptyLabel: string;
}) {
  const browse = useFoodBrowse(places, listedCategory);
  const hrefFor = (place: Restaurant) => (variant === "city" ? `/cities/${citySlug}/${place.slug}` : `/app/restaurants/${place.id}`);
  return (
    <div className="mt-6">
      <CategoryTabs value={browse.category} onChange={browse.setCategory} counts={browse.counts} total={places.length} />
      <PageControls pager={browse.pager} />
      {browse.filtered.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{places.length === 0 ? emptyLabel : "No places in this category."}</p>
      ) : null}
      <ul className={variant === "city" ? "mt-4 grid gap-4 sm:grid-cols-2" : "mt-4 grid gap-3"}>
        {browse.pageItems.map((place) => (
          <li key={place.id}>
            <Link href={hrefFor(place)} className={variant === "city" ? "block overflow-hidden rounded-[28px] border border-line bg-white" : "block rounded-3xl bg-white p-4"}>
              {variant === "city" && place.photos[0] ? (
                <img src={place.photos[0].url} alt={place.photos[0].alt} className="h-40 w-full object-cover" />
              ) : null}
              <div className={variant === "city" ? "p-4" : undefined}>
                <CategoryBadge category={listedCategory(place)} />
                <h2 className="serif mt-2 text-2xl text-plum">{place.name}</h2>
                <p className="mt-1 text-sm text-muted">
                  {variant === "city"
                    ? `${place.cuisines.map(cuisineLabel).join(" · ") || "Dining"} · ${priceLabel(place.priceLevel)} · ${place.neighborhood}`
                    : `${place.neighborhood} · ${priceLabel(place.priceLevel)}`}
                </p>
                <PlaceFacts place={place} compact />
                <WebsiteLine href={place.website} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {browse.pager.pages > 1 ? <PageControls pager={browse.pager} /> : null}
    </div>
  );
}

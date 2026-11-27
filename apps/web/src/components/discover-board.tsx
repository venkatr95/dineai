"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CUISINES, placeCategory, priceLabel } from "@dineai/config";
import { CategoryBadge } from "@/components/category-badge";
import { PlaceFacts } from "@/components/place-facts";
import { CategoryTabs, PageControls, usePager } from "@/components/list-pager";
import { WebsiteLine } from "@/components/website-line";
import { ListLoader, Spinner } from "@/components/spinner";
import type { Restaurant } from "@dineai/types";
import { api } from "@/lib/api";
import Map, { Marker, NavigationControl, GeolocateControl } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { useTheme } from "next-themes";
import { useLocation } from "./location-context";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}


export function DiscoverBoard() {
  const { location } = useLocation();
  const { resolvedTheme } = useTheme();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [cuisine, setCuisine] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  
  const [bounds, setBounds] = useState<{w: number, e: number, s: number, n: number} | null>(null);
  const [category, setCategory] = useState("all");

  useEffect(() => {
    const params = new URLSearchParams({ city: "Munich" });
    if (cuisine) params.set("cuisine", cuisine);
    if (q) params.set("q", q);
    setLoading(true);
    api<{ restaurants: Restaurant[] }>(`/api/restaurants?${params}`)
      .then((payload) => setRestaurants(payload.restaurants))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load restaurants"))
      .finally(() => setLoading(false));
  }, [cuisine, q]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const restaurant of restaurants) {
      const id = placeCategory(restaurant);
      map[id] = (map[id] ?? 0) + 1;
    }
    return map;
  }, [restaurants]);

  const categorized = useMemo(
    () => (category === "all" ? restaurants : restaurants.filter((restaurant) => placeCategory(restaurant) === category)),
    [restaurants, category],
  );

  const filteredByBounds = useMemo(() => {
    if (!bounds) return categorized;
    return categorized.filter(r => 
      r.longitude >= bounds.w && r.longitude <= bounds.e &&
      r.latitude >= bounds.s && r.latitude <= bounds.n
    );
  }, [categorized, bounds]);

  const boundsKey = bounds ? `${bounds.w.toFixed(3)}:${bounds.s.toFixed(3)}` : "all";
  const pager = usePager(filteredByBounds.length, `${category}:${boundsKey}`);
  const paginated = filteredByBounds.slice(pager.start, pager.end);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="discover-q">
          Search restaurants
        </label>
        <input
          id="discover-q"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Name, neighbourhood, dish"
          className="flex-1 rounded-full border border-line bg-white px-4 py-3"
        />
        <select
          aria-label="Cuisine"
          value={cuisine}
          onChange={(event) => setCuisine(event.target.value)}
          className="rounded-full border border-line bg-white px-4 py-3"
        >
          <option value="">All cuisines</option>
          {CUISINES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="mt-4 text-sm text-coral">{error}</p> : null}
      <div className="map-wash relative mt-5 h-96 overflow-hidden rounded-[28px] border border-line">
        <Map
          initialViewState={{ longitude: 11.582, latitude: 48.1351, zoom: 12 }}
          mapStyle={resolvedTheme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
          mapboxAccessToken={MAPBOX_TOKEN}
          onLoad={(e) => {
            const b = e.target.getBounds();
            if (b) setBounds({ w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth() });
          }}
          onMoveEnd={(e) => {
            const b = e.target.getBounds();
            if (b) setBounds({ w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth() });
          }}
        >
          <NavigationControl position="top-right" />
          {categorized.map((restaurant) => (
            <Marker key={restaurant.id} longitude={restaurant.longitude} latitude={restaurant.latitude} anchor="bottom">
              <Link href={`/app/restaurants/${restaurant.id}`} title={restaurant.name}>
                <div className="relative h-5 w-5 rounded-full border-2 border-white bg-coral shadow-md transition-transform hover:scale-125" />
              </Link>
            </Marker>
          ))}
        </Map>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <CategoryTabs value={category} onChange={setCategory} counts={categoryCounts} total={restaurants.length} />
        {loading ? <Spinner size="sm" color="coral" label="Updating list..." /> : null}
      </div>
      <PageControls pager={pager} />

      {loading && restaurants.length === 0 ? (
        <ListLoader label="Discovering restaurants..." count={4} />
      ) : !loading && filteredByBounds.length === 0 ? (
        <p className="mt-6 text-muted">No places match that filter in the current map view.</p>
      ) : null}
      
      <ul className="mt-4 grid gap-3">
        {paginated.map((restaurant) => (
          <li key={restaurant.id}>
            <Link href={`/app/restaurants/${restaurant.id}`} className="flex items-center justify-between rounded-3xl bg-white px-4 py-3 shadow-sm hover:shadow-md transition-shadow">
              <span className="flex items-center gap-4">
                {restaurant.photos && restaurant.photos[0] && (
                  <img 
                    src={restaurant.photos[0].url} 
                    alt={restaurant.photos[0].alt || restaurant.name} 
                    className="h-14 w-14 rounded-2xl object-cover shrink-0" 
                  />
                )}
                <span>
                  <span className="block font-medium">{restaurant.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <CategoryBadge category={placeCategory(restaurant)} />
                    <span className="text-sm text-muted">{restaurant.address}</span>
                  </span>
                  <WebsiteLine href={restaurant.website} />
                  <span className="text-sm text-muted block mt-0.5">
                    {location ? `${getDistance(location.latitude, location.longitude, restaurant.latitude, restaurant.longitude).toFixed(1)} km · ` : ""}
                    {restaurant.neighborhood} · {priceLabel(restaurant.priceLevel)} · {restaurant.cuisines.join(", ")}
                  </span>
                  <PlaceFacts place={restaurant} compact />
                </span>
              </span>
              <span className="text-sm text-muted shrink-0 ml-4">{restaurant.reviewCount ? restaurant.rating : "New"}</span>
            </Link>
          </li>
        ))}
      </ul>

      {pager.pages > 1 ? <PageControls pager={pager} /> : null}
    </div>
  );
}

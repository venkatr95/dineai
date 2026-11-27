import type { MetadataRoute } from "next";
import { CITIES } from "@dineai/config";
import { getSeedRestaurants } from "@dineai/catalog";
import { appUrl } from "@/server/env";
import { getStore } from "@/server/store";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const staticRoutes = ["", "/pricing", "/privacy", "/terms", "/cookies", "/cities", "/login", "/signup"].map((path) => ({
    url: `${base}${path || "/"}`,
  }));
  let restaurants = getSeedRestaurants();
  try {
    restaurants = await getStore().listRestaurants();
  } catch {
    restaurants = getSeedRestaurants();
  }
  const cities = CITIES.map((city) => ({ url: `${base}/cities/${city.slug}` }));
  const houses = restaurants
    .filter((restaurant) => restaurant.published)
    .map((restaurant) => {
      const city = CITIES.find((item) => item.name === restaurant.city);
      if (!city) return null;
      return { url: `${base}/cities/${city.slug}/${restaurant.slug}` };
    })
    .filter((item): item is { url: string } => Boolean(item));
  return [...staticRoutes, ...cities, ...houses];
}

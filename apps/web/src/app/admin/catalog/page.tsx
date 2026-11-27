import Link from "next/link";
import { PLACE_CATEGORIES, placeCategory } from "@dineai/config";
import { CategoryBadge } from "@/components/category-badge";
import { PublishRestaurantButton } from "@/components/admin-controls";
import { searchRestaurantsAdmin } from "@/server/services/ops";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Catalog" };

const PAGE_SIZES = [10, 20, 30, 50, 100];

function catalogHref(query: { q: string; city: string; published: string; category: string; per: number; page?: number }) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.city) params.set("city", query.city);
  if (query.published) params.set("published", query.published);
  if (query.category) params.set("category", query.category);
  if (query.per !== 10) params.set("per", String(query.per));
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text ? `/admin/catalog?${text}` : "/admin/catalog";
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; published?: string; category?: string; per?: string; page?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const city = params.city?.trim() ?? "";
  const published = params.published === "true" || params.published === "false" ? params.published : "";
  const category = params.category?.trim() ?? "";
  const per = PAGE_SIZES.includes(Number(params.per)) ? Number(params.per) : 10;
  const page = Math.max(1, Number(params.page) || 1);
  const result = await searchRestaurantsAdmin(getStore(), {
    q: q || undefined,
    city: city || undefined,
    published: published === "true" ? true : published === "false" ? false : undefined,
    category: category || undefined,
    limit: per,
    offset: (page - 1) * per,
  });
  const pages = Math.max(1, Math.ceil(result.total / per));
  const current = Math.min(page, pages);
  const start = result.total === 0 ? 0 : (current - 1) * per + 1;
  const end = Math.min(result.total, current * per);
  const query = { q, city, published, category, per };
  const tabClass = (selected: boolean) =>
    `shrink-0 rounded-full px-3 py-2 text-sm ${selected ? "bg-plum text-white" : "border border-line bg-white text-plum"}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="serif text-5xl text-plum">Catalog</h1>
          <p className="mt-3 max-w-2xl text-sm text-muted">
            Search by name, city, neighborhood, or slug. Place type is a tab. Each page lists {per} houses.
          </p>
        </div>
        <Link href="/admin/catalog/new" className="rounded-full bg-coral px-5 py-3 text-sm text-white">
          Add restaurant
        </Link>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Place type">
        <Link href={catalogHref({ ...query, category: "", page: 1 })} className={tabClass(category === "")} role="tab" aria-selected={category === ""}>
          All
        </Link>
        {PLACE_CATEGORIES.map((item) => (
          <Link
            key={item.id}
            href={catalogHref({ ...query, category: item.id, page: 1 })}
            className={tabClass(category === item.id)}
            role="tab"
            aria-selected={category === item.id}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        {category ? <input type="hidden" name="category" value={category} /> : null}
        {per !== 10 ? <input type="hidden" name="per" value={per} /> : null}
        <label className="text-sm">
          Search
          <input name="q" defaultValue={q} placeholder="Name, neighborhood, or slug" className="mt-1 block w-64 rounded-2xl border border-line bg-white px-3 py-2" />
        </label>
        <label className="text-sm">
          City
          <input name="city" defaultValue={city} placeholder="Munich" className="mt-1 block w-40 rounded-2xl border border-line bg-white px-3 py-2" />
        </label>
        <label className="text-sm">
          Status
          <select name="published" defaultValue={published} className="mt-1 block rounded-2xl border border-line bg-white px-3 py-2">
            <option value="">Any</option>
            <option value="true">Published</option>
            <option value="false">Hidden</option>
          </select>
        </label>
        <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="submit">
          Search
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted">{result.total === 0 ? "No places match." : `Showing ${start}–${end} of ${result.total}.`}</p>
        {result.total > 10 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">Per page</span>
            {PAGE_SIZES.map((size) => (
              <Link key={size} href={catalogHref({ ...query, per: size, page: 1 })} className={tabClass(per === size)}>
                {size}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <ul className="divide-y divide-line rounded-[28px] bg-white">
        {result.rows.length === 0 ? <li className="px-4 py-6 text-sm text-muted">Nothing on this page. Try another search, or add a restaurant.</li> : null}
        {result.rows.map((restaurant) => (
          <li key={restaurant.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p className="text-plum">{restaurant.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                <CategoryBadge category={placeCategory(restaurant)} />
                <span>
                {restaurant.city}
                {restaurant.neighborhood ? ` · ${restaurant.neighborhood}` : ""} · {restaurant.published ? "published" : "hidden"} · {restaurant.dataSource} · {restaurant.reviewCount} reviews · {restaurant.menuHighlights.length} menu lines
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <PublishRestaurantButton id={restaurant.id} published={restaurant.published} />
              <Link href={`/admin/catalog/${restaurant.id}`} className="text-coral underline">
                Edit
              </Link>
            </div>
          </li>
        ))}
      </ul>

      {result.total > 10 ? (
        <div className="flex items-center gap-4 text-sm">
          {current > 1 ? (
            <Link href={catalogHref({ ...query, page: current - 1 })} className="text-plum underline">
              Previous
            </Link>
          ) : (
            <span className="text-muted">Previous</span>
          )}
          <span className="text-muted">
            Page {current} of {pages}
          </span>
          {current < pages ? (
            <Link href={catalogHref({ ...query, page: current + 1 })} className="text-plum underline">
              Next
            </Link>
          ) : (
            <span className="text-muted">Next</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

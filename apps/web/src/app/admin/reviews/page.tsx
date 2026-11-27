import Link from "next/link";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reviews" };

export default async function AdminReviewsPage() {
  const store = getStore();
  const all = await store.listReviews();
  const reviews = all.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const restaurants = await store.listRestaurants({ ids: [...new Set(reviews.map((review) => review.restaurantId))] });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));

  return (
    <>
      <h1 className="serif text-5xl text-plum">Reviews</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Open a house to edit or delete a note. A new note is attributed to the signed-in admin. Guest notes keep their original author.
      </p>
      {all.length >= 1000 ? (
        <p className="mt-3 text-sm text-muted">This list is the latest of the first 1,000 reviews the catalog returned.</p>
      ) : null}
      {reviews.length === 0 ? <p className="mt-8 text-sm text-muted">No reviews yet.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {reviews.map((review) => (
          <li key={review.id} className="rounded-[28px] bg-white p-4 text-sm">
            <p className="text-plum">
              {review.rating} / 5 · {names.get(review.restaurantId) ?? "Restaurant removed"}
            </p>
            <p className="mt-2">{review.body}</p>
            <p className="mt-2 text-xs text-muted">
              {review.createdAt.slice(0, 10)} · {review.userId}
            </p>
            <Link href={`/admin/catalog/${review.restaurantId}`} className="mt-2 inline-block text-coral underline">
              Edit on the restaurant
            </Link>
          </li>
        ))}
      </PagedList>
    </>
  );
}

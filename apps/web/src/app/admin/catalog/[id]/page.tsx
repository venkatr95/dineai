import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteRestaurantButton } from "@/components/admin-controls";
import { RestaurantEditor } from "@/components/restaurant-editor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit restaurant" };

export default async function EditRestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const restaurant = await store.getRestaurant(id);
  if (!restaurant) notFound();
  const [reviews, contact] = await Promise.all([store.listReviews(restaurant.id), store.getRestaurantContact(restaurant.id)]);

  return (
    <div className="space-y-8">
      <Link href="/admin/catalog" className="text-sm text-muted underline">
        Back to catalog
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="serif text-5xl text-plum">{restaurant.name}</h1>
          <p className="mt-2 text-sm text-muted">
            {restaurant.city} · {restaurant.published ? "Published" : "Hidden"} · {restaurant.reviewCount} reviews · {restaurant.rating.toFixed(1)} · {restaurant.dataSource}
          </p>
        </div>
        <DeleteRestaurantButton id={restaurant.id} name={restaurant.name} />
      </div>
      <RestaurantEditor restaurant={restaurant} contact={contact} reviews={reviews} />
    </div>
  );
}

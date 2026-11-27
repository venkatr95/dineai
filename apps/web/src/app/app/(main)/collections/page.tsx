import { redirect } from "next/navigation";
import { CollectionForm } from "@/components/commerce-forms";
import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const store = getStore();
  const collections = await store.listCollections({ ownerId: actor.id });
  const restaurants = await store.listRestaurants({
    ids: [...new Set(collections.flatMap((collection) => collection.restaurantIds))],
  });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));
  return (
    <>
      <h1 className="serif text-5xl text-plum">Collections</h1>
      <p className="mt-2 text-sm text-muted">Private lists stay on your account. A public list shows your name as the owner.</p>
      <CollectionForm />
      {collections.length === 0 ? <p className="mt-6 text-sm text-muted">No collections yet.</p> : null}
      <PagedList listClassName="mt-4 space-y-4">
        {collections.map((collection) => (
          <li key={collection.id} className="rounded-[28px] bg-white p-4">
            <p className="serif text-2xl text-plum">{collection.title}</p>
            <p className="text-xs uppercase tracking-wide text-muted">{collection.visibility} · you</p>
            <ul className="mt-2 text-sm">
              {collection.restaurantIds.length === 0 ? <li className="text-muted">Empty</li> : null}
              {collection.restaurantIds.map((id) => (
                <li key={id}>{names.get(id) ?? id}</li>
              ))}
            </ul>
          </li>
        ))}
      </PagedList>
    </>
  );
}

import Link from "next/link";
import { StaffInvite } from "@/components/commerce-forms";
import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { accessibleRestaurants } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const actor = await getActor();
  if (!actor) return null;
  const store = getStore();
  const restaurants = await accessibleRestaurants(store, actor, "manager");
  const ids = new Set(restaurants.map((restaurant) => restaurant.id));
  const staff = (await store.listStaff()).filter((row) => ids.has(row.restaurantId));
  const users = await store.listUsers();
  const emails = new Map(users.map((user) => [user.id, user.email]));
  return (
    <>
      <Link href="/partner" className="text-sm text-muted">Desk</Link>
      <h1 className="serif mt-2 text-5xl text-plum">Staff</h1>
      <p className="mt-2 text-sm text-muted">Staff can redeem. Managers can edit offers. Access is limited to the restaurants listed here.</p>
      {restaurants.map((restaurant) => (
        <section key={restaurant.id} className="mt-6">
          <h2 className="serif text-2xl text-plum">{restaurant.name}</h2>
          <StaffInvite restaurantId={restaurant.id} />
        </section>
      ))}
      {staff.length === 0 ? <p className="mt-6 text-sm text-muted">No extra staff yet.</p> : null}
      <PagedList listClassName="mt-6 divide-y divide-line rounded-[28px] bg-white">
        {staff.map((row) => (
          <li key={row.id} className="px-4 py-3 text-sm">
            {emails.get(row.userId) ?? row.userId} · {row.role} · {row.active ? "active" : "inactive"}
          </li>
        ))}
      </PagedList>
    </>
  );
}

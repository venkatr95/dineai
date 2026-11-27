import Link from "next/link";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contacts" };

export default async function AdminContactsPage() {
  const store = getStore();
  const all = await store.listRestaurantContacts();
  const contacts = all.slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const restaurants = await store.listRestaurants({ ids: contacts.map((contact) => contact.restaurantId) });
  const names = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant.name]));

  return (
    <>
      <h1 className="serif text-5xl text-plum">Reservation contacts</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Phone, WhatsApp, and email here are what the reservation assistant may offer. A verified contact is still a handoff. DineAI does not mark a request sent unless a provider confirms delivery.
      </p>
      {all.length >= 1000 ? <p className="mt-3 text-sm text-muted">This list is the first 1,000 contacts the catalog returned, ten at a time.</p> : null}
      {contacts.length === 0 ? <p className="mt-8 text-sm text-muted">No reservation contacts yet. Add them on a restaurant.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {contacts.map((contact) => {
          const channels = [
            contact.phoneAvailable && contact.phone ? `Phone ${contact.phone}` : null,
            contact.whatsappAvailable && contact.whatsappNumber ? `WhatsApp ${contact.whatsappNumber}` : null,
            contact.emailAvailable && contact.email ? `Email ${contact.email}` : null,
            contact.bookingAvailable ? "Direct booking" : null,
          ].filter(Boolean);
          return (
            <li key={contact.restaurantId} className="rounded-[28px] bg-white p-4 text-sm">
              <p className="text-plum">{names.get(contact.restaurantId) ?? contact.restaurantId}</p>
              <p className="mt-1 text-muted">{channels.length ? channels.join(" · ") : "No channel is marked available."}</p>
              <p className="mt-1 text-xs text-muted">
                {contact.contactSource} · {contact.verifiedAt ? `verified ${contact.verifiedAt.slice(0, 10)}` : "not verified"}
              </p>
              <Link href={`/admin/catalog/${contact.restaurantId}`} className="mt-2 inline-block text-coral underline">
                Edit contact
              </Link>
            </li>
          );
        })}
      </PagedList>
    </>
  );
}

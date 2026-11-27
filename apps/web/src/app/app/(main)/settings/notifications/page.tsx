import { redirect } from "next/navigation";
import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const notes = await getStore().listNotifications(actor.id);
  if (notes.some((note) => !note.read)) await getStore().markNotificationsRead(actor.id);
  return (
    <>
      <h1 className="serif text-5xl text-plum">Notifications</h1>
      {notes.length === 0 ? <p className="mt-4 text-muted">Booking confirmations and reminders show up here.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {notes.map((note) => (
          <li key={note.id} className="rounded-3xl bg-white p-4">
            <p className="font-medium">{note.title}</p>
            <p className="text-sm text-muted">{note.body}</p>
          </li>
        ))}
      </PagedList>
    </>
  );
}

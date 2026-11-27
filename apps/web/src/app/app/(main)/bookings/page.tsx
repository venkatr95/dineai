import Link from "next/link";
import { redirect } from "next/navigation";
import { formatLongDate } from "@dineai/utils";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

import { BookingsList } from "@/components/bookings-list";

export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const bookings = (await getStore().listBookings({ userId: actor.id })).sort((a, b) =>
    b.reservationAt.localeCompare(a.reservationAt),
  );
  const now = new Date();
  const twoYearsAgo = new Date();
  twoYearsAgo.setFullYear(now.getFullYear() - 2);

  const activeBookings = bookings.filter((b) => new Date(b.date) >= twoYearsAgo);
  const archivedBookings = bookings.filter((b) => new Date(b.date) < twoYearsAgo);

  const grouped: Record<string, Record<string, Record<string, typeof bookings>>> = {};
  for (const b of activeBookings) {
    const parts = b.date.split("-");
    const y = parts[0] ?? "unknown";
    const m = parts[1] ?? "unknown";
    const d = parts[2] ?? "unknown";
    if (!grouped[y]) grouped[y] = {};
    if (!grouped[y][m]) grouped[y][m] = {};
    if (!grouped[y][m][d]) grouped[y][m][d] = [];
    grouped[y][m][d].push(b);
  }

  return (
    <>
      <h1 className="serif text-5xl text-plum mb-6">Bookings</h1>
      {bookings.length === 0 && <p className="text-muted mb-6">When you reserve, the confirmation lives here.</p>}
      
      <BookingsList grouped={grouped} archived={archivedBookings} />
    </>
  );
}

import { formatLongDate } from "@dineai/utils";
import { CancelBookingButton } from "@/components/admin-controls";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "All bookings" };

export default async function AdminBookingsPage() {
  const bookings = (await getStore().listBookings()).sort((a, b) => (a.reservationAt < b.reservationAt ? 1 : -1));
  return (
    <>
      <h1 className="serif text-5xl text-plum">Bookings</h1>
      {bookings.length === 0 ? <p className="mt-8 text-sm text-muted">No reservations yet.</p> : null}
      <PagedList listClassName="mt-4 divide-y divide-line rounded-[28px] bg-white">
        {bookings.map((booking) => (
          <li key={booking.id} className="px-4 py-3 text-sm">
            <p className="text-plum">
              {booking.referenceCode} · {booking.restaurantName}
            </p>
            <p className="text-muted">
              {formatLongDate(booking.date)} {booking.time} · party {booking.partySize} · {booking.status}
              {booking.bookingType === "deal" ? " · deal" : ""}
            </p>
            {booking.status !== "cancelled" ? <CancelBookingButton id={booking.id} /> : null}
          </li>
        ))}
      </PagedList>
    </>
  );
}

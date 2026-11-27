import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatLongDate } from "@dineai/utils";
import { CancelBooking } from "@/components/cancel-booking";
import { UpdateBooking } from "@/components/update-booking";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const { id } = await params;
  const booking = await getStore().getBooking(id);
  if (!booking || booking.userId !== actor.id) notFound();
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-coral">{booking.referenceCode}</p>
      <h1 className="serif mt-2 text-5xl text-plum">{booking.restaurantName}</h1>
      <p className="mt-3 text-lg">
        {formatLongDate(booking.date)} at {booking.time}, party of {booking.partySize}.
      </p>
      <p className="mt-2 text-sm text-muted">Status: {booking.status}</p>
      <p className="mt-2 text-sm text-muted">{booking.bookingType === "deal" ? "Dining-deal visit" : "Table booking"}</p>
      {booking.termsSnapshot ? <p className="mt-3 text-sm">{booking.termsSnapshot}</p> : null}
      {booking.bookingType === "deal" && booking.status === "confirmed" ? (
        <p className="mt-3 rounded-3xl bg-peach px-4 py-3 text-sm">
          Show reference {booking.referenceCode} to staff on {booking.date}. This screen does not redeem the offer.
        </p>
      ) : null}
      {booking.notes ? <p className="mt-2 text-sm">Note: {booking.notes}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        <a className="rounded-full bg-plum px-4 py-2 text-white" href={`/api/bookings/${booking.id}/calendar`}>
          Add to calendar
        </a>
        <Link className="rounded-full border border-line px-4 py-2" href={`/app/restaurants/${booking.restaurantId}`}>
          Restaurant
        </Link>
      </div>
      {booking.status === "confirmed" ? (
        <>
          <UpdateBooking id={booking.id} currentTime={booking.time} />
          <CancelBooking id={booking.id} />
        </>
      ) : null}
    </>
  );
}

import { redirect } from "next/navigation";
import { getActor } from "@/server/actor";
import { ReservationInbox } from "@/components/reservation-assistant";

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");

  return (
    <>
      <h1 className="serif text-5xl text-plum">Reservations</h1>
      <p className="mt-2 text-sm text-muted">
        WhatsApp and email requests you&apos;ve sent to restaurants.
      </p>
      <div className="mt-6">
        <ReservationInbox />
      </div>
    </>
  );
}

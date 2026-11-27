import { redirect } from "next/navigation";
import Link from "next/link";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";
import { ContactPrefsForm } from "@/components/contact-prefs-form";

export const dynamic = "force-dynamic";

export default async function ReservationSettingsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const store = getStore();
  const prefs = await store.getContactPreferences(actor.id);

  return (
    <>
      <div className="flex items-center gap-3">
        <Link href="/app/settings" className="text-sm text-muted hover:text-plum">
          ← Settings
        </Link>
      </div>
      <h1 className="serif mt-4 text-5xl text-plum">Reservation identity</h1>
      <p className="mt-2 text-sm text-muted">
        Your name, email, and phone are what the restaurant sees. Mail, WhatsApp, and the phone call
        leave from your own apps. DineAI is not the sender.
      </p>
      <div className="mt-6">
        <ContactPrefsForm
          initial={
            prefs
              ? {
                  reservationName: prefs.reservationName,
                  reservationEmail: prefs.reservationEmail,
                  reservationPhone: prefs.reservationPhone,
                  defaultPartySize: prefs.defaultPartySize,
                  defaultSpecialRequests: prefs.defaultSpecialRequests,
                }
              : null
          }
        />
      </div>
      <div className="mt-6 rounded-3xl bg-white p-5">
        <h2 className="serif text-2xl text-plum">Data &amp; privacy</h2>
        <p className="mt-2 text-sm text-muted">
          Reservation messages are logged for status tracking only. Message content is never shared
          with third parties. You can delete all reservation history from the{" "}
          <Link href="/app/settings/privacy" className="underline">
            Privacy
          </Link>{" "}
          page.
        </p>
      </div>
    </>
  );
}

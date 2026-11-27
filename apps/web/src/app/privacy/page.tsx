import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <PublicShell>
      <h1 className="serif text-5xl text-plum">Privacy</h1>
      <div className="mt-6 space-y-4 rounded-[28px] border border-line bg-white p-6 text-sm leading-6 text-ink">
        <p>
          DineAI stores the account you create, the taste profile you set, the searches you run, the restaurants you save,
          and the reservations you make. That data is used to rank restaurants for you and to send booking confirmations and
          reminders you opted into.
        </p>
        <p>
          Match scores are personal. They are not sold as a public quality rating, and they are not shared with other guests
          as a score about you.
        </p>
        <p>
          You can download a JSON copy of your account from Settings, and you can delete the account. Deletion removes your
          profile, preferences, searches, bookings, reviews, and notifications from the application database. Payment records
          held by Stripe follow Stripe&apos;s retention rules.
        </p>
        <p>
          Location is read only when you allow it, and only to measure distance for that search. Marketing email is sent only
          after you tick the consent box. Cookie consent is stored locally and recorded as a consent event.
        </p>
        <p>
          The launch operator is the DineAI account that runs this deployment. Contact the address in your booking emails to
          exercise access, correction, or deletion rights if you cannot sign in.
        </p>
      </div>
    </PublicShell>
  );
}

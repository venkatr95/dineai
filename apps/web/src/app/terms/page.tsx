import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <PublicShell>
      <h1 className="serif text-5xl text-plum">Terms</h1>
      <div className="mt-6 space-y-4 rounded-[28px] border border-line bg-white p-6 text-sm leading-6 text-ink">
        <p>
          DineAI is a dining concierge. A confirmed reservation is an agreement between you and the restaurant. The catalog
          shipped with a fresh install is a set of original houses used to run the product until a licensed feed is connected.
        </p>
        <p>
          AI Match is a personal fit score. It is not a health inspection, a critic&apos;s score, or a promise that you will
          like the room. Explanations only use attributes stored on the restaurant and the reasons produced by the ranking.
        </p>
        <p>
          <strong>Booking Rules:</strong> Users are only permitted to hold one active booking per restaurant per calendar day. Attempting to book multiple timeslots for the same day is prohibited. You may adjust the time of your reservation up to 3 hours prior to your scheduled arrival, subject to table availability.
        </p>
        <p>
          <strong>Cancellations & Penalties:</strong> You can cancel a confirmed DineAI reservation up to 3 hours before the table without penalty. Cancellations made within 3 hours of the reservation start time are subject to a late cancellation fee of 1 EUR. Later changes or no-shows are between you and the restaurant. External booking links leave this product and follow that provider&apos;s rules.
        </p>
        <p>
          DineAI Plus is billed monthly through Stripe when you subscribe. You can cancel from the billing portal. Referral
          credit applies only when a coupon is configured for this deployment.
        </p>
        <p>Do not use the service to harass restaurants, scrape the catalog for resale, or create accounts for other people.</p>
      </div>
    </PublicShell>
  );
}

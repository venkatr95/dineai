import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "FAQ" };

export default function FaqPage() {
  return (
    <PublicShell>
      <h1 className="serif text-5xl text-plum mb-8">Frequently Asked Questions</h1>
      
      <div className="space-y-6 text-sm leading-6 text-ink">
        <article className="rounded-[28px] border border-line bg-white p-5">
          <h2 className="text-xl font-semibold text-plum mb-2">Can I make multiple bookings in one day?</h2>
          <p>
            No. To ensure fair access to tables for everyone, you are only permitted to hold one active booking per restaurant per day. You cannot reserve two different timeslots for the same day.
          </p>
        </article>

        <article className="rounded-[28px] border border-line bg-white p-5">
          <h2 className="text-xl font-semibold text-plum mb-2">Can I change the time of my reservation?</h2>
          <p>
            Yes! You can adjust the time of your reservation without penalty directly through the app up to 3 hours prior to your scheduled arrival, subject to table availability.
          </p>
        </article>

        <article className="rounded-[28px] border border-line bg-white p-5">
          <h2 className="text-xl font-semibold text-plum mb-2">What happens if I need to cancel at the last minute?</h2>
          <p>
            You can cancel a confirmed DineAI reservation without penalty up to 3 hours before the table. Cancellations made within 3 hours of the reservation start time are considered "late cancellations" and are subject to a fee of 1 EUR.
          </p>
        </article>

        <article className="rounded-[28px] border border-line bg-white p-5">
          <h2 className="text-xl font-semibold text-plum mb-2">Is there a maximum party size?</h2>
          <p>
            The standard maximum party size is 20 guests. If you need to book a larger event, please contact the restaurant directly.
          </p>
        </article>

        <article className="rounded-[28px] border border-line bg-white p-5">
          <h2 className="text-xl font-semibold text-plum mb-2">What is DineAI Plus?</h2>
          <p>
            DineAI Plus is our premium tier that grants you advanced access, customized taste profiling, and concierge-level service. It is billed monthly through Stripe.
          </p>
        </article>
      </div>
    </PublicShell>
  );
}

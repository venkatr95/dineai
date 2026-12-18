import { NextBookingCard, VisitPrompt } from "@/components/platform";
import { SearchExperience } from "@/components/search-experience";

export default async function ConciergePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return (
    <>
      <p className="text-sm uppercase tracking-[0.18em] text-coral">Concierge</p>
      <h1 className="serif mt-2 text-5xl text-plum sm:text-6xl">Where do you want to eat?</h1>
      <p className="mt-3 max-w-xl text-muted">Tell me what kind of experience you&apos;re looking for.</p>
      <NextBookingCard />
      <VisitPrompt />
      <div className="mt-6">
        <SearchExperience initialQuery={q ?? ""} />
      </div>
    </>
  );
}

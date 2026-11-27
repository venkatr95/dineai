import { DiscoverBoard } from "@/components/discover-board";

export default function DiscoverPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Discover Munich</h1>
      <p className="mt-2 text-muted">Browse the launch catalog. The concierge is still the faster way in.</p>
      <div className="mt-6">
        <DiscoverBoard />
      </div>
    </>
  );
}

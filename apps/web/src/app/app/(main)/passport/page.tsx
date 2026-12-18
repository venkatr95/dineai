import { PassportCard } from "@/components/platform";

export default function PassportPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Food passport</h1>
      <p className="mt-2 max-w-xl text-muted">Cuisines, neighbourhoods, streaks, and loyalty points from tables you actually held.</p>
      <div className="mt-6">
        <PassportCard />
      </div>
    </>
  );
}

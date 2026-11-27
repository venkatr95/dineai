import { TravelForm } from "@/components/settings-forms";

export default function TravelPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Travel planner</h1>
      <p className="mt-2 max-w-xl text-muted">
        One dinner a night in Munich, varied so you do not repeat the same kitchen. Other cities are on the waitlist.
      </p>
      <div className="mt-6">
        <TravelForm />
      </div>
    </>
  );
}

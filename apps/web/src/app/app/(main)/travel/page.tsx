import { TravelForm } from "@/components/settings-forms";

export default function TravelPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Travel planner</h1>
      <p className="mt-2 max-w-xl text-muted">
        Breakfast, lunch, and dinner for each day. Name more than one city and the days rotate through them. A city with no houses yet is left blank.
      </p>
      <div className="mt-6">
        <TravelForm />
      </div>
    </>
  );
}

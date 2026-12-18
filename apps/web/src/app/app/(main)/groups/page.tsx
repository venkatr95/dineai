import { GroupDesk } from "@/components/platform";

export default function GroupsPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Group dining</h1>
      <p className="mt-2 max-w-xl text-muted">
        Share one invite. DineAI blends dietary needs, budgets, neighbourhoods, and taste, then everyone votes.
      </p>
      <div className="mt-6">
        <GroupDesk />
      </div>
    </>
  );
}

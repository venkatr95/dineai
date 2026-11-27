import { redirect } from "next/navigation";
import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { loyaltySummary } from "@/server/services/commerce";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function LoyaltyPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const summary = await loyaltySummary(getStore(), actor.id);
  return (
    <>
      <h1 className="serif text-5xl text-plum">Loyalty</h1>
      <p className="mt-2 text-sm text-muted">Plus members earn 25 points when staff redeem a member offer. A reversal subtracts those points. Other activity earns nothing.</p>
      <p className="serif mt-6 text-4xl text-plum">{summary.points} points</p>
      {summary.entries.length === 0 ? <p className="mt-6 text-sm text-muted">No points yet.</p> : null}
      <PagedList listClassName="mt-6 divide-y divide-line rounded-[28px] bg-white">
        {summary.entries.map((entry) => (
          <li key={entry.id} className="px-4 py-3 text-sm">
            <span className="text-plum">{entry.points > 0 ? `+${entry.points}` : entry.points}</span> · {entry.rule}
            {entry.note ? <span className="block text-muted">{entry.note}</span> : null}
          </li>
        ))}
      </PagedList>
    </>
  );
}

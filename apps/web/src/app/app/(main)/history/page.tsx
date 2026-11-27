import { PagedList } from "@/components/list-pager";
import { getActor } from "@/server/actor";
import { history } from "@/server/services/concierge";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const searches = await history(getStore(), await getActor());
  return (
    <>
      <h1 className="serif text-5xl text-plum">History</h1>
      {searches.length === 0 ? <p className="mt-4 text-muted">Your searches will gather here.</p> : null}
      <PagedList listClassName="mt-4 space-y-5">
        {searches.map((search) => (
          <li key={search.id} className="rounded-3xl bg-white p-4">
            <p className="text-xs text-muted">{new Date(search.createdAt).toLocaleString("en-GB")}</p>
            <p className="mt-1 font-medium">{search.query}</p>
            <ul className="mt-2 text-sm text-muted">
              {search.recommendations.map((row) => (
                <li key={row.id}>
                  {row.position}. {row.restaurantName} · {row.matchScore}%
                </li>
              ))}
            </ul>
          </li>
        ))}
      </PagedList>
    </>
  );
}

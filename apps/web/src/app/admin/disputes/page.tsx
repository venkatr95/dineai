import { ResolveDisputeButton } from "@/components/commerce-forms";
import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Disputes" };

export default async function AdminDisputesPage() {
  const disputes = await getStore().listDisputes();
  return (
    <>
      <h1 className="serif text-5xl text-plum">Disputes</h1>
      {disputes.length === 0 ? <p className="mt-6 text-sm text-muted">No disputes.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {disputes.map((dispute) => (
          <li key={dispute.id} className="rounded-[28px] bg-white p-4 text-sm">
            <p className="text-xs uppercase tracking-wide text-muted">{dispute.kind} · {dispute.status}</p>
            <p className="mt-2">{dispute.reason}</p>
            {dispute.resolution ? <p className="mt-2 text-muted">{dispute.resolution}</p> : null}
            {dispute.status === "open" ? <ResolveDisputeButton id={dispute.id} /> : null}
          </li>
        ))}
      </PagedList>
    </>
  );
}

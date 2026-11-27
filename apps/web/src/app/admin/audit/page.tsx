import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit" };

export default async function AuditPage() {
  const audit = (await getStore().listAudit()).slice().reverse();
  return (
    <>
      <h1 className="serif text-5xl text-plum">Audit</h1>
      {audit.length === 0 ? <p className="mt-8 text-sm text-muted">No admin actions yet.</p> : null}
      <PagedList listClassName="mt-4 space-y-2 text-sm">
        {audit.map((entry) => (
          <li key={entry.id} className="rounded-2xl bg-white px-4 py-3">
            <p className="text-plum">{entry.action}</p>
            <p className="text-muted">
              {entry.target} · {entry.createdAt}
            </p>
          </li>
        ))}
      </PagedList>
    </>
  );
}

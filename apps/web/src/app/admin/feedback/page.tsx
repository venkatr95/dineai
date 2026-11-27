import { PagedList } from "@/components/list-pager";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback" };

export default async function FeedbackPage() {
  const feedback = (await getStore().listFeedback()).slice().reverse();
  return (
    <>
      <h1 className="serif text-5xl text-plum">Was this useful?</h1>
      {feedback.length === 0 ? <p className="mt-8 text-sm text-muted">No answers yet.</p> : null}
      <PagedList listClassName="mt-4 space-y-3">
        {feedback.map((item) => (
          <li key={item.id} className="rounded-2xl bg-white px-4 py-3 text-sm">
            <p className="text-plum">{item.useful ? "Useful" : "Not useful"}</p>
            <p className="text-muted">{item.reason || "No note."}</p>
          </li>
        ))}
      </PagedList>
    </>
  );
}

import { redirect } from "next/navigation";
import { BillingPanel } from "@/components/settings-forms";
import { getActor } from "@/server/actor";
import { dataMode } from "@/server/env";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const user = await getStore().getUser(actor.id);
  const { status } = await searchParams;
  return (
    <>
      <h1 className="serif text-5xl text-plum">Billing</h1>
      {status === "success" ? <p className="mt-3 text-sm">Stripe sent you back. Plus updates when the webhook arrives.</p> : null}
      <div className="mt-6">
        <BillingPanel plan={user?.plan ?? "free"} demo={dataMode() === "demo"} />
      </div>
    </>
  );
}

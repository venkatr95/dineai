import { redirect } from "next/navigation";
import { appUrl } from "@/server/env";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function ReferralsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const user = await getStore().getUser(actor.id);
  const referrals = await getStore().listReferrals(actor.id);
  const link = `${appUrl()}/signup?ref=${user?.referralCode ?? ""}`;
  return (
    <>
      <h1 className="serif text-5xl text-plum">Invite a friend</h1>
      <p className="mt-3 text-muted">You both receive a month of Plus credit when they join with your code.</p>
      <p className="mt-6 rounded-3xl bg-white p-5 font-mono text-sm">{link}</p>
      <p className="mt-3 text-sm">Credit months: {user?.plusCreditMonths ?? 0}</p>
      <p className="text-sm text-muted">Friends joined: {referrals.length}</p>
    </>
  );
}

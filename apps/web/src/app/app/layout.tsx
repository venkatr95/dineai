import { redirect } from "next/navigation";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function AuthedLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/app");
  const user = await getStore().getUser(actor.id);
  if (!user) redirect("/login");
  if (!user.emailVerified) redirect("/verify-email?pending=1");
  return children;
}

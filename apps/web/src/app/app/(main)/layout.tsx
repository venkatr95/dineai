import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  const user = actor ? await getStore().getUser(actor.id) : null;
  if (!user?.onboardingCompleted) redirect("/app/onboarding");
  return (
    <AppShell>
      <main id="main">{children}</main>
    </AppShell>
  );
}

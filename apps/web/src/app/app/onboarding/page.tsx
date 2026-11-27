import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { ThemeToggle } from "@/components/theme-toggle";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const user = await getStore().getUser(actor.id);
  if (!user) redirect("/login");
  if (user.onboardingCompleted) redirect("/app");
  return (
    <>
      <div className="mx-auto flex max-w-xl items-center justify-between px-5 pt-6">
        <p className="serif text-2xl text-plum">DineAI</p>
        <ThemeToggle />
      </div>
      <main id="main" className="px-5 py-8">
        <OnboardingWizard name={user.fullName} />
      </main>
    </>
  );
}

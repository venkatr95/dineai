import Link from "next/link";
import { redirect } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/partner");
  const staff = await getStore().listStaff({ userId: actor.id });
  if (actor.role !== "partner" && actor.role !== "admin" && !staff.some((row) => row.active)) redirect("/app");
  return (
    <div className="min-h-screen bg-ivory">
      <header className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/app" className="serif text-2xl text-plum">
            Restaurant desk
          </Link>
          <Link href="/partner/deals" className="text-sm text-ink">Offers</Link>
          <Link href="/partner/redeem" className="text-sm text-ink">Redeem</Link>
          <Link href="/partner/staff" className="text-sm text-ink">Staff</Link>
          <ThemeToggle className="ml-auto" />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-5 py-8">
        {children}
      </main>
    </div>
  );
}

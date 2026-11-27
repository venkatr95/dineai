import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/settings-forms";
import { ThemeToggle } from "@/components/theme-toggle";
import { getActor } from "@/server/actor";

export const dynamic = "force-dynamic";

const links = [
  ["/admin", "Overview"],
  ["/admin/users", "People"],
  ["/admin/catalog", "Catalog"],
  ["/admin/reviews", "Reviews"],
  ["/admin/contacts", "Contacts"],
  ["/admin/bookings", "Bookings"],
  ["/admin/deals", "Offers"],
  ["/admin/loyalty", "Loyalty"],
  ["/admin/disputes", "Disputes"],
  ["/admin/features", "Features"],
  ["/admin/feedback", "Feedback"],
  ["/admin/audit", "Audit"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/admin");
  if (actor.role !== "admin") redirect("/app");
  return (
    <div className="min-h-screen bg-ivory">
      <header className="border-b border-line bg-plum text-peach">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-4">
          <Link href="/app" className="serif text-2xl text-white">
            DineAI
          </Link>
          <nav className="flex flex-wrap gap-3 text-sm">
            {links.map(([href, label]) => (
              <Link key={href} href={href} className="rounded-full px-3 py-1 hover:bg-white/10">
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle className="!border-white/20 !bg-white/10 !text-white !shadow-none" />
            <SignOutButton className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white" label="Log out" />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-5 py-8">
        {children}
      </main>
    </div>
  );
}

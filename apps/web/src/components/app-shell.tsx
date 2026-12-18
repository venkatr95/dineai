import Link from "next/link";
import { dataMode } from "@/server/env";
import { getActor } from "@/server/actor";
import { getStore } from "@/server/store";

import { AppNavLink } from "@/components/app-nav";
import { LocationProvider } from "@/components/location-context";
import { LocationWidget } from "@/components/location-widget";
import { SignOutButton } from "@/components/settings-forms";
import { ThemeToggle } from "@/components/theme-toggle";

const links = [
  { href: "/app", label: "Home" },
  { href: "/app/discover", label: "Discover" },
  { href: "/app/deals", label: "Offers" },
  { href: "/app/saved", label: "Saved" },
  { href: "/app/membership", label: "Membership" },
  { href: "/app/loyalty", label: "Loyalty" },
  { href: "/app/collections", label: "Collections" },
  { href: "/app/profile", label: "Taste" },
  { href: "/app/history", label: "History" },
];

export async function AppShell({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  const user = actor ? await getStore().getUser(actor.id) : null;
  const notes = actor ? await getStore().listNotifications(actor.id) : [];
  const unread = notes.filter((note) => !note.read).length;
  return (
    <LocationProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="sticky top-0 z-20 hidden h-screen flex-col border-r border-line bg-white/70 px-5 py-4 lg:flex">
          <Link href="/app" className="serif mb-4 block shrink-0 text-3xl text-plum">
            DineAI
          </Link>
          <div className="shrink-0">
            <LocationWidget />
          </div>
          <nav className="mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto text-sm">
            {links.map((link) => (
              <AppNavLink key={link.href} href={link.href} label={link.label} />
            ))}
            <AppNavLink href="/app/bookings" label={unread ? `Plans (${unread})` : "Plans"} />
            <AppNavLink href="/app/reservations" label="Requests" />
            <AppNavLink href="/app/travel" label="Travel" />
            <AppNavLink href="/app/groups" label="Group" />
            <AppNavLink href="/app/passport" label="Passport" />
            <AppNavLink href="/app/wallet" label="Wallet" />
            <AppNavLink href="/app/referrals" label="Invite" />
          </nav>
          <div className="mt-3 flex shrink-0 flex-col gap-0.5 border-t border-line pt-3 text-sm">
            <AppNavLink href="/app/settings" label="Settings" />
            {user?.role === "admin" ? <AppNavLink href="/admin" label="Admin" /> : null}
            {user?.role === "partner" || user?.role === "admin" ? <AppNavLink href="/partner" label="Restaurant desk" /> : null}
            <p className="truncate px-3 pt-3 text-xs text-muted">{user?.fullName}</p>
            <div className="flex items-center justify-end gap-2 px-3 pt-2">
              <ThemeToggle />
              <SignOutButton className="shrink-0 text-xs text-coral hover:underline" />
            </div>
          </div>
        </aside>
      <div>
        {dataMode() === "demo" ? (
          <p className="bg-peach px-5 py-2 text-center text-xs text-plum">
            Demo mode. Accounts and bookings stay on this server until Supabase is connected.
          </p>
        ) : null}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ivory/85 px-5 py-3 backdrop-blur lg:hidden">
          <Link href="/app" className="serif text-2xl text-plum">
            DineAI
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto max-w-3xl px-5 py-8 pb-28">{children}</div>
      </div>
      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-full border border-line bg-white/90 p-1 text-center text-xs shadow-card backdrop-blur lg:hidden">
        {(
          [
            ["/app", "Home"],
            ["/app/discover", "Discover"],
            ["/app/bookings", "Plans"],
            ["/app/saved", "Saved"],
            ["/app/profile", "Profile"],
          ] as const
        ).map(([href, label]) => (
          <AppNavLink key={href} href={href} label={label} mobile />
        ))}
      </nav>
      </div>
    </LocationProvider>
  );
}

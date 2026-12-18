import Link from "next/link";
import { redirect } from "next/navigation";
import { ChannelPanel } from "@/components/platform";
import { PasswordForm, ProfileForm, SignOutButton } from "@/components/settings-forms";
import { getActor } from "@/server/actor";
import { toPublicUser } from "@/server/services/accounts";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const user = await getStore().getUser(actor.id);
  if (!user) redirect("/login");
  return (
    <>
      <h1 className="serif text-5xl text-plum">Settings</h1>
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/app/membership">Membership</Link>
        <Link href="/app/settings/privacy">Privacy</Link>
        <Link href="/app/settings/billing">Billing</Link>
        <Link href="/app/settings/notifications">Notifications</Link>
        <Link href="/app/settings/reservations">Reservation identity</Link>
      </div>
      <div className="mt-6">
        <ProfileForm user={toPublicUser(user)} />
        <ChannelPanel />
        <PasswordForm />
        <SignOutButton />
      </div>
    </>
  );
}

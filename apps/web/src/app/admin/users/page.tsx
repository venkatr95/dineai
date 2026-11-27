import Link from "next/link";
import { RoleSelect } from "@/components/admin-controls";
import { PagedList } from "@/components/list-pager";
import { toPublicUser } from "@/server/services/accounts";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };

export default async function UsersPage() {
  const users = (await getStore().listUsers()).map(toPublicUser);
  return (
    <>
      <h1 className="serif text-5xl text-plum">People</h1>
      <PagedList listClassName="mt-4 divide-y divide-line rounded-[28px] bg-white">
        {users.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p className="text-plum">{user.fullName}</p>
              <p className="text-muted">{user.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-muted">{user.plan}</span>
              <Link href={`/admin/loyalty?userId=${user.id}`} className="text-coral underline">
                Points
              </Link>
              <RoleSelect userId={user.id} role={user.role} />
            </div>
          </li>
        ))}
      </PagedList>
    </>
  );
}

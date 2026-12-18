import { GroupBoard } from "@/components/platform";
import Link from "next/link";

export default async function ShareDinnerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <Link href="/" className="serif text-3xl text-plum">
        DineAI
      </Link>
      <div className="mt-6">
        <GroupBoard token={token} />
      </div>
    </main>
  );
}

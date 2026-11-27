import Link from "next/link";
import { RedeemForm } from "@/components/commerce-forms";

export const dynamic = "force-dynamic";

export default function RedeemPage() {
  return (
    <>
      <Link href="/partner" className="text-sm text-muted">Desk</Link>
      <h1 className="serif mt-2 text-5xl text-plum">Redeem</h1>
      <p className="mt-2 text-sm text-muted">Enter the guest&apos;s booking reference. The result is success or a reason. A repeated code does not create a second redemption.</p>
      <RedeemForm />
    </>
  );
}

import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Confirm email" };

export default function VerifyPage() {
  return (
    <Suspense fallback={<p className="p-10 text-muted">Confirming…</p>}>
      <AuthForm mode="verify" />
    </Suspense>
  );
}

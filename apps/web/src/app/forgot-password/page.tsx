import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <Suspense fallback={<p className="p-10 text-muted">Loading…</p>}>
      <AuthForm mode="forgot" />
    </Suspense>
  );
}

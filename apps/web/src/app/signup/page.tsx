import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <Suspense fallback={<p className="p-10 text-muted">Loading…</p>}>
      <AuthForm mode="signup" />
    </Suspense>
  );
}

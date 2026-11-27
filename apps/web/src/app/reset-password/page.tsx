import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Choose a password" };

export default function ResetPage() {
  return (
    <Suspense fallback={<p className="p-10 text-muted">Loading…</p>}>
      <AuthForm mode="reset" />
    </Suspense>
  );
}

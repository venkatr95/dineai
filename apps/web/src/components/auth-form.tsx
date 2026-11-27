"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { PasswordInput } from "@/components/password-field";
import { destinationAfterLogin, safeNext } from "@/lib/auth-redirect";
import { ApiError, api } from "@/lib/api";

type Mode = "login" | "signup" | "forgot" | "reset" | "verify";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [hint, setHint] = useState<{ email: string; password: string } | null>(null);
  const [authMode, setAuthMode] = useState("demo");

  useEffect(() => {
    if (mode !== "login" && mode !== "signup") return;
    api<{ mode: string; demoHint: { email: string; password: string } | null }>("/api/health")
      .then((health) => {
        setHint(health.demoHint);
        setAuthMode(health.mode);
      })
      .catch(() => undefined);
  }, [mode]);

  useEffect(() => {
    const token = params.get("token");
    const pendingQuery = params.get("q");
    if (pendingQuery) sessionStorage.setItem("dineai-q", pendingQuery);
    if (mode === "verify" && token) {
      setPending(true);
      api<{ user: { onboardingCompleted: boolean; role: string } }>("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ token }),
      })
        .then((result) => {
          if (result.user.role === "admin") {
            window.location.assign("/admin");
            return;
          }
          router.push(result.user.onboardingCompleted ? "/app" : "/app/onboarding");
        })
        .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Link failed"))
        .finally(() => setPending(false));
    }
  }, [mode, params, router]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const requested = params.get("next");
    const query = params.get("q") || String(form.get("q") || "");
    try {
      if (mode === "login") {
        const result = await api<{ user: { onboardingCompleted: boolean; role: string } | null }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
        });
        if (!result.user) {
          setError("Confirm your email before signing in.");
          return;
        }
        if (safeNext(requested)?.startsWith("/admin") && result.user.role !== "admin") {
          await api("/api/auth/logout", { method: "POST" });
          setError("Admin credentials are required for that page.");
          return;
        }
        if (result.user.role === "admin") {
          window.location.assign(destinationAfterLogin("admin", requested));
          return;
        }
        const dest = result.user.onboardingCompleted ? destinationAfterLogin(result.user.role, requested) : "/app/onboarding";
        router.push(query ? `${dest}?q=${encodeURIComponent(query)}` : dest);
        router.refresh();
      } else if (mode === "signup") {
        const result = await api<{ devLink: string | null; token: string | null }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            email: form.get("email"),
            password: form.get("password"),
            fullName: form.get("fullName"),
            referralCode: params.get("ref") || form.get("referralCode") || undefined,
            marketingConsent: form.get("marketing") === "on",
            company: form.get("company") || undefined,
          }),
        });
        if (query) sessionStorage.setItem("dineai-q", query);
        if (result.devLink) {
          setNotice("Email delivery is not configured, so the verification link is here.");
          const path = result.devLink.replace(/^https?:\/\/[^/]+/, "");
          const joiner = path.includes("?") ? "&" : "?";
          router.push(query ? `${path}${joiner}q=${encodeURIComponent(query)}` : path);
        } else if (result.token) {
          router.push(query ? `/app/onboarding?q=${encodeURIComponent(query)}` : "/app/onboarding");
        } else {
          router.push("/verify-email");
        }
      } else if (mode === "forgot") {
        const result = await api<{ devLink: string | null }>("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ email: form.get("email") }),
        });
        setNotice(result.devLink ? `Reset link: ${result.devLink}` : "If that account exists, a reset email is on the way.");
      } else if (mode === "reset") {
        await api("/api/auth/reset", {
          method: "POST",
          body: JSON.stringify({ token: params.get("token"), password: form.get("password") }),
        });
        router.push("/login");
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  const title =
    mode === "login"
      ? "Welcome back."
      : mode === "signup"
        ? "Let's get to know your taste."
        : mode === "forgot"
          ? "Reset your password."
          : mode === "reset"
            ? "Choose a new password."
            : "Confirm your email.";

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-plum p-12 text-peach lg:flex">
        <p className="serif text-3xl text-white">DineAI</p>
        <div>
          <p className="serif text-5xl leading-tight text-white">The table, not the directory.</p>
          <p className="mt-4 max-w-sm text-peach/80">
            A concierge that remembers what you liked last time and only shows rooms with a seat.
          </p>
        </div>
        <p className="text-sm text-peach/60">Munich first. The rest of the evening, one city at a time.</p>
      </section>
      <section className="flex items-center px-6 py-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="serif text-2xl text-plum">
              DineAI
            </Link>
            <ThemeToggle />
          </div>
          <h1 className="serif text-5xl text-plum">{title}</h1>
          {mode === "login" && safeNext(params.get("next"))?.startsWith("/admin") ? (
            <p className="mt-4 text-muted">Sign in with an admin account. Your session stays on this browser.</p>
          ) : null}
          {mode === "verify" && !params.get("token") ? (
            <p className="mt-4 text-muted">Open the link in your email. It signs you in and starts onboarding.</p>
          ) : null}
          {mode !== "verify" ? (
            <form id="auth-form" className="mt-8 space-y-4" onSubmit={onSubmit}>
              {mode === "signup" ? (
                <Field label="Name" name="fullName" autoComplete="name" required />
              ) : null}
              {mode !== "reset" ? (
                <Field label="Email" name="email" type="email" autoComplete="email" required />
              ) : null}
              {mode !== "forgot" ? (
                <Field
                  label={mode === "reset" ? "New password" : "Password"}
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={10}
                />
              ) : null}
              {mode === "signup" ? (
                <>
                  <Field label="Referral code" name="referralCode" defaultValue={params.get("ref") ?? ""} />
                  <label className="flex items-center gap-2 text-sm text-muted">
                    <input name="marketing" type="checkbox" />
                    Occasional notes about new cities. Never sold.
                  </label>
                  <input className="hidden" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                </>
              ) : null}
              {error ? <p className="text-sm text-coral">{error}</p> : null}
              {notice ? <p className="text-sm text-plum">{notice}</p> : null}
              <button className="w-full rounded-full bg-coral px-5 py-3 font-medium text-white disabled:opacity-60" disabled={pending} type="submit">
                {pending ? "One moment…" : mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : mode === "reset" ? "Save password" : "Send link"}
              </button>
              {mode === "login" ? (
                <button
                  className="w-full text-sm text-plum underline"
                  type="button"
                  onClick={() => {
                    const email = new FormData(document.getElementById("auth-form") as HTMLFormElement).get("email");
                    setPending(true);
                    api<{ devLink: string | null }>("/api/auth/magic", {
                      method: "POST",
                      body: JSON.stringify({ email }),
                    })
                      .then((result) =>
                        setNotice(result.devLink ? `Sign-in link: ${result.devLink}` : "If that account exists, a sign-in email is on the way."),
                      )
                      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not send the link."))
                      .finally(() => setPending(false));
                  }}
                >
                  Email me a sign-in link
                </button>
              ) : null}
              {mode === "login" && authMode === "supabase" ? (
                <button
                  className="w-full rounded-full border border-line py-3 text-sm text-plum"
                  type="button"
                  onClick={() => {
                    setPending(true);
                    api<{ url: string }>("/api/auth/google", { method: "POST" })
                      .then((result) => {
                        window.location.href = result.url;
                      })
                      .catch((reason: unknown) => {
                        setError(reason instanceof Error ? reason.message : "Google sign-in is unavailable.");
                        setPending(false);
                      });
                  }}
                >
                  Continue with Google
                </button>
              ) : null}
            </form>
          ) : null}
          {pending && mode === "verify" ? <p className="mt-6 text-muted">Confirming your email…</p> : null}
          {error && mode === "verify" ? <p className="mt-6 text-coral">{error}</p> : null}
          {hint ? (
            <p className="mt-6 rounded-2xl bg-peach px-4 py-3 text-sm text-plum">
              Local demo admin: {hint.email} · {hint.password}
            </p>
          ) : null}
          <p className="mt-6 text-sm text-muted">
            {mode === "login" ? (
              <>
                New here? <Link className="text-plum underline" href="/signup">Create an account</Link>
                {" · "}
                <Link className="text-plum underline" href="/forgot-password">Forgot password</Link>
              </>
            ) : (
              <Link className="text-plum underline" href="/login">Back to sign in</Link>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, type, ...rest } = props;
  const controlClass = "w-full rounded-2xl border border-line bg-white px-4 py-3 text-base text-ink outline-none";
  return (
    <label className="block text-sm text-plum">
      {label}
      {type === "password" ? (
        <span className="mt-1 block">
          <PasswordInput label={label} {...rest} className={controlClass} />
        </span>
      ) : (
        <input {...rest} type={type} className={`mt-1 ${controlClass}`} />
      )}
    </label>
  );
}

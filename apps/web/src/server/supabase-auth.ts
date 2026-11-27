import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SignupSchema } from "@dineai/types";
import { referralCode } from "@dineai/utils";
import type { StoredUser } from "./domain";
import { appUrl } from "./env";
import { HttpError } from "./errors";
import { getStore } from "./store";
import { sendMail, verifyEmail, resetEmail, magicEmail } from "./mail";
import { createClient } from "@supabase/supabase-js";

export function adminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HttpError(503, "supabase", "Supabase admin is not configured.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function serverSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new HttpError(503, "supabase", "Supabase is not configured.");
  const jar = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        for (const cookie of list) jar.set(cookie.name, cookie.value, cookie.options);
      },
    },
  });
}

export async function supabaseSignup(input: unknown) {
  const parsed = SignupSchema.parse(input);
  if (parsed.company?.trim()) return { ok: true as const, devLink: null, userId: null, token: null };
  const admin = adminSupabase();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "signup",
    email: parsed.email.toLowerCase(),
    password: parsed.password,
    options: {
      data: { full_name: parsed.fullName },
      redirectTo: `${appUrl()}/auth/callback`,
    },
  });
  if (error) throw new HttpError(400, "signup_failed", error.message);
  
  if (data?.properties?.action_link) {
    await sendMail({
      to: parsed.email.toLowerCase(),
      ...verifyEmail(data.properties.action_link),
    });
  }
  const id = data.user?.id;
  if (id) {
    const store = getStore();
    const now = new Date().toISOString();
    let referredBy: string | null = null;
    if (parsed.referralCode) {
      const referrer = await store.getUserByReferral(parsed.referralCode);
      referredBy = referrer?.id ?? null;
      if (referrer) await store.updateUser(referrer.id, { plusCreditMonths: referrer.plusCreditMonths + 1 });
    }
    const profile: StoredUser = {
      id,
      email: parsed.email.toLowerCase(),
      fullName: parsed.fullName,
      avatarUrl: null,
      city: "Munich",
      role: "user",
      emailVerified: Boolean(data.user?.email_confirmed_at),
      onboardingCompleted: false,
      referralCode: referralCode(),
      referredBy,
      plusCreditMonths: referredBy ? 1 : 0,
      notificationEmail: true,
      notificationPush: true,
      marketingConsent: Boolean(parsed.marketingConsent),
      plan: "free",
      planRenewsAt: null,
      createdAt: now,
      updatedAt: now,
      passwordHash: null,
      failedLoginCount: 0,
      lockedUntil: null,
    };
    await store.insertUser(profile);
    if (referredBy && parsed.referralCode) {
      await store.addReferral({
        id: randomUUID(),
        referrerId: referredBy,
        referredUserId: id,
        code: parsed.referralCode,
        createdAt: now,
      });
    }
  }
  return { ok: true as const, devLink: null, userId: id ?? null, token: null };
}

export async function supabaseLogin(email: string, password: string) {
  const supabase = await serverSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.toLowerCase(), password });
  if (error?.code === "email_not_confirmed" || /email not confirmed/i.test(error?.message ?? "")) {
    throw new HttpError(403, "unverified", "Confirm your email before signing in.");
  }
  if (error || !data.user || !data.session?.access_token) {
    throw new HttpError(401, "invalid_login", "That email and password do not match.");
  }
  const store = getStore();
  let profile = await store.getUser(data.user.id);
  if (!profile) {
    const now = new Date().toISOString();
    const account = data.user.email?.toLowerCase() ?? email.toLowerCase();
    profile = {
      id: data.user.id,
      email: account,
      fullName: String(data.user.user_metadata?.full_name ?? account.split("@")[0]),
      avatarUrl: null,
      city: "Munich",
      role: "user",
      emailVerified: Boolean(data.user.email_confirmed_at),
      onboardingCompleted: false,
      referralCode: referralCode(),
      referredBy: null,
      plusCreditMonths: 0,
      notificationEmail: true,
      notificationPush: true,
      marketingConsent: false,
      plan: "free",
      planRenewsAt: null,
      createdAt: now,
      updatedAt: now,
      passwordHash: null,
      failedLoginCount: 0,
      lockedUntil: null,
    };
    await store.insertUser(profile);
  } else {
    profile = await store.updateUser(profile.id, { emailVerified: Boolean(data.user.email_confirmed_at) });
  }
  return { token: data.session.access_token, user: profile };
}

export async function supabaseGoogleUrl() {
  const supabase = await serverSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${appUrl()}/auth/callback`, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new HttpError(503, "oauth", error?.message ?? "Google sign-in is not enabled.");
  return { url: data.url };
}

export async function supabaseSignOut() {
  const supabase = await serverSupabase();
  await supabase.auth.signOut();
}

export async function supabaseForgot(email: string) {
  const admin = adminSupabase();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: email.toLowerCase(),
    options: {
      redirectTo: `${appUrl()}/auth/callback?next=/reset-password`,
    },
  });
  if (error && !/not found/i.test(error.message)) {
    throw new HttpError(400, "reset_failed", "Could not send the reset email.");
  }
  if (data?.properties?.action_link) {
    await sendMail({
      to: email.toLowerCase(),
      ...resetEmail(data.properties.action_link),
    });
  }
  return { devLink: null as string | null };
}

export async function supabaseMagic(email: string) {
  const admin = adminSupabase();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: email.toLowerCase(),
    options: { redirectTo: `${appUrl()}/auth/callback` },
  });
  if (error) throw new HttpError(400, "magic_failed", "Could not send the sign-in email.");
  if (data?.properties?.action_link) {
    await sendMail({
      to: email.toLowerCase(),
      ...magicEmail(data.properties.action_link),
    });
  }
  return { devLink: null as string | null };
}

export async function supabaseSetPassword(password: string) {
  const parsed = SignupSchema.shape.password.parse(password);
  const supabase = await serverSupabase();
  const { data, error } = await supabase.auth.updateUser({ password: parsed });
  if (error || !data.user) {
    throw new HttpError(400, "reset_failed", "Open the reset link again, then choose a password.");
  }
}

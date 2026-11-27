import { randomBytes, randomUUID } from "node:crypto";
import type { User } from "@dineai/types";
import {
  LoginSchema,
  PreferencesInputSchema,
  ProfilePatchSchema,
  SignupSchema,
  emptyTaste,
} from "@dineai/types";
import { referralCode } from "@dineai/utils";
import type { Actor, StoredUser } from "../domain";
import { appUrl } from "../env";
import { HttpError } from "../errors";
import { magicEmail, resetEmail, sendMail, verifyEmail } from "../mail";
import { hashPassword, verifyPassword } from "../password";
import type { Store } from "../store";
import { newId } from "../store/demo";

export function toPublicUser(user: StoredUser): User {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    city: user.city,
    role: user.role,
    emailVerified: user.emailVerified,
    onboardingCompleted: user.onboardingCompleted,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    plusCreditMonths: user.plusCreditMonths,
    notificationEmail: user.notificationEmail,
    notificationPush: user.notificationPush,
    marketingConsent: user.marketingConsent,
    plan: user.plan,
    planRenewsAt: user.planRenewsAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function token(): string {
  return randomBytes(24).toString("hex");
}

export async function signup(store: Store, input: unknown) {
  const parsed = SignupSchema.parse(input);
  if (parsed.company?.trim()) return { ok: true as const, devLink: null, userId: null };
  const email = parsed.email.toLowerCase();
  if (await store.getUserByEmail(email)) {
    throw new HttpError(409, "email_taken", "An account with that email already exists.");
  }
  const now = new Date().toISOString();
  const id = randomUUID();
  let referredBy: string | null = null;
  if (parsed.referralCode) {
    const referrer = await store.getUserByReferral(parsed.referralCode);
    if (referrer) referredBy = referrer.id;
  }
  const user: StoredUser = {
    id,
    email,
    fullName: parsed.fullName.trim(),
    avatarUrl: null,
    city: "Munich",
    role: "user",
    emailVerified: false,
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
    passwordHash: hashPassword(parsed.password),
    failedLoginCount: 0,
    lockedUntil: null,
  };
  await store.insertUser(user);
  if (referredBy) {
    const referrer = await store.getUser(referredBy);
    if (referrer) {
      await store.updateUser(referrer.id, { plusCreditMonths: referrer.plusCreditMonths + 1 });
      await store.addReferral({
        id: newId(),
        referrerId: referrer.id,
        referredUserId: id,
        code: parsed.referralCode ?? referrer.referralCode,
        createdAt: now,
      });
    }
  }
  const value = token();
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();
  await store.saveToken({ id: newId(), userId: id, kind: "verify", token: value, expiresAt: expires, createdAt: now });
  const link = `${appUrl()}/verify-email?token=${value}`;
  const message = verifyEmail(link);
  const mailed = await sendMail({ to: email, ...message });
  await store.track({
    id: newId(),
    userId: id,
    name: "signup",
    properties: { referred: Boolean(referredBy) },
    createdAt: now,
  });
  return { ok: true as const, devLink: mailed.delivered ? null : link, userId: id };
}

export async function login(store: Store, input: unknown): Promise<StoredUser> {
  const parsed = LoginSchema.parse(input);
  const user = await store.getUserByEmail(parsed.email.toLowerCase());
  if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
    if (user) {
      const failed = user.failedLoginCount + 1;
      await store.updateUser(user.id, {
        failedLoginCount: failed,
        lockedUntil: failed >= 8 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : user.lockedUntil,
      });
    }
    throw new HttpError(401, "invalid_login", "That email and password do not match.");
  }
  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    throw new HttpError(429, "locked", "This account is locked for a few minutes after too many attempts.");
  }
  if (!user.emailVerified) {
    throw new HttpError(403, "unverified", "Confirm your email before signing in.");
  }
  await store.updateUser(user.id, { failedLoginCount: 0, lockedUntil: null });
  return (await store.getUser(user.id))!;
}

export async function verifyEmailToken(store: Store, value: string) {
  const row = await store.consumeToken(value, "verify");
  if (!row) throw new HttpError(400, "invalid_token", "This verification link is invalid or expired.");
  return store.updateUser(row.userId, { emailVerified: true });
}

export async function requestReset(store: Store, email: string) {
  const user = await store.getUserByEmail(email.toLowerCase());
  if (!user) return { devLink: null as string | null };
  const value = token();
  const now = new Date().toISOString();
  await store.saveToken({
    id: newId(),
    userId: user.id,
    kind: "reset",
    token: value,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    createdAt: now,
  });
  const link = `${appUrl()}/reset-password?token=${value}`;
  const message = resetEmail(link);
  const mailed = await sendMail({ to: user.email, ...message });
  return { devLink: mailed.delivered ? null : link };
}

export async function resetPassword(store: Store, value: string, password: string) {
  const parsed = SignupSchema.shape.password.parse(password);
  const row = await store.consumeToken(value, "reset");
  if (!row) throw new HttpError(400, "invalid_token", "This reset link is invalid or expired.");
  await store.updateUser(row.userId, { passwordHash: hashPassword(parsed), failedLoginCount: 0, lockedUntil: null });
}

export async function requestMagic(store: Store, email: string) {
  const user = await store.getUserByEmail(email.toLowerCase());
  if (!user) return { devLink: null as string | null };
  const value = token();
  const now = new Date().toISOString();
  await store.saveToken({
    id: newId(),
    userId: user.id,
    kind: "magic",
    token: value,
    expiresAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    createdAt: now,
  });
  const link = `${appUrl()}/api/auth/magic/consume?token=${value}`;
  const message = magicEmail(link);
  const mailed = await sendMail({ to: user.email, ...message });
  return { devLink: mailed.delivered ? null : link };
}

export async function consumeMagic(store: Store, value: string) {
  const row = await store.consumeToken(value, "magic");
  if (!row) throw new HttpError(400, "invalid_token", "This sign-in link is invalid or expired.");
  const user = await store.updateUser(row.userId, { emailVerified: true, failedLoginCount: 0, lockedUntil: null });
  return user;
}

export async function changePassword(store: Store, actor: Actor, current: string, next: string) {
  const user = await store.getUser(actor.id);
  if (!user || !verifyPassword(current, user.passwordHash)) {
    throw new HttpError(401, "invalid_login", "The current password is wrong.");
  }
  const parsed = SignupSchema.shape.password.parse(next);
  await store.updateUser(actor.id, { passwordHash: hashPassword(parsed) });
}

export async function saveOnboarding(store: Store, actor: Actor, input: unknown) {
  const parsed = PreferencesInputSchema.parse(input);
  const now = new Date().toISOString();
  const existing = await store.getPreferences(actor.id);
  await store.savePreferences({
    userId: actor.id,
    budgetMin: parsed.budgetMin,
    budgetMax: parsed.budgetMax,
    preferredCuisines: parsed.preferredCuisines,
    dislikedCuisines: parsed.dislikedCuisines,
    preferredAtmospheres: parsed.preferredAtmospheres,
    dietaryRequirements: parsed.dietaryRequirements,
    noisePreference: parsed.noisePreference,
    distancePreferenceKm: parsed.distancePreferenceKm,
    learned: existing?.learned ?? emptyTaste(),
    updatedAt: now,
  });
  await store.updateUser(actor.id, {
    onboardingCompleted: true,
    city: parsed.city ?? undefined,
    fullName: parsed.fullName ?? undefined,
  });
  return store.getUser(actor.id);
}

export async function patchProfile(store: Store, actor: Actor, input: unknown) {
  const parsed = ProfilePatchSchema.parse(input);
  return store.updateUser(actor.id, parsed);
}

export function requireUser(actor: Actor | null): Actor {
  if (!actor) throw new HttpError(401, "auth_required", "Sign in to continue.");
  if (!actor.emailVerified) throw new HttpError(403, "unverified", "Confirm your email to continue.");
  return actor;
}

export function requireRole(actor: Actor | null, roles: Actor["role"][]): Actor {
  const user = requireUser(actor);
  if (!roles.includes(user.role)) throw new HttpError(403, "forbidden", "You do not have access to that.");
  return user;
}

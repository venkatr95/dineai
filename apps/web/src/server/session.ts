import { jwtVerify, SignJWT } from "jose";
import { sessionSecret } from "./env";
import type { Actor } from "./domain";

export async function signSession(userId: string, role: Actor["role"]): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(sessionSecret());
}

export async function readSession(token: string | null | undefined): Promise<{ id: string; role: Actor["role"] } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret());
    const role = payload.role;
    if (!payload.sub || (role !== "user" && role !== "partner" && role !== "admin")) return null;
    return { id: payload.sub, role };
  } catch {
    return null;
  }
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

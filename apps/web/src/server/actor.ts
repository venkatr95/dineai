import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Actor } from "./domain";
import { dataMode } from "./env";
import { readCookie, readSession } from "./session";
import { getStore } from "./store";

export async function getActor(request?: Request): Promise<Actor | null> {
  if (dataMode() === "supabase") return supabaseActor(request);
  const token = await demoToken(request);
  const session = await readSession(token);
  if (!session) return null;
  const user = await getStore().getUser(session.id);
  if (!user) return null;
  return { id: user.id, role: user.role, emailVerified: user.emailVerified };
}

async function demoToken(request?: Request): Promise<string | null> {
  if (request) {
    const header = request.headers.get("authorization");
    if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
    return readCookie(request.headers.get("cookie"), "dineai_session");
  }
  const jar = await cookies();
  return jar.get("dineai_session")?.value ?? null;
}

async function supabaseActor(request?: Request): Promise<Actor | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  const bearer = request?.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  let userId: string | null = null;
  let confirmed = false;
  if (bearer) {
    const client = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false },
    });
    const { data } = await client.auth.getUser(bearer);
    userId = data.user?.id ?? null;
    confirmed = Boolean(data.user?.email_confirmed_at);
  } else {
    const jar = await cookies();
    const client = createServerClient(url, anon, {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (list) => {
          for (const cookie of list) jar.set(cookie.name, cookie.value, cookie.options);
        },
      },
    });
    const { data } = await client.auth.getUser();
    userId = data.user?.id ?? null;
    confirmed = Boolean(data.user?.email_confirmed_at);
  }
  if (!userId) return null;
  const profile = await getStore().getUser(userId);
  if (!profile) return null;
  return { id: profile.id, role: profile.role, emailVerified: confirmed || profile.emailVerified };
}

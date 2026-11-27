import { NextResponse } from "next/server";
import { destinationAfterLogin } from "@/lib/auth-redirect";
import { getActor } from "@/server/actor";
import { serverSupabase } from "@/server/supabase-auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/app";
  if (code) {
    const supabase = await serverSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, url.origin));
    }
  }
  const actor = await getActor();
  const dest = destinationAfterLogin(actor?.role, next);
  return NextResponse.redirect(new URL(dest, url.origin));
}

import { NextResponse, type NextRequest } from "next/server";
import { readSession } from "@/server/session";

function loginRedirect(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("dineai_session")?.value;
  const supabase = request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"));
  const adminArea = pathname === "/admin" || pathname.startsWith("/admin/");

  if (adminArea) {
    if (token) {
      const session = await readSession(token).catch(() => null);
      if (session?.role === "admin") return NextResponse.next();
      if (session) {
        const url = request.nextUrl.clone();
        url.pathname = "/app";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
    if (supabase) return NextResponse.next();
    return loginRedirect(request, pathname);
  }

  if (token || supabase) return NextResponse.next();
  return loginRedirect(request, pathname);
}

export const config = {
  matcher: ["/app", "/app/:path*", "/admin", "/admin/:path*", "/partner", "/partner/:path*"],
};

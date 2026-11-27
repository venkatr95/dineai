export type DataMode = "demo" | "supabase";

export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function requestedMode(): "auto" | DataMode {
  const value = process.env.DATA_MODE ?? "auto";
  if (value === "demo" || value === "supabase" || value === "auto") return value;
  return "auto";
}

export function supabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function dataMode(): DataMode {
  if (process.env.NEXT_PHASE === "phase-production-build") return "demo";
  const requested = requestedMode();
  const mode: DataMode =
    requested === "auto" ? (supabaseConfigured() ? "supabase" : "demo") : requested;
  if (mode === "supabase" && !supabaseConfigured()) {
    throw new Error(
      "DATA_MODE=supabase requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  if (mode === "demo" && process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_MODE !== "true") {
    throw new Error("Demo mode is disabled in production. Set DATA_MODE=supabase or ALLOW_DEMO_MODE=true.");
  }
  if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET && mode === "demo") {
    throw new Error("SESSION_SECRET is required in production.");
  }
  if (process.env.NODE_ENV === "production" && process.env.SESSION_SECRET && process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
  return mode;
}

export function sessionSecret(): Uint8Array {
  const secret =
    process.env.SESSION_SECRET ||
    (dataMode() === "demo" ? "dineai-demo-session-secret-change-me" : "");
  if (!secret) throw new Error("SESSION_SECRET is required.");
  return new TextEncoder().encode(secret);
}

export function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

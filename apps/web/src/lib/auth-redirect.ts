/** Internal path only. Rejects protocol-relative and external targets. */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}

/** Where a signed-in account should land. Admins stay under /admin. */
export function destinationAfterLogin(role: string | undefined, requested: string | null | undefined): string {
  const next = safeNext(requested);
  if (role === "admin") {
    if (next?.startsWith("/admin")) return next;
    if (next === "/reset-password" || next?.startsWith("/reset-password?") || next?.startsWith("/reset-password/")) return next;
    return "/admin";
  }
  if (!next || next.startsWith("/admin")) return "/app";
  return next;
}

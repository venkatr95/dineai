type Level = "info" | "warn" | "error";

export function log(level: Level, message: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    message,
    ...fields,
  });
  if (level === "error") console.error(line);
  else console.log(line);
  if (level === "error") void reportError(message, fields);
}

async function reportError(message: string, fields: Record<string, unknown>): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace("/", "");
    const key = url.username;
    const store = `${url.protocol}//${url.host}/api/${projectId}/store/?sentry_version=7&sentry_key=${key}`;
    await fetch(store, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        level: "error",
        platform: "node",
        extra: fields,
        timestamp: Date.now() / 1000,
      }),
    });
  } catch {
    /* monitoring must not break the request */
  }
}

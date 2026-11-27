Deno.serve(async () => {
  const appUrl = Deno.env.get("APP_URL");
  const secret = Deno.env.get("CRON_SECRET");
  if (!appUrl || !secret) return new Response("APP_URL and CRON_SECRET are required", { status: 500 });
  const response = await fetch(`${appUrl.replace(/\/$/, "")}/api/cron/sync-availability`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
  });
  return new Response(await response.text(), { status: response.status });
});

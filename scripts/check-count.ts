import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (!key || process.env[key]) continue;
    process.env[key] = match[2]?.replace(/^["']|["']$/g, "") ?? "";
  }
}

loadEnv(path.join(process.cwd(), "apps", "web", ".env.local"));
loadEnv(path.join(process.cwd(), ".env.local"));

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  
  const { count, error } = await db.from('restaurants').select('*', { count: 'exact', head: true });
  console.log('Total restaurants in DB count:', count);
  
  const { count: munichCount } = await db.from('restaurants').select('*', { count: 'exact', head: true }).eq('city', 'Munich');
  console.log('Total Munich restaurants in DB count:', munichCount);
}

main().catch(console.error);

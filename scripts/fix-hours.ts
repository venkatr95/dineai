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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function main() {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  
  const defaultHours = {
    mon: [{ open: "17:00", close: "23:00" }],
    tue: [{ open: "17:00", close: "23:00" }],
    wed: [{ open: "17:00", close: "23:00" }],
    thu: [{ open: "17:00", close: "23:00" }],
    fri: [{ open: "17:00", close: "23:00" }],
    sat: [{ open: "17:00", close: "23:00" }],
    sun: [{ open: "17:00", close: "23:00" }]
  };
  
  const { data, error } = await db.from('restaurants').select('id, opening_hours');
  if (error) {
    console.error(error);
    return;
  }
  
  let successCount = 0;
  for (const r of data) {
    if (!r.opening_hours || Object.keys(r.opening_hours).length === 0) {
      const { error: updateError } = await db.from('restaurants').update({
        opening_hours: defaultHours
      }).eq('id', r.id);
      
      if (!updateError) successCount++;
    }
  }
  
  console.log(`Updated hours for ${successCount} restaurants`);
}

main().catch(console.error);

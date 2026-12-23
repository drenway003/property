import fs from 'node:fs';
import path from 'node:path';

// Reads local apps/web/.env.local without printing any secrets
const envPath = path.resolve(import.meta.dirname, '../apps/web/.env.local');
const env = {};
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0 && !line.trim().startsWith('#')) {
      env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
}

const url = env.SUPABASE_URL;
const secret = env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.log('SUPABASE_STATUS: missing SUPABASE_URL or SUPABASE_SECRET_KEY in apps/web/.env.local');
  process.exit(1);
}

const restRes = await fetch(`${url}/rest/v1/`, { headers: { apikey: secret } });
const viewRes = await fetch(`${url}/rest/v1/public_listings_view?select=id`, {
  headers: { apikey: secret, Authorization: `Bearer ${secret}` },
});

console.log('SUPABASE_URL:', url);
console.log('REST_API_HTTP:', restRes.status);
console.log('PUBLIC_LISTINGS_VIEW_HTTP:', viewRes.status);
if (viewRes.status === 200) {
  const rows = await viewRes.json();
  console.log('LIVE_ACTIVE_LISTINGS:', rows.length);
  console.log('SCHEMA_AND_GRANTS_READY: true');
} else {
  console.log('SCHEMA_AND_GRANTS_READY: false');
  console.log('DETAIL:', (await viewRes.text()).slice(0, 220));
  console.log('NEXT_ACTION: Run db/seeds/0003_grants_and_all_demo_data.sql in Supabase SQL Editor.');
}
console.log('CLOUDFLARE_R2_CONFIGURED:', Boolean(env.CLOUDFLARE_R2_ACCOUNT_ID && env.CLOUDFLARE_R2_ACCESS_KEY_ID && env.CLOUDFLARE_R2_SECRET_ACCESS_KEY));

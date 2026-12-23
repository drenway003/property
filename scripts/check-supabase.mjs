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
const bucketRes = await fetch(`${url}/storage/v1/bucket`, { headers: { apikey: secret } });
const tableRes = await fetch(`${url}/rest/v1/platform_settings?select=platform_mode&limit=1`, {
  headers: { apikey: secret },
});

console.log('SUPABASE_URL:', url);
console.log('REST_API_HTTP:', restRes.status);
console.log('STORAGE_API_HTTP:', bucketRes.status, 'BUCKETS:', bucketRes.ok ? (await bucketRes.json()).length : 'n/a');
console.log('MIGRATIONS_APPLIED:', tableRes.status === 200);
if (tableRes.status !== 200) {
  console.log('NEXT_ACTION: Apply db/migrations/0001..0006.sql and db/seeds/0001..0002.sql in Supabase SQL Editor.');
}

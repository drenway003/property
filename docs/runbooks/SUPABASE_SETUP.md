# Supabase Setup Runbook

Project URL: `https://splilaiowqucsdmdvdld.supabase.co` (dedicated Property Book project — never reuse KAGA production).

## 1. Apply Migrations (in order)
Open the Supabase Dashboard → **SQL Editor** and run each file in order:
1. `db/migrations/0001_foundation.sql`
2. `db/migrations/0002_marketplace_listings.sql`
3. `db/migrations/0003_verification_business.sql`
4. `db/migrations/0004_admin_moderation_deletion.sql`
5. `db/migrations/0005_commercial_dormant.sql`
6. `db/migrations/0006_rls_policies.sql`

## 2. Seed Reference Data
Run:
1. `db/seeds/0001_districts_and_categories.sql` (Colombo & Kandy enabled; others disabled until staffed)
2. *(Dev/Staging ONLY — NEVER in production)* `db/seeds/0002_synthetic_dev_listings.sql`

## 3. Create Storage Buckets
Create 3 separate buckets in Supabase Storage (or Cloudflare R2 in production):
- `photos-public` (public read, server-only write after moderation)
- `uploads-temp` (private, auto-expire within 24h)
- `docs-private` (private, restricted reviewer signed URLs ~5 min only)

## 4. Verify Connectivity
```bash
node scripts/check-supabase.mjs
```

Once `MIGRATIONS_APPLIED: true`, set `ALLOW_DEV_SEED_FALLBACK=false` in production and the app reads directly from live `public_listings_view` and `public_profiles_view`.

# Property Book — Progress & Handover (`STATUS.md`)

**Date:** 2026-12-24
**Branch:** `main` (pulled `ef25a90`, applied `Property_Book_settings_patch.zip`, implemented security hardening, Settings password change, and dormant Bump/Boost migration `0007`)
**Platform Mode:** `FREE` (enforced server-side and client-side; zero commercial payloads exposed)
**Design Lock:**
- `docs/design-reference/Property platform UI preview - Customer app.html` — SHA-256 `fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d` (UNMODIFIED)
- `docs/design-reference/Property_Book_Approved_UI_Reference.css` — SHA-256 `3b2858451c56fa6399d5ca07dbb49b68b30e6ae6f2fc020cedea965e6046e5d2` (EXACT EXTRACT)

## Master Phase Status

| Phase | Status | Evidence / Notes |
|---|---|---|
| Settings Patch & Password Change | PASS | Applied `Property_Book_settings_patch.zip` (`/settings`, `PATCH /api/v1/account/preferences`, `POST /api/v1/auth/logout-all`). Added `PATCH /api/v1/account/password`, Change password sheet in `/settings`, `GET /api/v1/account/export` (Download my data), and dev-only SQL helper `db/seeds/0004_dev_password_123456789.sql`. |
| Phase 1 — Security & Legal Blockers | PASS (Local) | Added `requireUser`, `requireStaff`, `checkRateLimit`, `verifyTurnstileToken`. Locked down `/admin`, `/api/v1/admin/queues` (DB-derived district scope), `/api/v1/admin/actions` (self-review forbidden + audit log), `/api/v1/media/upload-url` (session + rate/size/count limits). Rewrote `/api/v1/account/delete` to call `initiate_account_deletion` RPC with honest step reporting and added `/account/delete/status`. |
| Phase 2 — Authentication & Sessions | PARTIAL | Switched cookies to `SameSite=Lax` with origin checks; publishable-key client for sign-in; added `/api/v1/auth/me`, `/login`, `/signup` (neutral errors), `/logout` (token revoke), `/refresh` (rotation), `/api/v1/account/sessions`. SMS OTP live delivery & Staff TOTP MFA UI remain **BLOCKED** pending SMS provider choice. |
| Phase 3 — Identity & Business | PARTIAL | NIC validator + HMAC preview live (`/api/v1/identity/validate`). Official registrar NIC conversion corpus **BLOCKED**. Business enrollment & verification review UI expansions pending. |
| Phase 4 — Listings Lifecycle | PARTIAL | 8-step posting wizard + room sharing + R2 presigned upload API ready. Live R2 bucket upload/EXIF worker **BLOCKED** pending Cloudflare R2 keys. |
| Phase 5 — Staff Operations | PARTIAL | `/admin` now requires staff role and supports live listing approve/reject + report dismiss/uphold with `audit_logs`. Version diff, MFA challenge UI, and team/district management pending. |
| Phase 6 — Customer Toolbox | PARTIAL | Moved toast styles from inline hex into `packages/ui/styles/ui.css`. Added Download my data & deletion status tracker. DB-backed saves/likes/follows sync, saved-search alerts job & notifications page pending. |
| Phase 7 — Paid Model (Dormant PB08) | PASS (FREE lock) | Added `db/migrations/0007_bump_and_boost.sql` (`bump`/`boost`/`featured`, `bump_count`, `last_bumped_at`, `credit_ledger_id`, unique active boost per district, transactional `start_promotion` RPC). Added `/api/v1/promotions/start` returning `404` in `FREE` mode. Payment gateway & Google Play Billing **BLOCKED** pending provider/policy review. |
| Phase 8 — Quality & Release | NOT STARTED | k6 load tests, full accessibility screenshot pass, and Capacitor Android signed AAB / Play release. |

## Open BLOCKED Items (Owner Inputs Required)
1. **Supabase SQL:** Run `db/migrations/0007_bump_and_boost.sql` and `db/seeds/0003_grants_and_all_demo_data.sql` (and optionally `db/seeds/0004_dev_password_123456789.sql` for **dev only** — never in production).
2. **SMS OTP provider** (e.g. Twilio/Notify.lk/Dialog) to enable real phone verification & public web deletion OTP.
3. **Cloudflare R2 credentials** (`CLOUDFLARE_R2_ACCOUNT_ID`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `PUBLIC_BASE_URL`) for live photo uploads.
4. **Cloudflare Turnstile** (`TURNSTILE_SECRET_KEY`) for production bot protection.
5. **Official Sri Lankan NIC conversion corpus** & registrar rules before approving live user verifications.
6. **Payment provider & Google Play Billing policy review** (kept dormant behind `FREE` lock).
7. **PDPA legal review** for privacy notice, retention durations, and deletion SLA copy.
8. **Android package ID & signing keys** for Capacitor Play release.

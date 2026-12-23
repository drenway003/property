# Property Book — Progress & Handover (`STATUS.md`)

**Date:** 2026-12-23
**Branch:** `main`
**Platform Mode:** `FREE` (enforced server-side and client-side; zero commercial payloads exposed)
**Design Lock:**
- `docs/design-reference/Property platform UI preview - Customer app.html` — SHA-256 `fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d` (UNMODIFIED)
- `docs/design-reference/Property_Book_Approved_UI_Reference.css` — SHA-256 `3b2858451c56fa6399d5ca07dbb49b68b30e6ae6f2fc020cedea965e6046e5d2` (EXACT EXTRACT)

## Phase Register (PB00–PB12)

| Phase | Status | Evidence / Notes |
|---|---|---|
| PB00 — Repo intake, design lock, decisions | PASS | Design assets locked and hash-verified; `AGENTS.md`, `STATUS.md`, Supabase runbook created. |
| PB01 — Foundation, canonical CSS, DB, RLS | IN PROGRESS | `packages/ui/styles/ui.css`, `packages/contracts`, `packages/i18n`, `db/migrations/0001..0006.sql`, `db/seeds/0001..0002.sql` ready. Awaiting owner to execute SQL migrations in Supabase SQL Editor (DB password/PAT not in `.env.txt`). |
| PB02 — Guest marketplace & browsing | PASS (Local) | Mobile & desktop feed (`/`), detail (`/listings/[slug]`), map (`/explore`), smart search (`/search`), trust profile (`/advertisers/[slug]`), Contact sheet, Share preview, Printable QR board (`/listings/[slug]/qr`). |
| PB03 — Accounts, identity & business | PARTIAL (Local/Sandbox) | Phone OTP UI (`/auth`), NIC validator (`/api/v1/identity/validate`), business enrollment draft (`/profile`). Real SMS OTP gateway & official registrar NIC conversion corpus remain BLOCKED pending owner selection/confirmation. |
| PB04 — Posting & media | PARTIAL (Local) | 8-step posting wizard incl. approved Room Sharing screen 04 (`/post`). Cloudflare R2 direct upload pipeline awaiting owner R2 credentials. |
| PB05 — Admin & trust operations | PARTIAL (Local) | Scoped admin console UI (`/admin`) with separate queues & FREE lock view. Staff MFA auth and live queue mutations await SQL migration & Supabase Auth config. |
| PB06 — Account deletion & privacy | PARTIAL (Local) | In-app & public `/account/delete` route + `/api/v1/account/delete` + atomic `initiate_account_deletion` SQL RPC. Worker purge & legal PDPA signoff pending. |
| PB07 — Toolbox & polish | PASS (Local) | Saved/follows/likes, EN/SI/TA switch, smart search >=80% benchmark, A4 QR board, safety & privacy pages. |
| PB08 — Commercial foundation & FREE lock | PASS (FREE lock) | `0005_commercial_dormant.sql`, `FREE` master guard, `/api/v1/catalog|checkout|membership|promotions` returning 404. Sandbox payment adapter pending provider selection. |
| PB09–PB12 | NOT STARTED | Full k6 load, security audit, production rollout, Capacitor Android AAB & Play release. |

## Open Decisions / Blockers
1. **Supabase SQL Migration Execution:** `.env.txt` provides `SUPABASE_URL`, publishable key, secret key, and JWKS URL — apply `db/migrations/0001..0006.sql` and `db/seeds/0001_districts_and_categories.sql` (and `0002_synthetic_dev_listings.sql` for staging only) via Supabase Dashboard SQL Editor.
2. **SMS OTP & Phone Provider:** Enable Phone Auth + SMS gateway (Twilio/Dialog/Notify.lk etc.) in Supabase Auth before production.
3. **Official NIC Conversion Spec:** Obtain registrar-sanctioned test corpus before enabling live user verification approvals.
4. **Cloudflare R2 Buckets:** Create `photos-public`, `uploads-temp`, `docs-private` and add credentials to server env.
5. **Legal / PDPA Counsel:** Review privacy notice, retention durations, and deletion SLA copy before public launch.
6. **Capacitor Android:** Owner to confirm production package ID (`lk.propertybook.app` placeholder) and signing keys.

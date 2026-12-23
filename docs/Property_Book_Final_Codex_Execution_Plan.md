# Property Book — Final Codex Development Execution Plan
**Version 2.1 • 23 December 2026 • Single authoritative development handover**

**Platform correction (owner-approved):** Build a conventional responsive Next.js website and a Capacitor Android application using the same React UI, API, authentication, CSS and business logic. No PWA, service worker, web-app installation prompt or separate PWA release. iOS may follow via Capacitor. This supersedes all earlier PWA references.

**Objective:** Develop and deliver Property Book rapidly in independently testable phases, using the approved UI and unchanged business requirements. Build the full marketplace and dormant commercial infrastructure; launch with FREE mode enforced on every surface. This is an execution specification, not evidence that the product has already been built or deployed.

## Part A — Codex execution instructions

### A1. Start here: owner-approved inputs and precedence

Use this document as the single plan. Part A governs implementation order, phase boundaries, gates and handoff; Part B contains the complete product requirements from the approved master plan. Part A replaces the illustrative slow calendar roadmap in Part B section 17; the remaining product requirements stay intact. If an inconsistency is discovered, stop the affected feature only, document it and follow the latest explicit owner decision.

Keep these existing reference assets alongside the plan in the repository:
- Original owner-approved rendered preview: Property platform UI preview - Customer app.html (11 customer screens).
- Extracted exact shared stylesheet: Property_Book_Approved_UI_Reference.css.
- SHA-256 of original HTML: fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d.
- SHA-256 of extracted CSS: 3b2858451c56fa6399d5ca07dbb49b68b30e6ae6f2fc020cedea965e6046e5d2.

Do not redesign an approved screen. The HTML is a visual reference, not a finished app. Build functional React components using its styles and scale, visually validate screenshots, and make required accessibility corrections without changing the design intent. Missing account/admin/billing screens use the same component library and need an owner visual review before public release. Retain original files unmodified in docs/design-reference; do not ship the preview bundler as application code.

### A2. Non-negotiable release contract

- Owner-controlled dedicated Property Book repo, DB, hosting, storage and secrets; never reuse KAGA production.
- TypeScript, Next.js/React, Node versioned API, PostgreSQL/PostGIS with Supabase, R2, Cloudflare, Firebase, phone OTP, Capacitor Android. Web and native consume identical API, UI components, theme and i18n. No separate Flutter rewrite. Use compatible stable tool versions pinned in lockfile, recorded after verifying actual dependencies.
- English/Sinhala/Tamil; mobile-first; exact approved blue flat design. Guests browse/search/map/call/WhatsApp/share free forever.
- One account for customer and advertiser; basic mobile OTP signup, email optional. Legal name/NIC/DOB only at posting/voluntary verification or relevant business request; validate both formats with confirmed reference rules; separate ownership verification. No raw public ID; no permanent ID photos.
- Independent user and property verification; free business enrollment, own private profile and separate staff roles, area scope at database and API. Every public listing reviewed.
- Genuine account deletion, not deactivation. Immediate unpublish/revoke, data purge and restricted justified exceptions; external website request entry and in-app entry.
- Complete Free Mode by default; server and client gates hide paid prices, catalog, routes, upgrades, checkouts, boosts, subscriptions and commercial signals. Never schedule automatic switch. Build commercial functionality in sandbox and gate production. Super Admin alone enables PAID; no charge without explicit consent. Listing privileges independent of plan; no payment for badges.
- No production release merely because UI renders: no unresolved critical/high defects, documented real integrations, privacy/legal signoff, external account/store approvals as applicable.

### A3. Fast execution protocol (use at every phase)

1. **Inspect first:** read this document, repo AGENTS.md, README, latest commit, git status, implementation register, phase handoff and test logs. If repo already exists, preserve working code and owner changes; don't reset/delete unrelated files. If no repo exists, initialize only within owner-approved project location. Start with first incomplete phase; do not regenerate finished sections.
2. **One phase per branch/PR or logical commit series:** phase IDs PB00–PB12 below. Base work on last verified phase; branch name e.g. feat/pb03-identity. If working locally without remote access, record local commits; do not claim PR/merge/push occurred. Keep worktree clean of unrelated changes. No destructive migrations or production deployments without owner authorization.
3. **Build a working vertical slice:** schema, authorization, API, UI, translations, loading/error/empty states, tests and documentation in the same phase. Don't build 100% UI as disconnected static placeholders first. Share components, contracts and fixtures. Implement functional actions; hide unavailable functionality rather than fake completion.
4. **Parallelize only independent work where supported/authorized:** after schema/contracts are locked, separate UI, API/worker and QA tasks with distinct file ownership. No simultaneous migrations touching same tables or shared tokens. Integrate at phase gate. One phase is not done until all dependencies pass.
5. **Test early:** targeted tests during development, changed-area integration/e2e and prior critical smoke tests at gate. Run full suite at integration/release. No skipping failed tests, disabling guards or weakening assertions to get green. Capture actual command, exit code, test count, logs, environment and commit. Use synthetic data; no real NICs, phone numbers, card data or production customer backups in tests.
6. **Report status accurately:** PASS = completed and actually verified; FAIL = tested and failed; BLOCKED = specific dependency; NOT RUN = no evidence. Sandbox integrations are not production verified. Screenshots support visual fidelity but don't prove authorization or workflow. Keep blockers separate from defects and continue independent work safely.
7. **Owner decision policy:** use reversible implementation defaults for noncommercial staging and local testing. Do not invent real SMS/payment credentials, official NIC conversion, production domain/package ID, prices, retention/legal commitments or live quotas. Record unresolved values in decision register; block only dependent production workflows. Never weaken privacy or Free Mode to work around a blocker.
8. **Handoff before ending session:** update status and next action in docs/progress/STATUS.md; record actual files, migrations, commands/results, decisions, remaining issues and commit SHA. Save code, not merely chat instructions. Next Codex session starts by reading the handoff and continues; do not redo completed work.
9. **Release control:** stable FREE default across all environments except explicitly authorized isolated paid test scenarios. Keep production passwords/keys out of git and public logs. No real payment, bulk SMS, destructive action, domain switch or public/store submission without appropriate owner authorization.

### A4. Repository, documentation and quality baseline

Suggested monorepo (adapt current repo only if necessary):
- apps/web — server-rendered website and customer/admin routes; apps/mobile — Capacitor client shell from shared React UI.
- services/api — Node /v1 contracts, business services, validation and authorization; services/worker — durable background processing.
- packages/ui — single canonical CSS and shared components; packages/contracts — OpenAPI/types/schema; packages/i18n — localization.
- db/migrations, db/seeds — versioned schema/RLS, fictional test fixtures; infra — environment/IaC templates; tests — integration, e2e, load and visual.
- docs/design-reference — immutable original HTML/CSS; docs/architecture — ADRs and threat model; docs/progress — phase register, decisions, actual status; docs/runbooks — deploy, restore, moderation, verification, deletion and incident response; docs/release — evidence and approval checklist.

Establish commands through repo scripts (names below are proposed, verify actual implementation):
- pnpm install --frozen-lockfile, pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm test:integration, pnpm test:e2e, pnpm test:visual, pnpm test:rls, pnpm test:load.
- Database reset/apply only on disposable local/staging databases; production migrations use documented owner-approved release path. CI uses locked dependencies, synthetic env, no live secrets. Tests can use local Supabase/Postgres and provider fakes; production adapters must be verified in sandbox or real approved environments before use.
- Every PR records schema/API changes, scope, security implications, UI screenshots, test commands and known limitations. No commit of generated credentials, provider private docs, user data, build signing keys or local environment files.

### A5. Rapid development schedule and dependency map

The fast plan uses **13 separately gated phases**, not a long waterfall. These are logical delivery batches, not guaranteed calendar durations. Codex should proceed continuously through engineering phases when their tests and dependencies pass. Real external integrations, official identity rules, legal review, user recruitment and store testing have external lead times; keep them running in parallel where possible, without bypassing gates. No estimate from the old human-team schedule is a commitment.

| Phase | Priority | Outcome | Prerequisite |
|---|---|---|---|
| PB00 | P0 | Repo audit, design lock, decisions, execution setup | Owner plan |
| PB01 | P0 | Monorepo, core UI/CSS, DB, RLS, API, CI, staging | PB00 |
| PB02 | P0 | Public marketplace, search/map, contacts and language | PB01 |
| PB03 | P0 | Phone auth, account settings, identity + business workflows | PB01; identity rules confirmed before production approval |
| PB04 | P0 | Property posting, media, room sharing, listing lifecycle | PB02–03 |
| PB05 | P0 | Admin scopes, all review queues, abuse, moderation | PB01–04 |
| PB06 | P0 | Complete deletion/privacy, retention, backup erasure replay | PB03–05 |
| PB07 | P0 | Saves, alerts, SEO, analytics, QR, full customer polish | PB02–06 |
| PB08 | P0 | Hidden end-to-end monetization with tested FREE lock | PB01, PB03–06; implement in sandbox |
| PB09 | P0 | Integration, security, performance, visual and recovery QA | PB00–08 |
| PB10 | P0 | Production-readiness, staff operations, controlled web launch | PB09 + owner approval |
| PB11 | P0 | Android native packaging, internal/closed test, release | PB09; production release after PB10 and store approval |
| PB12 | P1/future | Free-mode growth, district expansion, future deliberate monetization/iOS | PB10–11; separate owner decision |

Fast concurrency recommendation: PB02 and PB03 can proceed after PB01 contracts; PB05 admin scaffolding can start with PB03/PB04; PB06 data-inventory/deletion contract starts in PB03; PB08 flags/commerce schema start with PB01 and sandbox adapters in parallel after contracts; PB11 Capacitor technical spike begins in PB00, integration begins while PB09 tests run. Integrate at prerequisites, never call parallel partial work a completed phase. No need to wait 1–2 years to build paid code; wait to activate it.

### A6. Detailed phase cards — execution, test and exit instructions

#### PB00 — Repository intake, approved design lock and decisions
**Goal:** Remove ambiguity before coding and make the plan resumable.
- Locate approved owner repo, branch, account boundaries, existing code/CI; no unrelated refactor. If new repo, record empty baseline.
- Import immutable design assets, check hashes, list all 11 screens, extract existing token/component mappings. Capture baseline screenshots at mobile and desktop sizes if rendering is available. Identify missing screen flows and Free Mode corrections; no new aesthetic.
- Confirm framework and Capacitor approach with minimal proof-of-concept for shared shell/API, SSR vs packaging boundary and app links.
- Make decision register: NIC official format/conversion and review evidence, company docs, quota/expiry/retention defaults, providers, owner domain/package ID, operational staff, billing and store policy. Stage with explicit synthetic/disabled values; owner selects production values.
- Create phase register, architecture ADR, privacy data map outline, threat model, acceptance matrix AC-01–18 from Part B.
**Gate:** approved scope and asset hashes recorded; working repository and next task identified; no destructive changes. **Handoff:** STATUS.md, decisions and design snapshot reference.

#### PB01 — Foundation and centralized design implementation
**Goal:** Establish reusable and secure plumbing.
- Initialize compatible TS, Next/React, Node API, packages, localization, DB/worker, lint/format/typecheck, CI and environment schema. Separate local, stage, production. No KAGA connection.
- Import approved CSS as single production token source; build reusable buttons, cards, chips, tabs, forms, sheets, badges, nav, table and error/loading states. Set responsive breakpoints and trilingual fonts. No gradients; preserve exact visual style.
- Create schema migrations for account/profile/roles/districts/listings and protected verification metadata, audit/outbox, settings/flags and deletion status foundations; version later schema additions by phase. RLS by ownership/staff district. Deny all paid paths/config by default even before commerce UI exists.
- API conventions, health checks, errors, idempotency, safe public projections, test seed Colombo/Kandy and synthetic listings; R2/SMS/map interfaces configured but not falsely live. Staging deployment only if authorized.
**Gate:** install, build, lint, types, basic CI green; DB migrations and cross-district RLS tests pass; no production creds, CSS screenshot baseline established. AC-06 subset, AC-10 foundation, AC-15. **Handoff:** component catalog, migration and CI evidence, API contract and env setup.

#### PB02 — Guest marketplace and customer browsing
**Goal:** First functional public web vertical slice.
- Home, property card/detail/gallery, segment filters and sharing feed, location/type/price/category filters, sorting/pagination, smart search chips/recovery, map with permission/approximate geo, advertiser trust profile, WhatsApp/call/share actions; SSR link metadata and not-found.
- Use database query and public safe projection; approved active listings only and no raw contact until permitted tap. Guests need no account. Public pages show no paid offers, prices (other than property prices), premium signals or commercial API payload. Use synthetic fixture listings only in dev/stage.
- Localized labels, responsive layout, safe mobile bottom nav and contact sheet; map adapter and manual fallback.
**Gate:** AC-01, AC-09 partial, AC-15 relevant screens; search filter correctness, removed listings hidden, contact rate limit, no private location/NIC, mobile/desktop snapshots. **Handoff:** browse URL/build, screenshot/test evidence, map provider issues.

#### PB03 — Accounts, identity and business
**Goal:** One account and complete verification request foundation.
- OTP request/verify/resend, secure sessions, login/logout/recover/change phone, basic signup (name/mobile/language, optional email), settings, protected route return, guest navigation. Staff auth/MFA backend and permissions, no duplicate account on business upgrade.
- NIC first-post gate, legal name/DOB, official old/new validator and authoritative conversion tests before approving real verification; canonical protected HMAC duplicate detection/atomic uniqueness, masked display and secure recovery. Identity ownership review separate from syntax; no permanent photos.
- User and property case models, statuses, protected private evidence if necessary, external call/video/meeting metadata checklist; no integrated video/recording. Business direct enrollment/upgrade, individual/registered categories, authority/application states.
- Account deletion status, data inventory, session revocation hook and API contracts early; finish full deletion in PB06.
**Gate:** AC-02/03/05 and AC-04 request flow; no raw ID in public/client logs, every identity and business state enforceable, concurrency test. If official validator/provider missing, real approval/OTP integration remains gated and marked BLOCKED, local simulation not production verification. **Handoff:** auth flows, privacy data map, evidence checklist issues and contracts.

#### PB04 — Posting and media
**Goal:** Complete customer listing lifecycle from private draft to reviewed publication.
- Eight-step posting, categories and room fields, draft resume and preview, server entitlement, identity/business eligibility before submission, idempotency and revision/version state.
- R2 private raw/processed uploads, authorized signed URLs, type/size/EXIF validation, 3–15 photos cover/reorder, image variants, duplicate flags, approved media publication only.
- Sharing beds/availability atomic, price/unit, map privacy, contact verified preference; My listings pending/rejected/edit/renew/paused/sold/rented/expired. 45-day configurable expiry plus confirmation; material edits review, preserve approved revision when safe.
- Admin review API transaction and minimal reviewer UI for immediate end-to-end demo; PB05 expands full operations.
**Gate:** AC-07/08; unverified cannot submit, draft private, unapproved media private, quota race, revision, rejection/resubmit and unavailable route tests. **Handoff:** posting demo and R2/config test evidence, migration/worker notes.

#### PB05 — Admin and trust operations
**Goal:** Fully working Super Admin and scoped operational admin management.
- Staff MFA/idle timeout, central/area/support/finance grants, district assignments, least privilege and scoped data exports, cases and dashboards, reviewer claims and conflict-of-interest.
- Separate listing/user/property/business verification queues; approval/rejection/correction, external verification outcomes, blue and green badges, expiry/revoke/appeal. Do not grant badges via plan. Property badge optional after ordinary approval.
- Reports/moderation abuse, warnings, credible report threshold, scoped suspension/appeals, categories/locations/noncommercial feature flags and audit. Finance has no identity access; monetization controls built PB08.
- Triage queue timers, escalations, multilingual reasons, admin screen visual conformance, staff guide.
**Gate:** AC-04/06/18; role/IDOR/RLS tests incl direct API and files, audit records/redaction, state races and separate badges; normal review workflow tested. **Handoff:** permission matrix actual tests, admin runbook, queue and case diagrams.

#### PB06 — Account deletion and privacy (launch-blocking)
**Goal:** Privacy rights function end to end.
- Settings > Privacy > Delete account and public web request route with OTP/secure recovery and optional reason. Explain loss and exceptions, clear confirmation. No NIC burden on never-verified account.
- Atomic account deletion request, immediate unpublish listings/business, revoke sessions, stop notifications, cancel future billing via interface when applicable, invalidate search/caches/QR. Idempotent worker tasks to delete data, media/variants, evidence, auth, relations and processor copies; retain only documented exception.
- Deletion tracking/support queue, minimal receipt, failure/retry/alert, completion notice, limited legal-hold isolation, regular purges, backup restore replay; proposed 30-day target subject to approval. Re-registration and justified fraud markers.
- Privacy pages, data inventory, retention/deletion policy and external URL reference. Generic secure stub of billing cancellation is tested with fake provider until PB08 implements actual adapter and retests; never ship stub in a live paid service.
**Gate:** AC-13/14; guest/API/search/CDN affected content inaccessible, session revoke, no private files, backup replay, failure retries, business deletion, provider cancellation retest in PB08 and PB09. Legal review required before production. **Handoff:** privacy inventory, deletion runbook and verification screenshots/worker proof.

#### PB07 — Complete customer toolbox and marketplace polish
**Goal:** Finish all original launch features with a consistent customer experience.
- Saved properties/follows, saved searches, personalized alerts, notification center/preferences, SMS/push templates and scheduling (native app push), network error and retry states, contact/view/save aggregates and 30-day performance.
- Finish multilingual smart search benchmark, map/draw clustering and manual fallback; To Let A4 QR board with opt-in public phone, stable safe link and unavailable state; listing reminder/expiry.
- SEO canonical/sitemaps/share previews, language switch and long labels, empty/error/offline states, loading and slow network. No private contact or content in metadata, no paid catalog/teasers.
**Gate:** AC-09 and AC-15 full approved customer design; alerts opt-out, QR scan, stale content invalidation, data privacy, actual server data and analytics semantics. **Handoff:** all customer screen mapping and automated test reports.

#### PB08 — Commercial foundation, Super Admin controls and FREE lock
**Goal:** Implement all future income features securely without customer discovery or charge during Free Mode.
- Plan/version/entitlement ledger, registered paid-mode allowance configurable 1–2, extra listings, Business Plus/Pro, complimentary grant, configurable prices/validity/photos/analytics/boosts/featured and feature flags. Business status independent.
- Admin-only pricing content, mode switch with MFA and audit, sandbox payment intent/order/verified webhook/refunds/invoices/reconciliation/cancel, subscription transitions, quotas and promotions ledger. Provider abstraction, policy-compliant future store purchase integration; final live provider selection pending if owner hasn't chosen one.
- FREE master overrides; server rejects routes/purchases/renewals, no customer pricing/catalog strings or cached payload, no commercial messages/upsells, cache invalidation and stale-client fail closed; disable provider renewals when applicable. Historic receipts/refunds handled securely without marketing.
- Authorized staging PAID→FREE rollback, explicit consent, no auto-enrollment, grandfather/transition policy configuration; no scheduled activation. Retest paid-account deletion and cancellation on provider sandbox.
**Gate:** AC-10/11/12 plus AC-14 paid branch; API, HTML/SSR/client hydration/browser and native caches, public sitemap, Android route simulation, provider event and scheduled-job tests. Real charge forbidden. Production FREE by default. **Handoff:** mode matrix, commerce test evidence, commercial admin manual, provider/store decisions and remaining activation blockers.

#### PB09 — Full integration, hardening and release candidate
**Goal:** All engineering launch blockers are resolved or clearly identified.
- Integrate changes in one release branch; apply migrations to disposable DB and authorized stage, test rollback/forward repair. Run full lint/types/build/unit/integration/e2e/RLS; AC-01–18, Android-specific actual device tests in PB11.
- Threat model/security sweep: OTP replay, auth recovery, IDOR, SQL/input/upload, secrets, cache leak, cross-district/role bypass, price spoofing, forged webhook, concurrent quotas, user deletion and stale restoration. Security scan results reviewed, no critical/high defects.
- Load k6 on authorized nonproduction: browse, post upload, admin + jobs; p95 feed <400ms, map <500ms, error <1% targets; record actual traffic baseline and resources. Test slow devices/network, permissions, provider failure and recovery.
- Visual regression approved 11 screens and new screens; accessibility/contrast/tap/keyboard/safe-area/languages. Owner review missing designs, not a redesign.
- Monitoring/alerts, backups and actual restore with deletion replay; CDN visibility, fake provider vs actual integrations, production config safe defaults. Freeze release candidate only after gate.
**Gate:** no fabricated pass, all P0/P1 engineering defects closed or release withheld, no critical/high security findings, required gate evidence. Legal/provider/store decisions may still block public deployment. **Handoff:** signed-off candidate commit, QA report, security/restore evidence, explicit blockers.

#### PB10 — Website controlled launch
**Goal:** Launch the approved marketplace in FREE mode in Colombo and Kandy, not a public mockup.
- Owner authorizes live domain, provider accounts, privacy/terms, staffing and legal review, backup retention, default quotas and operational support details. Configure real email/SMS, maps, storage, monitoring if approved; test real integrations using authorized accounts.
- Set up secure production env and migrations, feature flags FREE, paid secrets/renewals disabled; DNS, TLS, cache, health and monitoring; real deletion URL and data disclosures. Non-production fixture/test identities never promoted.
- Run production smoke with authorized test records; safe cleanup and rollback runbook. Train reviewers, invite legitimate owners/agents and enable launch districts only when staffed. Do not manufacture listings or traffic.
- Controlled rollout, incident triage and feature flags for noncommercial modules. Track supply/quality, not a required number of fake listings. Public availability only after approval.
**Gate:** owner/legal/provider prerequisites, real smoke and backups verified, no paid routes; release approved, documented production URL and commit if actually deployed. Otherwise mark ready-to-deploy or blocked. **Handoff:** deployment runbook, operations handbook, launch metrics/dashboards.

#### PB11 — Android Capacitor and Play release
**Goal:** Native app same product and control plane, polished and compliant.
- Reuse approved UI/components and shared API/auth, Capacitor shell, secure storage and app links, photo picker/camera, notifications, share, WhatsApp/dialer, keyboard/insets, hardware back, safe network error recovery, resume and low-memory behavior.
- Android package ID (owner confirmed), app icon/name, splash and permissions, signing setup with owner-controlled keys, versioning, reproducible signed AAB (not claim until built and verified).
- Verify free mode current/stale clients, app deletion plus web deletion link, Data safety, privacy/terms, app access instructions, current Play requirements and user testing obligations; adjust future payment integration to actual store review before paid launch.
- Internal then closed testing per console requirements; fix crash/regression, use authorized testers/physical devices, not just emulator. Submit/publish only with owner authorization and record actual console status.
**Gate:** AC-17 plus AC-01–18 relevant native paths; real devices, verified AAB and signing, Play prerequisites, external approval; if store/account blocked, deliver verified artifact and exact next action, not false published claim. **Handoff:** Android build/release notes, test matrix, actual track/status and AAB checksum.

#### PB12 — Operations, growth and optional later phases
**Goal:** Keep marketplace free for 1–2 years or longer until explicit decision.
- Monitor legitimate supply, queries, contact taps, fraud/appeals, deletion completion and system performance; quarterly restore tests and incident drills; expand districts only with staffed permission scopes.
- Never auto-activate payment. Before paid launch, owner approves actual pricing, provider/store acceptance, terms, tax/accounting, existing-user notice/grace, cancellation/rollback and customer consent. Re-run AC-10–12 with current apps; unlock selected services through Super Admin only. If mobile billing requires new reviewed integration or app release, complete it before activation.
- iOS from same UI/Capacitor after separate approval, current Apple policies, native tests and account deletion, review/billing rules. Developer pages, lead packages, team accounts, advanced features postponed.
**Gate:** growth is ongoing, not a development blocker for initial release; paid/iOS are independent owner-authorized release projects. **Handoff:** metrics, changes, decisions, future activation checklist.

### A7. Phase report template — update at every completion or interruption

Record in docs/progress/STATUS.md. Include previous handoff links instead of copying stale summaries.

| Field | Required record |
|---|---|
| Phase / commit / date | Exact PBxx, branch and commit; timestamp |
| Status | NOT STARTED / IN PROGRESS / PASS / BLOCKED / FAIL |
| Implemented | Actual changes, routes, screens, migrations, workers |
| Tests | Exact command, results, evidence paths, failures and NOT RUN |
| UI | Approved screenshot comparison, new screens pending review |
| Security/privacy | RLS/permissions, sensitive logs, FREE and deletion impact |
| External | Fake vs sandbox vs real tested provider, missing credentials/approval |
| Risks / decisions | Open decision ID, safe interim action and owner needed |
| Next | First incomplete task, prerequisites, exact next phase |

Maintain a simple implementation register by phase with links to actual evidence, not just percentages. A local test pass does not imply deployment. Phase gates may be marked partial only with explicit blockers, not complete. Critical cross-cutting checks (FREE, auth, scope, publication, deletion) rerun after changes that touch their contracts.

### A8. Copy-and-paste Codex starting / continuation instruction

> Act as the senior full-stack engineering lead for Property Book. Read the complete Final Codex Development Execution Plan, original approved HTML and extracted CSS in docs/design-reference. Inspect the current repo, git state and progress register first. Start at PB00 if new or the first incomplete phase if existing. Implement the selected phase completely, including schema/API/backend enforcement, functional responsive UI in the approved design, English/Sinhala/Tamil, tests and documentation. Use the single shared CSS and customer identity model. Preserve Free Mode, privacy, district authorization and account deletion. Do not redesign, rebuild passed modules, use KAGA production, add placeholder live functionality, invent provider credentials or activate commerce. Use synthetic local/staging data. Run tests and record actual results, fix failures, update STATUS.md and commit scoped work. Continue to the next unblocked phase when its gate is satisfied. Stop only the affected action for missing owner approval, real credentials, official NIC rules, legal/provider/store requirements or a safety blocker; proceed with independent development safely. Do not deploy to production, submit to a store, make real charges or send bulk messages without the required authorization. Report exactly what is working, what is tested, what remains blocked and what to do next.

For a fresh Codex session use: “Continue Property Book from docs/progress/STATUS.md using the Final Codex Development Execution Plan. Start the first incomplete phase; do not repeat passed work. Fix and test before marking complete.”

For parallel Codex tasks, explicitly provide phase ID, file scope and contract, and require integration before phase pass. Do not let two tasks edit the same migration, token file or lockfile at once.

### A9. Final delivery and acceptance checklist

- [ ] Original 11 approved UI screens are visually preserved; additional screens reviewed; central CSS only.
- [ ] Secure production account, identity/business/verification, all public listing controls, guest and advertiser workflows.
- [ ] Scoped staff auth, RLS, audit, support, reporting and verification queues.
- [ ] Actual in-app and independent website account deletion, purge and backup replay.
- [ ] Hidden commercial infrastructure passes FREE/PAID/FREE tests; production FREE, no real paid access or renewal.
- [ ] Website, actual configured providers, monitoring, backups, documented release/rollback; no real fixture data.
- [ ] Signed Android AAB and store readiness/approval evidence when authorized.
- [ ] Source/commits, CI logs, API/schema, setup docs, localization, tests, staff+owner handover and open decisions recorded.
- [ ] Owner sign-off on release; no unresolved launch blockers or unverified claims.

---

## Part B — Full approved product specification

The following is the previously completed master plan. Its technical/business specification and AC-01–18 apply to all phases. Its Section 17 calendar estimates are historical planning context only; use the PB00–PB12 execution sequence above.

# Property Book
## Master Development Plan & Engineering Handover
**Version 1.0 • 23 December 2026 • Sri Lanka**

**Purpose:** Single implementation specification for the customer website, Android application, central and district administration, verification, account deletion and future commercial services.

**Authority:** This document merges the original “Sri Lanka real estate platform: complete plan” (21 December 2026), the owner's latest Final User Management and Monetization Plan, and the approved “Property platform UI preview - Customer app.html”. The newest account and monetization decisions supersede conflicting older instructions. The approved customer UI and CSS are the visual baseline. This is a development specification, not confirmation that software, legal compliance or app store approval has already been completed.

**Delivery principle:** Build the full technical foundation, including billing and configurable entitlements, before launch. Release the marketplace in completely free mode; monetization must be impossible to discover or purchase until intentionally enabled by the Super Admin.

## 1. Product charter and scope

Property Book is a mobile-first Sri Lankan real estate classified marketplace. Buyers, tenants, landlords, owners, agents, developers and businesses use the same marketplace. Property Book connects people; it does not take possession of rent, deposits or purchase money, or act as an escrow service.

- Launch districts: Colombo and Kandy, then expand district by district using independently enabled location settings.
- Public property browsing, searching, calling and WhatsApp contact remain free forever, without compulsory registration.
- English, Sinhala and Tamil from day one; prices in LKR, local units such as perches, and Sri Lankan mobile-number formatting.
- Launch the responsive website first, Android through Capacitor next; iOS from the same interface later. One shared frontend and one central design system.
- Every publicly published listing must pass moderation. Identity verification is needed before a customer can post; property verification is a separate optional trust check.
- No commission on offline property deals. Paid advertising services may generate future income, never the ability to contact an advertiser.
- Initial free period target: 1–2 years or longer. No date-based activation, countdown, teaser or automatic charge.
- Out of v1: in-app messaging, integrated video calls/recording, rent collection, escrow, virtual reality tours, AI valuations, customer ratings and loyalty points.

### Approved decision reconciliation

| Older plan | Final binding requirement |
|---|---|
| Six roles with a separate advertiser tier | Five main user types; central, area, support and finance are permission-scoped Admin subtypes; advertiser is a capability, not a separate login. |
| NIC/selfie upon registration; email confirmation required | Name/mobile OTP/language at basic signup, optional email. NIC and DOB only when first posting or applying for identity verification/business status. |
| Registered users may immediately post two listings | Users may draft; posting for approval requires completed identity ownership verification. |
| Fixed verification document uploads | External admin checks; temporary supporting documents only where necessary; no permanent NIC photos or video recordings. |
| Paid business membership required | Business account available at no cost in Free Mode; account type independent from plan. |
| Free for 0–6 months, paid automatically thereafter | Free 1–2 years or longer, only deliberate Super Admin activation. |
| Three owner listings, three paid tiers, fixed example prices | Paid-mode registered allowance 1–2 configurable; Plus/Pro configurable, no fixed prices/limits. |
| Paid verified-business badge | Verification evidence and badge are independent of payment. |
| Certain edits bypass review | Material public changes require moderation; safe metadata changes may be automatically accepted under rules. |
| All mockups previously described as supplied | Actual uploaded reference includes 11 customer screens; remaining account/admin screens must follow same CSS and receive owner acceptance. |

## 2. User model, permissions and account lifecycle

Five principal user types:

| Type | Responsibilities and scope |
|---|---|
| Super Admin | Owner-level business, staff, financial, security, platform and monetization control. |
| Admin | Operational management; permission-scoped central, area, support or finance staff. |
| Guest | No account required; browse, filters/maps, property detail, profile, safe call/WhatsApp contact and share. |
| Registered Customer | One account for buyer and advertiser activity; saves, follows, alerts, profile, drafts, posting rights after verification. |
| Business Member | Direct enrollment or upgrade within an existing customer account; business profile, eligible listings and analytics; not intrinsically paid. |

**Separate dimensions:** authentication identity; customer profile; posting eligibility; business status; user verification; property verification; membership entitlement; account status. Never encode these as one role enum or infer verification from subscription.

### 2.1 Guest and customer permissions

| Action | Guest | Registered | Identity-verified customer | Business Member |
|---|---|---|---|---|
| Browse, search, view details/profile, map, contact, share | Yes | Yes | Yes | Yes |
| Save across devices, follow, receive saved-search alerts | Sign in | Yes | Yes | Yes |
| Start property draft | Sign in | Yes | Yes | Yes |
| Submit property for moderation | No | Verify first | Yes, within allowance | Yes, if representative verified and business approved |
| Apply for optional property verification | No | After eligible listing | Yes | Yes |
| Manage own ads, performance, renewal, sold/rented | No | Own eligible drafts | Own ads | Own business ads |
| Create business profile | Sign in | Apply/upgrade | Apply/upgrade | Manage |
| Purchase paid service | No | Never in Free Mode | Only when enabled | Only when enabled |
| Delete own account | No account | Yes | Yes | Yes |

### 2.2 Signup, login, recovery and session control

1. Language selection; guest mode is prominent and usable immediately.
2. Registration collects full name, Sri Lankan mobile number (normalize to international E.164 form), chosen language and optional email. Show privacy notice and terms acceptance with version, timestamp and appropriate consent controls; marketing opt-in separately, never preselected.
3. Send SMS OTP through approved gateway; one-time, short-lived, bounded attempts, resend cooldown, rate limiting per device/IP/number and bot challenge. Return neutral errors to avoid account enumeration.
4. Verify OTP, check uniqueness, create random internal UUID and profile, issue session, return to intended action. Do not ask for NIC, DOB, home address or business information.
5. Subsequent login uses verified phone and OTP. Optional Google or email sign-in from original plan is secondary and must link to existing phone-verified account (no duplicate accounts, no automatic trust in matching names). Email is not mandatory.
6. Profile settings support full name, language, optional email, contact visibility and notifications. Changing primary phone requires strong reauthentication and proof of new number; recovery from lost SIM goes through support and documented identity ownership checks rather than creating a new verified account. Significant identity changes require review; public trading/display name may differ from legal name.
7. Sessions rotate securely, log out all devices on request, revoke on deletion or security suspension. Web uses secure HttpOnly session cookies with CSRF safeguards; Android stores sensitive credentials in native secure storage, not unencrypted web storage.
8. Keep guest browsing available despite auth outage, except where live safety checks are unavailable. Store guest preferences with minimal data; transfer saves on signup only with user choice.

Account states: active, restricted (specific capability), suspended, deletion requested, deletion in progress, deleted. Verification flags do not overwrite account state. Prevent restricted or deleted identities from performing affected actions on server regardless of client UI.

### 2.3 First property posting: protected Sri Lankan NIC verification

When Post is selected, an unverified registered customer may create a private draft and then enters the identity gate before submission. A customer may also voluntarily request user verification without posting.

Collect full legal name, NIC, DOB, confirmed mobile, own/agent/developer/company advertiser category. Explain why, retention and who may access information. Use distinct fields, explicit validation feedback and masked summaries.

- Implement a dedicated server-side validator for old and new NIC formats. Normalize case and incidental whitespace; validate expected structure, encoded birth year and day-of-year rules; reject impossible dates, invalid codes or mismatched DOB. Test leap-year cases, sex-marker offsets and legacy suffixes with authoritative samples. Obtain the exact official conversion specification and sanctioned examples before production; do not guess at conversion or assume a mathematically valid number proves identity ownership.
- Canonicalize equivalent old/new forms using verified conversion rules. Create an HMAC/keyed fingerprint with a dedicated protected secret and unique database constraint; use transaction-safe conflict handling to prevent parallel signup/verification duplicates. Do not use unsalted SHA hashes of enumerable NIC numbers. Store raw NIC/DOB only if a justified documented verification purpose requires it, encrypted in restricted storage, for a bounded period.
- Match DOB against encoded birth data; uniqueness applies to verified personal identity across personal/business membership. If a duplicate is detected, do not reveal the existing account holder; offer secure recovery or human review. Handle disputed identity and recycled phones without exposing another account. Legacy conversion ambiguity routes to manual review.
- Validation is not verification. Admin confirms actual identity ownership via approved evidence/checklist using external call, WhatsApp, external video or arranged meeting. Never record the call inside Property Book; instruct staff not to keep ID photos on personal devices.
- Posting remains blocked while review is pending, returned for more information, rejected, expired or revoked. Approved account gains blue Verified User/Verified advertiser badge and advertiser capability; no second authentication database.
- Only approved authorized reviewers may view necessary information. Mask identifiers in account UI; never show NIC or DOB on profiles, listing, share previews, public API, URLs, analytics, SMS or ordinary logs. Random internal IDs and public slugs are separate.

### 2.4 Business enrollment and continuity

Business status: none, draft, submitted, under review, additional information required, approved, rejected, suspended, closed. It is independent of paid plan and personal verification.

- Direct registration begins with the same personal mobile-OTP identity; existing customer uses Become a business in the profile.
- Individual agent/trader: legal personal name, NIC and DOB via prior identity process, verified mobile, trading name, business registration number if one exists.
- Registered company/agency/developer: legal business name, registration number, business contact/details, authorized representative's name, NIC, DOB, verified phone and evidence of authority. Review the business registry details using an approved process. Without registration number, only individual business status; no registered-company claim.
- Apply unique normalized registration-number rules; avoid duplicate business profiles. Business representative verification does not mean property ownership. Approving a business can add a clearly factual business status label, never a paid trust badge.
- Preserve user UUID, listings, saves, follow relations, history, existing verification, notifications and contact information. Business profile links to same user. No duplicate account or mandatory subscription.
- v1 one authorized account operates a business profile; multi-staff/team access, transfer of company ownership and delegated listings require later explicit approval and security design. Business closure alone does not delete personal account; unpublish business ads, preserve personal data and prompt for appropriate plan/representative transition. Account deletion covers associated business profile unless lawful organizational records or authorized transfer apply.

## 3. Staff administration, district authority and accountability

Five main user types remain unchanged; staff subtypes implement least privilege. Use separate staff identity/access from customer-facing roles (an admin posting personally uses normal customer verification and cannot review own listing).

| Action | Super | Central | Area | Support | Finance |
|---|---|---|---|---|---|
| Create/remove staff; assign permissions/districts | Yes | No; propose | No | No | No |
| Review listings/identity/business/property | Yes | Across assigned platform scope | Own assigned districts/cases | No | No |
| Manage customers and moderation | Yes | Yes | Own scope; temporary suspension/escalate global case | Reports and tickets only | No |
| Revoke trust badge | Yes | Authorized | Own case, escalate cross-district impact | No | No |
| Manage taxonomy/locations/noncommercial flags | Yes | Delegated | Propose | No | No |
| Assign existing packages/complimentary entitlements | Yes | With explicit permission | With explicit permission only | No | With explicit permission |
| Create/edit/hide package, pricing page, global allowance or paid mode | Yes | No | No | No | Read only where needed |
| Payment/refund/invoice/reconciliation | Yes | With explicit permission | No by default | No | Authorized |
| Full audit logs | Yes | Scope-limited | Own authorized actions | Own actions | Own actions |
| Process deletion request | Yes | Designated privacy staff | Refer | Verify intake, no sensitive docs | Retention exception only |

Staff dashboard: separate secure route/domain, MFA required, 30-minute idle timeout, unique individual staff accounts, restricted role creation and step-up authentication for high-impact decisions. Scope both API and DB access; use explicit district assignment table, row-level security (RLS) and tests for direct object ID guessing, all exports and bulk operations. Listing scope derives from listing district; identity case assigned to one reviewer district/central queue independently, not every district where user posts. Staff must not retrieve unrelated user documents.

- Central dashboard: customer/listing counts, supply/demand, review queue ages by district, fraud, flagged cases, system health, free/paid settings (Super only), revenue reports if authorized.
- Area dashboard: oldest-first pending listings, independent user/property/business queues, reports, local advertiser history, daily performance and escalations. No cross-district bulk access.
- Listing review: preview, compare versions, checks, approve/reject/request correction, canned reason in three languages, conflict-of-interest reassignment. Never self-approve or approve relative's case.
- Targets: ordinary listing review within 24h; identity review within 48h; scam first response within 12h; cases waiting 48h escalate centrally. Targets are internal service goals.
- Every role/scope assignment, identity document access, approval/rejection, badge, suspension, deletion, payment and settings change creates append-only audit event with actor, action, object, time, reason, redacted old/new values and request ID. No raw NIC, OTP, passwords or full payment credentials in audit.
- Concurrency: claim case with timeout, optimistic revision/transaction to prevent double review, author cannot be approver. Appeal requests route to another qualified reviewer.
- Customer notices clearly state decisions, fixable action and appeal route. Staff cannot impersonate customer or access account without consent and documented audited procedure.

## 4. Independent verification systems

### User badge (blue)

Confirm identity ownership, not ability to pay or real-estate title. Statuses: not requested, pending, under review, additional information required, verified, rejected, revoked, expired. Suspension is account state, not a verification status.

### Property badge (green)

Independent of user badge and listing approval. An approved ordinary ad from an eligible advertiser may be published without a green badge. To request property verification, select listing, provide relevant proof such as ownership/authorization, address evidence and consistent map location/photos. Authorized agent must demonstrate permission to advertise. Admin checks evidence and may refer complex titles centrally. Do not claim title insurance, legal ownership guarantee, survey or valuation.

### Common workflow

Request → validation → pending → assigned reviewer → under review → external verification if needed → verified / rejected / additional info. Customer may return corrected evidence; admin can revoke or expire approval with reason. Show blue and green independently in feed/detail and profile. User badge appears only for current verified identity; green badge only for matching approved property version. Public badge text explains what was checked.

- External call/WhatsApp/video/meeting is arranged by admin outside the product, no embedded calling/recording. Case record: request ID, evidence types, checklist, reviewer, contact method, date, outcome, minimal note, expiry and reason. The platform should not retain full conversations or recordings.
- Private upload only when needed: short-lived links, restricted reviewer permissions, encrypted storage, no permanent NIC photos. Original proposal 90 days approved/30 days rejected becomes maximum provisional retention **only if justified**; prefer immediate deletion after adjudication/appeal need. Exact duration approved by privacy/legal reviewer. Remove temporary files when case is resolved/expired; document deletion job with audit receipt.
- User verification review target renew every 12 months (configurable), reminder before expiry. Identity expiring blocks new submissions; policy for existing active ads should remove stale badge and apply configured grace/review with notices. Material property address/ownership changes reset green badge and re-review.
- Proof requested for property is minimized, separately retained under appropriate policy. Support/finance cannot view private files. No public search for NIC or certificate numbers.
- Fraud allegations alone are not proof; case review and appeal. Paid benefits must never accelerate or buy a badge.

## 5. Customer account deletion, privacy rights and data lifecycle

**Mandatory launch feature: permanent deletion, not simply logout, deactivate or suspend.** Customer can access Settings → Privacy → Delete account on website/Android; dedicated public website route /account/delete allows verified request after uninstalling app. Link that actual URL in Google Play Data safety form. Future iOS also offers in-app initiation.

### Customer experience

1. Show clear consequences: public listings and profiles removed, business account affected, saves/follows/alerts and history lost, verification reset, sessions closed; explain billing/refund handling and any legally justified data retention. Allow export or cancellation of process before final confirmation, not a mandatory barrier.
2. Reauthenticate by recent OTP/secure recovery. Never require NIC from a never-verified account just to delete. Optional reason (skip allowed). User deliberately confirms, e.g. typing DELETE or equivalent localized confirmation plus a destructive action. Confirm only once after clear warning; no retention promotions or forced support call.
3. Create idempotent deletion request and receipt/reference, mark account deletion pending atomically, revoke active sessions/refresh tokens, block posting/profile access, unpublish all listings and business visibility, stop ads, notifications, saved alerts and future billing. Purge cached pages, CDN media authorization and search index; invalidate QR destination with unavailable/deleted status.
4. Background deletion worker removes account-linked personal data including profile, auth factors, identities, verification files/results, listing drafts and media, saved items, contact events where identifiable, follow links, device tokens, notification preferences, customer support attachments, and service-provider copies where applicable. Preserve only minimal exception records with purpose, authority, owner and expiry; anonymize statistics only if genuinely non-identifying.
5. In Paid Mode, cancel future renewals and outstanding unpaid orders; handle refund/available service balance per disclosed terms and store/provider capability. Do not make an active subscription a reason to refuse account deletion. Provide a safe store subscription management route if cancellation requires the user; financial exception retention independent of deleted account.
6. Target completion within 30 calendar days (proposed product SLA); hide public content immediately, process applicable third-party and backup expiry, communicate progress/delay/exception and completion through verified contact or request-status page. Do not promise instant deletion from external recipients, caches or immutable backups. Backups age out according to documented schedule; restoration reapplies deletion ledger before traffic resumes.
7. Finalize tombstone with minimal non-identifying request reference and timestamps; destroy secrets/links. Re-registration creates a new account, not a silent restoration. Retaining keyed identity/phone markers after deletion for specific fraud/legal purposes requires documented basis, limited duration, access restriction and notice; otherwise delete them. One-account uniqueness while active never justifies permanent blacklist of all former users.

### Deletion operations

States: received → verified → access revoked/unpublished → purging → completed; exception/manual review and retry states; never silently discard failed jobs. Privacy staff sees queue, due dates, scoped exception categories, job progress, completion and audit. A legal hold retains only required items in restricted isolated storage; remaining data must be erased. Receipt must not expose sensitive fields. Admin deletion of policy-violating listing is separate from customer-requested deletion. Admin may assist authenticated customer; no arbitrary deletion by ordinary area staff.

| Data | Standard behavior / proposed retention |
|---|---|
| Public listing/profile and search references | Remove immediately on account deletion or policy hiding; invalidate public cache and share metadata. |
| Temporary raw uploads | Auto-expire within 24h, shorter upon cancellation. |
| Identity evidence | Minimize, erase as soon as review/necessary appeal concludes; original maximum 90/30 day policy only if justified, final retention schedule pending. |
| Removed listing media | Ordinary removal <=30 days if necessary; account deletion actively purges, including derivatives and CDN. |
| OTP and sessions | Short-lived; revoke on delete, no plaintext OTP in logs. |
| Payments, invoices, legally necessary dispute evidence | Only as long as approved statutory/contractual requirements justify, segregate/access-control and disclose. |
| Audit and abuse evidence | Redact personal data; archive at 24 months only if justified by approved schedule, never retain forever by default. |
| Backups | Document finite retention and restoration erasure replay; proposed daily backup/PITR; exact expiry to be approved. |

Provide privacy notice, access/correction request, consent withdrawal/marketing opt-out, data export and erasure request handling; maintain data inventory and processor contracts. Sri Lankan counsel must review PDPA including amendments, lawful bases, cross-border processing, disclosure, retention, response procedures and whether any additional obligations apply. Do not publish placeholder legal copy. App store policies require genuine deletion and transparency; see references in section 21.

## 6. Listing product: types, filters and posting

Marketplace navigation is Home, Explore, Post, Saved, Profile. Notification icon and language preference remain consistent. Guest login is requested only at account-dependent actions; return to intended destination after login.

### Listing taxonomy

| Listing type | Property categories |
|---|---|
| All (browse only) | All types |
| Rent | House, Apartment, Land, Room, Commercial, Annex |
| Buy (customer label) / Sale (advertiser action) | House, Apartment, Land, Commercial and permitted categories |
| Lease | House, Apartment, Land, Commercial, Annex |
| Sharing | All rooms (filter), Bed space, Private room, Boarding house |

Taxonomy, district/city/area, facility and deed type controlled by central admin with authorized changes. Existing records retain stable IDs; disable categories instead of destructively deleting used references. Search handles spelling/transliteration variants. Price amount integer minor units, currency LKR; period sale/lease/month/person etc. and negotiable/deposit fields. Do not mix monthly rental and full sale prices without labels.

Feed two rows: All/Rent/Buy/Lease/Sharing exclusive segmented control; category chips underneath, horizontal on phones; Sharing swaps to room categories. More filters shows active count, uses mobile sheet/desktop sidebar. Filters: district, city, area, near me/radius/drawn area, price, bedrooms/bathrooms, land perches, furnishing, parking, facilities, owner/agent, verified user/property, recently posted/confirmed, sharing preferences. Sort newest, price, nearest, recently confirmed; stable pagination and clear reset/no result.

### 8-step posting wizard

1. Choose listing type and category, display category-specific fields.
2. Location: district, city/area, address for admin/private use, map pin; public approximate location where privacy requires.
3. Price, negotiable/conditions, rent/lease period, deposit.
4. Property features, dimensions, bedrooms/baths, amenities, description, deed type/ownership claim.
5. Photos (3–15) camera or gallery, cover choice, reorder/remove, compression/preview; video deferred outside v1 despite initial prototype mention. No mandatory document upload for ordinary listing beyond user-verification gate.
6. Contact preferences: verified number, Call/WhatsApp enable, display name/business profile, contact language; alternate phone requires verification and moderation.
7. Preview as customer sees it, identify missing fields, show safety and truthful-ad attestation; verify identity and allowance before submit.
8. Submit for admin approval with receipt, pending state and notification. Save draft and resume throughout, protect repeated submit with idempotency and transaction. No listing goes live without approval.

### Room sharing specific workflow

Only identity-verified advertisers; show number of beds and beds available, occupants/count, monthly price per person, deposit, minimum stay, accessibility/facilities, electricity/water/Wi-Fi/gas/meals inclusions, bathroom/kitchen/laundry/AC/fan/desk/cupboard, house rules (visitors, gate, smoking, pets etc.), suitability, distance to university/work/bus. Review eligibility wording for local law; do not disclose occupants' personal details. Photos show bed/bathroom/kitchen, no faces or private items. Public map approximate only; exact location shared after contact at advertiser's discretion. Bed availability is atomic: one-tap mark bed filled, no negative values; hide when zero, reactivation subject to current eligibility/approval rules. Boarding house tracks room-level availability; summary is derived.

### Listing lifecycle and versioning

Draft → pending review → approved active or rejected → resubmit; active → expired, paused, sold/rented, removed, suspended. Pending changes do not overwrite live record: use listing revisions with published pointer. Price, category, address, photo, material description, alternate contact and ownership changes reviewed; urgent safety corrections can hide old version immediately. Minor safe private metadata only updates without public moderation. Reject with repair instructions, preserve original approved version where safe. Require current account eligibility and quota at atomic approval. Drafts do not occupy active quota; reserve slots or recheck at approval to prevent concurrent overage.

Listings expire after 45 days unless renewed/availability confirmed (configurable); reminders day 21 and 40; latest confirmation shown as relative date. Renewal with one tap, checks account status, unchanged version and eligibility. Unanswered stale ads expire; sold/rented marks remove from feed; direct pages show unavailable, no contact. Never force payment to mark sold or delete. Deletion of listing removes media according to schedule; account deletion overrides delay. Admin rescind approval if fraud found.

## 7. Search, contact, trust and first-priority features

| Feature | Implementation and acceptance |
|---|---|
| Social-style home feed | Chronological or clearly selected sort; property cards with photo grid, price, location, three salient facts, independent badges, save/share/contact and confirmed date. Public browsing never requires OTP. |
| WhatsApp contact/share | Contact sheet with safety notice; request permitted contact on tap, rate limit by IP/account/device; open click-to-chat with editable title, price, link; phone never in shared preview/page source. Call invokes dialer. Count taps, not presumed completed leads. |
| Map/near me | Permission requested only on explicit Near me; choose manual location if denied. PostGIS radius 1/2/5 km, map bounding box/draw area, clustering and capped pins; filters shared with list. For exact residential coordinates use approximate public point and private exact data. Licensed map tile provider with attribution and appropriate usage plan. |
| Last confirmed | Store confirmed_at; reminders and expiry rules in section 6. Sort option and stale indicator. |
| Three-language smart search | Rules-based parsing of “3 bedroom house Kandy under 50k”, Sinhala/Tamil place aliases, budget/period/categories; interpreted removable chips and correction/reset; optional voice later, never require it. Target >=80% correct on curated multilingual benchmark. |
| Printable To Let QR board | User chooses public contact number knowingly; generate A4 PDF with title, price, authorized number and stable listing short link QR. Scan from proposed 2m on printed board under test; removed listings show unavailable. No NIC/private address. |
| Saved/follows/notifications | Private to user; synced across devices; unsubscribe and clear notifications. |
| Advertiser trust profile | Public factual blue badge, business label if approved, active ads, join date/confirmation, optional verified email indicator. Reply-time statistic only if actually measured; no fake ratings or exposed complaint allegations. |
| Listing performance | 30-day chart, views, saves, call and WhatsApp taps, daily aggregate. At launch standard reports available within free entitlements; no teaser of paid analytics. Distinguish counts from completed transactions. |

No in-app chat. Shared links use SSR Open Graph preview with first public photo, price, category/area; no phone/NIC. For moderation features, central admin can disable affected module without a new release (non-commercial flags only if authorized).

## 8. Approved UI and CSS — non-negotiable visual baseline

Reference asset: **Property platform UI preview - Customer app.html** (owner-approved). SHA-256: fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d. The bundle contains 11 embedded screens: Mobile home feed, Mobile property detail, Mobile room sharing feed, Post room sharing, Advertiser trust profile, Desktop home feed, WhatsApp contact sheet, Shared link preview, Map and near me search, Smart search, To Let board with QR code. All 11 contain the same 17,005-character core stylesheet; accompanying reference CSS is extracted unchanged. The other CSS sections are page-specific preview layouts, not replacement tokens. Do not reproduce preview bundler/chrome in the production app.

### Central source of truth

One shared production stylesheet (e.g. packages/ui/styles/ui.css, with tokens at top); preserve approved design language and apply to customer, advertiser/business and admin screens. Shared components consume CSS variables; no competing themes, ad hoc hex colors or duplicative CSS. Use semantic names consistent with exact reference. Convert preview-only fixed dimensions into reusable responsive tokens with identical visual results. No gradients, glass, blur, glow, neon, decorative blobs, excessive shadows, new color palette or redesign. Solid fills and thin borders, real property photos, simple labels. Card shadow only. Dark mode postponed.

| Token family | Approved values |
|---|---|
| Primary, hover, soft | #1B64D6, #1452B0, #E8F0FC |
| Background, surface, border | #F1F3F6, #FFFFFF, #D9DDE3 |
| Text, muted | #1B1F24, #5B6470 |
| Danger, soft | #B42318, #FDECEA |
| Warning, soft | #B54708, #FEF3E2 |
| Success, soft | #067647, #E3F4EA |
| User badge, property badge | #1B64D6, #067647 |
| Photo placeholders A/B/C | #D5DCE2, #C3CDD6, #B4C0CB |
| Font stack | Inter, Noto Sans Sinhala, Noto Sans Tamil, system-ui, sans-serif |
| Type scale | 12, 14, 16, 20, 24 px; weights 400/600; base line height 1.5 (Sinhala/Tamil 1.6 target) |
| Spacing | 4, 8, 12, 16, 24, 32 px |
| Shape | 16 px card, 12 px small, 999 px pill; 1 px border |
| Card shadow | 0 1px 2px rgba(16, 24, 40, 0.06) |
| Tap target | 44 px minimum, including effective hit area around smaller approved chips/fields |
| Bars in preview | 56 px top bar, 64 px bottom navigation, 44 px center Post button |

Use provided CSS as reference, not blindly as production stylesheet: preview has literal sizes, white/overlay colors and 36–40 px visual controls; extract those into named tokens preserving approved appearance and enlarge hit areas or adapt for access when necessary. A single reusable component library: button primary/secondary/text/danger, pill search/field/select/chip, property card/photo collage, badges, status tags, bottom sheets, segmented filter, form/stepper/progress/OTP/switch, menus, banners/toasts, empty/skeleton/error states, admin table/sidebar/dashboard stats, modal confirmation and file upload.

### Responsive and accessibility rules

- Mobile-first: safe areas, sticky filter and bottom nav, no content under system bars or keyboard, native back behavior, scroll restoration; desktop three-column layout: filters / feed / optional popular locations, featured when enabled, recent and safety.
- Keep typography hierarchy consistent across screens (title 24, section 20/16, body 14/16, labels 12); semantic H1–H6 mapped to shared tokens, not default browser styles.
- Contrast target at least 4.5:1 for regular text; status not conveyed by color alone; visible focus and screen-reader names, keyboard navigation, label/error associations, reduced-motion preferences, responsive image alt text. Sinhala/Tamil labels and long names wrap; test device font scaling and no horizontal overflow.
- No change to approved visual hierarchy, colors, component shape or nav without owner approval. Functional correction: remove paid cards/placeholders and disabled upgrades in Free Mode, reflect new account model, privacy/deletion screens, and verification wording. If approved preview displays a sponsored item, commercial placement only renders after activation. Do not copy static mock data as a live property.

### Production screen inventory

| Area | Required screens and modes |
|---|---|
| Public/customer | Home, detail/gallery, sharing feed, trust profile, WhatsApp/contact sheet, share preview, map/near me, smart search, desktop feed, search/results, More filters, no results, offline, safety/help/privacy/terms. |
| Account | Welcome/language, login/signup, OTP, optional email, profile setup/hub/edit/settings, notifications/preferences, privacy rights, delete account, external deletion request/status, saved/follows, account restricted/recovery. |
| Advertiser/business | Verification centre, identity request and status, business enrollment/status/profile, My listings, 8-step posting/drafts/preview/submitted, room-sharing, rejected/edit, renewal/sold/paused, performance, property verification request/status, QR board. |
| Commercial (hidden during Free Mode) | Pricing page, Plus/Pro compare, extra listing, boost/featured sheet, invoice, checkout, payment pending/failure/success, membership/billing, cancel/renew/refund help. Historical receipts only through justified noncommercial records/privacy support after rollback. |
| Staff | MFA sign-in, dashboard, listing-review queue/version diff, separate user/property/business verification queues, reports, customers, deletion/retention work queue, admin team/districts, categories/locations, settings, monetization/entitlements/pricing, payments/revenue/refunds, audit, support/appeals. |

Remaining screens must use the exact design language, then obtain owner visual acceptance. Approved customer preview is final, not a request for a new aesthetic. Capture baseline screenshot comparisons at representative widths (360, 390, 768, 1440 px), including long localized text, empty, loading, failed, offline, guest and signed-in states. Do not ship payment artifacts in customer UI during Free Mode.

## 9. Complete Free Mode and monetization architecture

Super Admin only controls platform_mode (FREE/PAID), versioned feature flags and package visibility. Default FREE for new environment and production. Plan catalog, entitlements, quota rules, checkout, payment adapters, invoice/refund workflow and billing lifecycle are developed/tested in staging before launch, but customer-facing access is denied in production until enabled. No developer app update should be needed **for already implemented, reviewed and policy-compliant payment integrations**.

### Free Mode

Customers see free basic registration, free business enrollment, posting within configurable free allowances, verification, listing/profile management, standard reports and normal marketplace. No Plus/Pro names, subscriptions, prices, paywalls, upgrade/buy-more CTA, commercial banners, trial/renewal prompts, paid promotions, checkout, invoices for new sales, coming-soon or locked-feature advertising. Do not render disabled/zero-price package cards. When free limit is reached, show neutral text like “Active listing limit reached. Manage your existing listings or contact support.” No hint of a charge.

Backend enforcement:
- Public config endpoint returns only relevant permitted customer capabilities; plan catalog/prices are never exposed in Free Mode. Public website and app use same server decision, not independently cached feature toggles.
- Server denies paid routes and new purchase/payment intent/renewal/boost/featured endpoints even by direct URL/API, old app, stale cache, replay or client flag tampering. Admin private routes still work with privilege. Public routes return not-found/inaccessible and no indexing/sitemap entry.
- Keep pricing payloads out of static bundles, initial state, browser or native caches, push notices and localized strings shipped as visible catalog content; request at runtime only when enabled. Invalidate CDN/app cache and disable new purchase if config stale or unavailable. Never cache private billing/identity responses.
- Master FREE overrides all commercial child flags. Noncommercial editorial featured content only if approved independently and clearly distinguished; no paid/promoted placement. Paid renewals must stop at provider as well as backend; reconcile any race or already authorized payment, void/refund under approved policy. Continue necessary reconciliation/refund/receipt support privately, no new commercial acquisition.
- Critical flags are versioned and audited; activation requires Super Admin MFA/step-up, preview, explicit confirmation, cache invalidation and rollback test. In-flight work rechecks mode within transaction/worker. No timer flips mode.

### Paid Mode: optional advertiser services

| Entitlement | Registered Customer | Business Plus | Business Pro |
|---|---|---|---|
| Browse/contact | Always free | Always free | Always free |
| Included active ads | 1–2 configurable | Configurable | Configurable |
| Extra ads | Per-ad purchase optional | Configurable | Configurable |
| Business profile | Personal only | Yes | Yes |
| Performance | Basic | Extended | Advanced |
| Boost/featured allowances | Configurable | Configurable | Configurable |
| Subscription | None compulsory | Admin-defined | Admin-defined |

Business account is not identical to a subscription; existing business profile remains intact after transition/cancellation, with posting benefits adjusted based on defined entitlement policy. Define a baseline for unsubscribed businesses before rollout so they are not silently enrolled. No compulsory subscription for personal advertisers. Verification always independent and free.

Admin-configurable plan fields: stable plan ID, version, localized names/description/feature comparison, currency LKR, price in minor units, billing period, free and maximum active ads, extra listing fee, listing validity, photos, featured and boost credits, analytics, business features, trial, coupon/discount eligibility, visibility, availability dates and order. Pricing page cards, features, promotion banners and purchase CTA configurable within approved design. No hard-coded prices or commercial limits. Draft/version/preview/publish/archive plans; existing subscriptions retain agreed plan version/price until authorized transition, not overwritten retroactively.

Entitlements resolved server-side from global mode + user/account capability + business status + current plan version + valid purchases or complimentary grants + quota reservations. Super Admin may grant complimentary membership without payment; authorized admin can assign from existing plans with reason/expiry. Track credits in transaction-safe ledger, prevent concurrent oversell, verify per-feature switch. In Free Mode use only free entitlement configuration regardless of historic plan.

### Activation and return to free

1. Evaluate growth (supply, demand, leads, retention); 1–2 years target not a timer.
2. Configure free quota and plan versions and trial/discount terms; validate existing customers and listings treatment, grace periods, effective dates and notice. Existing listings must not abruptly disappear without policy; do not auto-enroll/charge.
3. Complete gateway and app-store policy review, test payments/refunds/renewals/cancel/rollback in sandbox; finance and legal review. Owner approves pricing and public terms.
4. Notify customers of upcoming change only in planned transition communications when owner explicitly authorizes; no unsolicited teaser during ordinary Free Mode. If notice is required prior to paid launch, provide approved factual change notice without exposing purchase UI until activation.
5. Super Admin opens PAID with selected services only; customers consent to purchase/renewal explicitly. Monitor metrics, failures, and complaints.
6. Roll back to FREE: hide catalog and all paid routes/actions, suspend new charges and auto-renew at payment provider, honor/resolve prepaid entitlements/refunds as approved, suppress renewal marketing, update cache/push; notify legitimately affected paying users transactionally, retain compliant records privately. Never restart recurring charges without applicable fresh consent.

### Future revenue options

Initial paid features: extra listings, Business Plus/Pro, boost placement, featured district slots. Clearly label commercial placements “Promoted”; no more than one in six feed posts (configurable maximum); only eligible verified advertiser/approved ad. Check expiry, frequency caps and ranking fairness. Later only if approved: developer project pages, permission-based lead packages, sponsored ads for related services, photography/valuation/title-check referrals, partner commissions. No paid verification and no commission on rent/sale transactions. No finalized price assumptions; interview 10–20 agents before pricing.

## 10. Payment infrastructure and financial administration

- Implement gateway-agnostic adapters, signed payment intents, order ID, customer/plan-version/amount/currency, idempotency keys and server-side validation. Web candidates: Sri Lankan gateway such as PayHere, approved bank transfer with manually verified reference. Provider selection and fees are open. Never store card number/CVV; hosted checkout/tokenization where compliant.
- Mobile paid digital listings, membership and boosts require specific current Play/App Store billing policy review. Do not assume local external payment checkout is permitted inside Capacitor app; build a policy-compliant store adapter or restrict unavailable purchase channels according to policy. Free launch no payment routes. If configuration alone cannot satisfy later store requirements, a compliant store release is necessary before activation.
- Order states: created, pending, authorized, paid, failed, canceled, refunded/partially refunded, disputed. Subscription states: trial (only if enabled), active, grace, canceled-at-period-end, expired, suspended. Payment success only after verified provider callback/reconciliation, not redirect or screenshot. Verify signatures, provider event ID, amount, currency, expected order, prevent replay, idempotently grant entitlement. Duplicate callback does not double credit. Retry queue and dead-letter alerts.
- Invoice numbering, download/invoice delivery, discount and tax treatment, refund request/approval (finance permitted), adjustment with audit, dispute workflow, revenue/district attribution, settlement reconciliation and export. Retain minimally under approved accountant/legal schedule. Ledger immutable corrections, never edit completed transactions in place.
- Finance dashboard historical records, gross/net/refunds, active plans, churn, balances and reconciliation errors. Area revenue reports aggregate scope only if authorized. No access to NIC docs. Optional sales-agent commissions later with approved accounting and referral attribution.
- Test mode and provider secret separation; disabled job schedules and recurring charges in Free Mode; no real charges in staging. Explicit user authorization for any recurring billing, cancellation and transparent plan terms.

## 11. Technical architecture and repository

Use original stack unless developer proposes an owner-approved change:
- TypeScript/Next.js React website with server-rendered SEO listing/category/location pages; Node.js versioned API. Supabase PostgreSQL + PostGIS, isolated from KAGA or other businesses. Separate dev/test/staging/production projects, domains, keys and buckets.
- Cloudflare DNS/CDN/WAF/Turnstile; R2 for media, separate private evidence, queued workers for media, alerts, expiry, deletion, billing and moderation-related processing. Firebase push, SMS gateway OTP. Use licensed map provider with attribution.
- Website Next.js may use server features; Capacitor cannot embed the Next.js server itself. Establish tested packaging strategy early: shared React UI/client app shell packaged in Capacitor, remote versioned HTTPS API and public SSR website; native plugins for secure storage, push, photo picker/camera, share sheet, dialer/deep links. One UI component/theme source, not two independently maintained apps. Validate native network recovery and native policy.
- Proposed monorepo: apps/web, apps/mobile-shell (Capacitor client/shared UI), services/api, services/worker, packages/ui, packages/contracts, packages/i18n, db/migrations, infra, tests, docs. API version /v1, generated typed contracts/OpenAPI, validated config and backwards compatibility. All business rules server-owned so future iOS or Flutter consumes same API. Flutter not v1; export tokens JSON only if later port approved.
- Cloudflare → Next.js SSR or app API → validated service layer → connection pooler → Postgres/PostGIS primary → worker queue/R2/notification providers. Service credentials never ship to browser/Android.

### Database model (logical entities)

| Entity | Key fields/relationships |
|---|---|
| users, profiles, sessions | random UUID; normalized unique verified phone; optional email; language, public display name, status; provider links and revocable sessions. |
| user_identities | user FK unique; canonical keyed fingerprint unique; protected transient identity data, validity, provenance. No public SELECT. |
| roles, admin_permissions, admin_districts | staff UUID, permission, scope, assignment validity; customer capabilities separate. |
| business_profiles, business_verifications | user FK, type, registered/trading name, normalized registration no where applicable, authority, states and dates. |
| user_verifications, property_verifications | independent requests, reviewer/district, status, checklist/evidence references, submitted/decided/expiry dates, reason and revision ID as appropriate. |
| districts, cities, areas, categories, facilities, deed_types | stable hierarchy, translated labels, enabled state. |
| listings, listing_revisions, listing_details | owner UUID, optional business ID, district, category, status, published revision ID, price, period, expiry, confirmed_at, private and public geo points. Typed core fields; validated flexible JSON for category-specific facts. |
| rooms, room_availability | listing FK, capacity, available beds, atomic revision. |
| listing_media, private_documents | listing/version or case FK; object key, variant/dimensions/hash, cover/order, moderation and retention state; separate access buckets. |
| saves, follows, saved_searches, alerts | unique user/object pair, preferences and schedule. |
| contact_events, view_counters | pseudonymous/minimal events, aggregate daily listing metrics, dedupe and retention. |
| reports, support_tickets, appeals, moderation_cases | type, scoped assignee, evidence, resolution, upheld status. |
| membership_plans, plan_versions, plan_entitlements | catalog definitions, localized visibility, immutable published pricing version, benefit limits and feature flags. |
| memberships, listing_permissions, entitlement_ledger | user/business, plan version, dates/status, allocation, credit usage/reservation; unique order grant. |
| platform_settings, feature_flags, pricing_content | versioned config, global mode, authorized actor, effective/cache revision; no public commercial output when FREE. |
| orders, payments, payment_events, invoices, refunds, promotions | verified provider refs unique, amounts minor units, status, ledger refs, placement dates, settlement history. |
| deletion_requests, deletion_tasks, retention_exceptions, consent_records | status, minimal receipts, deletion tasks and job results, legal basis/purpose/expiry, policy version and privacy choices. |
| audit_logs, outbox_jobs | append-only redacted actor events; transactional outbox, retry and idempotent keys. |

Enforce foreign keys, valid transitions/check constraints, atomic unique limits, update timestamps and timezone-aware UTC; display Asia/Colombo times. RLS on all exposed tables, least-privilege DB/service roles, private document and financial tables never directly exposed; admin scope tested at row-level. Instead of relying on UI role restrictions, combine server authorization + RLS and avoid broad service-key queries outside scoped workers. Schema migrations forward/backward-compatible; use seed Sri Lanka districts/cities and sample fictional listings in test only. Production no test identities.

### API contract (illustrative route families)

| Route family | Access and requirements |
|---|---|
| GET /v1/config, /listings, /listings/{slug}, /search, /map, /profiles/{slug} | Public published projection only; feature filtering, cursors and safe location. |
| POST /v1/auth/otp/request, /verify, /logout, /recovery | Rate limit, challenge, OTP, session rotation; no enumeration. |
| /v1/me, /saves, /follows, /alerts, /preferences | Own session only; field-level validation. |
| /v1/me/identity, /verifications/user, /business, /verifications/property | Own application status and submit; protected data, no staff approval from client. |
| /v1/my-listings, /drafts, /submit, /renew, /availability, /media/upload | Owner/authorized business; entitlement and verification checks; private drafts; signed upload bound to ownership. |
| POST /v1/listings/{id}/contact, /reports, /share-event | Public rate-limited contact, masked contact reveal on allowed listing; report abuse controls. |
| /v1/my-listings/{id}/analytics, /qr-board | Owner-only analytics and consented printable output. |
| /v1/me/deletion, /privacy/requests, /deletion/status | Reauth, idempotent request, verified receipt/status, limited exposure. |
| /v1/catalog, /checkout, /membership, /promotions | Deny when FREE; otherwise auth, policy and entitlement checks. |
| /v1/payments/webhook/{provider} | Provider signature/replay validation, reconciliation even if commercial mode disabled; no new unauthorized entitlement. |
| /v1/admin/* | Staff MFA/permission/district; case transactions, audit, scoped export; monetization mutations Super only. |

Use stable error codes, localized client messages and correlation IDs. 401 authentication, 403 permission, 404 unavailable/hidden resource, 409 revision/uniqueness conflict, 422 invalid input, 429 rate limit; avoid revealing private resource existence. Public listing query includes availability status and active district. Document contracts, schemas, pagination, retry and auth requirements.

## 12. Image and document pipeline

Buckets: photos-public (approved optimized images via CDN), uploads-temp (private raw, max 24h), docs-private (identity/property evidence, restricted), optionally private processed-pending staging prefix. Prevent public exposure before approval; no direct user writes to public bucket.

1. Client compresses photo to max ~1600px long side, limits 10 MB raw and 3–15 per listing. Use camera/gallery permission only as needed.
2. API validates user/listing ownership/limits, issues scoped short-lived signed URL. Upload direct R2, show progress/retry, no application-server pass-through.
3. Worker validates file magic type/size/dimensions, scan unsafe files/content, strip EXIF/GPS, create variants, compute perceptual hash for duplicate flag. Flag review, not automatic fraud conviction.
4. Processed images remain private until listing approval; atomic publication references approved version. Store 320px thumb 15–25KB, 640px card 40–70KB, 1280px detail 120–200KB target in WebP; AVIF later. Content-hash object keys for changed versions, srcset/lazy loading below fold, solid placeholder color.
5. Public CDN cache immutable where appropriate; deletion/revocation must remove object and purge CDN regardless of cache TTL. Private docs no-store signed read links ~5 minutes bound to reviewer access, every access audited; no ordinary logging of URLs.
6. Remove temp file after processing; weekly orphan cleanup, listing removal and account purge jobs verify all variants, sources, QR/cache artifacts. Never retain unneeded originals. First feed screen image budget <1.5 MB; test slow 3G and low-end Android.
7. Capacity illustration: 10 photos ~3 MB of variants, 10,000 ads ~30 GB excluding backups, docs, raw and repeats; obtain current provider quotes and monitor operations/storage, no guarantee of free service.

## 13. Security, scam prevention and moderation

Threat model includes credential takeover/recycled SIM, stolen ID, duplicate accounts, district bypass, private document leaks, scraping, malicious uploads, forged payments, cache leaks, session theft, unsafe contact behavior, coordinated malicious reports, deletion failure and privileged misuse.

- Server allowlist validations, sanitize display text, CSP/security headers, TLS, CSRF protection, access control per object, rate limiting, bot challenge, encrypted sensitive data/key rotation, secret manager, least privilege, dependency/vulnerability scanning, no production data in test.
- Contact number disclosed only by permitted tap; protect API from enumeration and scraping, cap contact calls, no phone in HTML/metadata; warn never pay before viewing and verifying the advertiser. Never claim badges guarantee safety.
- Reports: scam, wrong price, duplicate, already rented/sold, abusive/inappropriate, unsafe content. Include public report path with anti-abuse controls; staff sees scoped case evidence and appeal.
- Risk signals: reused images, same phone across many unrelated ads, unusually low price, advance-payment solicitation, repeated policy violations. Five distinct credible reports may temporarily hide ad pending review (configurable safeguard against brigading); three upheld scam reports trigger account suspension pending review (original default, configurable). No permanent punishment solely on unreviewed reports.
- Evidence review and false-positive process: record reason, notification, appeal and reinstatement when eligible, cross-district case escalates centrally. No public customer scoring or publication of unresolved accusations.
- Critical operations require MFA/step-up, separate environments/credentials, dual-lifecycle checks for deletion and retention, prompt revocation after staff departure. Review annually and before launch/payment activation; exercise incident response and breach communication requirements with privacy counsel.
- Operational handbook: trilingual canned notices, review checklists, escalation owners, support hours/contact, security incident severity and response, fraud appeals, data request handling and evidence protection. Weekly quality review.

## 14. Performance, scaling, jobs and continuity

Initial performance assumptions/targets, not measured results: p95 feed API <400 ms; p95 map search <500 ms; error rate <1%; test 10× expected peak traffic with declared concurrency/RPS. Baseline expected demand before testing. 90% browsing scenario plus simultaneous uploads, listing reviews, OTPs, alert/deletion jobs; also simulate malicious scrape and provider outage.

- Cache public SSR pages 60–300s, filter queries ~60s with district/filter/locale/config version; no cache for authenticated/private results. Cache invalidation on listing change/deletion/flag switch. Public images immutable where safe with explicit purge.
- Postgres composite index (district,status,created_at desc), type/category/price, active partial indexes, GiST geo index, full text/aliases; use keyset cursors and card projection, details on demand. Aggregate counters in batches 30–60s. Partition large audit/events by month; retention policy governs archives.
- Starting rate-limit candidates: 60 reads/min/IP, 5 OTP requests/hour/phone, 10 posts/day/advertiser; tune using measured abuse and shared NAT impacts; rate-limit by multiple signals, admin-defined. Pool connections, public-query timeout about 5s.
- Workers for image processing, notifications, saved-search matching, expiry/reminders, verification expiry, reports, deletion purge, orphan cleanup and financial reconciliation. Transaction outbox, bounded retries/backoff, durable queue, dead-letter, alert, idempotency, audit failure/recovery. FREE gates scheduled billing and promotions.
- Scaling order: tune indexes/cache → increase database size → read replica for safe reads → dedicated search if sustained p95 exceeds 300ms → scale/split workers. Don't introduce microservices before demand.
- Monitoring/alerts: p95/p99 latency, errors, DB CPU/connections, queue lag/dead-letter, OTP spend/abuse, CDN hit rate/R2 storage, crashes, flag changes, deletion SLA, verification queues, provider reconciliations. Redact identity/location details; alert owner on critical incidents.
- Daily automated DB backup/PITR, backup of necessary object metadata and configurations, documented finite retention, quarterly restore test; proposed RPO/RTO to establish with owner before launch. Restore test must reapply deletion ledger, disabled mode and staff revocations before public traffic.
- Maintenance controls: allow browsing while write/post disabled if safe; offline/client fallback never serves removed sensitive data or enables purchases. Runbooks for DB/SMS/storage/map outage, payment incident, privacy breach and rollback.

## 15. Notifications, language and SEO

Firebase native app push, website/app in-app notification centre and SMS/email for essential account/review actions as appropriate. Templates localized in English, Sinhala and Tamil; never expose NIC, DOB, identity evidence or exact private address. Separate preferences for optional marketing/alerts from security/transactional messages. No paid marketing or renewal campaigns in FREE. Job checks latest state before sending; transactional deletion confirmation allowed. Rate limit and dedupe. Alert rules for saved searches, followed advertisers, listing results/expiry, verification review/expiry and moderation.

SEO: public listing canonical slug with Open Graph image, sitemap only published accessible ads and enabled districts/categories, localized canonical/hreflang where relevant; no private account/admin/pricing-in-free indexing. Removed/ad-deleted routes return appropriate unavailable/410/404 behavior with cache purge and search removal request if needed. Safe public map approximation and no contact details in metadata. Accessibility and i18n QA for every screen, don't rely on auto-translation alone for safety/terms.

## 16. Website, Android, iOS release plan

- Responsive conventional website first, using Next.js SSR and shared React UI. Browser access requires no installation. No PWA, web app manifest, service worker, browser installation prompt or PWA offline shell. Native Capacitor app handles network failures with safe retry and unavailable states; never cache sensitive identity info, purchases or private docs.
- Capacitor Android uses same UI library and tokens, compatible API, native permissions only when necessary, secure deep links (HTTPS app links), push notifications, share/photo/dialer/WhatsApp intents with fallback. Test 2–3GB RAM devices, slow networks, denied permission, background/resume, native back/keyboard, safe areas, interruptions, upload retry and account deletion. App may not simply cache stale commercial flags.
- Android release: owner-owned Play developer account, signing key protection and backups, stable package ID agreed before build, signed AAB, privacy/terms/support website, Data safety accurate across services, content rating, account deletion external URL, app access instructions and internal/closed testing per current console requirements. Check target SDK and all policies at release; no assumed fixed qualification/test threshold.
- iOS later: same shell/UI with Apple developer account and Mac/Xcode build, in-app deletion, privacy labels, native useful features and store billing review. Flutter only after justified future redesign decision, not now.
- CI: lint/types/build, migration checks, unit/integration/RLS/e2e, localization keys, visual snapshots, dependency/security scans, signed artifact only in authorized pipeline. Staging preview release, manual approval to prod, semantic version/changelog, rollback scripts. Store approvals are external dependencies, not guaranteed.

## 17. Implementation roadmap with gates

Estimates from original small-team plan are indicative, not a promised date; account deletion, complete hidden billing architecture and expanded tests add effort. Build phases can overlap only if acceptance gates remain explicit.

| Stage | Deliverables | Exit gate |
|---|---|---|
| 0. Requirements lock | Master plan, approved CSS/11 customer screens, unresolved decisions list, technical spike for Capacitor and NIC validation | Owner confirms outstanding choices; no redesign. |
| 1. Foundation (~3 weeks original) | Repo/environments, DB/RLS/migrations, district seed, UI core, OTP/auth, staff MFA, CI, storage | Ownership/district tests pass, no KAGA dependency. |
| 2. Customer core (~6–8 weeks) | Feed/detail, search/filter/map, WhatsApp/share, profile/saved, multilingual UI, posting drafts, photo pipeline, listing eligibility and approval revisions | Guest contact works; verified advertiser can submit approved listing in target <5 min review handling time; unapproved hidden. |
| 3. Admin/verification/privacy (~4+ weeks) | Separate queues, business continuity, roles, fraud, deletion/retention, reporting, audit, QR/reminders | 50 test listings, 10 test advertisers, cross-district tests and deletion rehearsal including restored backup. |
| 4. Commercial foundation (before launch; estimate separately) | Plan editor, flags, entitlement ledger, pricing builder, sandbox gateway, payment/refund/reconciliation/renewal and rollback tests | FREE denies all customer paid surfaces/API/charges; PAID only in authorized staging and explicit consent. |
| 5. Quality & resilience (~2+ weeks) | k6, slow-network/low-memory devices, accessibility, privacy/legal review, security and backup restore | All P0/P1 defects closed; performance/restore targets evidenced. |
| 6. Closed web launch (~6–8 weeks initial target) | Colombo/Kandy staff, recruit 30–50 advertisers, legitimate seed supply, support, SEO, live dashboards | Goal 300 active listings and 4,000 monthly visitors, measured not mandatory technical approval; owner verifies operations ready. |
| 7. Android (~3–4 weeks initial estimate) | Native integration, signed AAB, store disclosures/deletion URL, internal/closed tests | Stable closed test target 50 users, current store rules met, release approved externally. |
| 8. Growth (1–2 years or longer) | FREE, real supply/demand, operational improvement, expand districts with assigned staff | Owner chooses readiness; no timed conversion. |
| 9. Paid launch (only deliberate decision) | Final prices/gateway/store review, existing-user policy, explicit activation/rollback | Tested feature gating, approvals, consent, first paying advertisers; initial target 20 after activation only. |
| 10. Later expansion | iOS, new districts, developer pages and optional services | District capacity, demand and owner approval. |

Launch plan: appoint district reviewers before enabling each district; recruit legitimate owners/agents; never fabricate posts; publish indexed safe listing pages and share previews; support in three languages; publish availability and fraud response. Expand with staffing and genuine inventory.

## 18. End-to-end quality assurance and definition of done

Mandatory acceptance cases (automate wherever possible, record environment, build/version, actual results, screenshots for UI and test IDs; synthetic data for ID evidence):

| ID | Scenario and expected result |
|---|---|
| AC-01 | Guest browses, searches/maps, views, calls, WhatsApp and shares without login or charge; only protected actions request sign-in. |
| AC-02 | Name/mobile/language/OTP signup, optional email, no NIC/DOB; OTP expired/reused/wrong/rate-limit, phone already used, intended route resumes. |
| AC-03 | First posting gates identity; invalid old/new NIC, impossible/leap-year DOB, mismatch and equivalent duplicate correctly handled; parallel requests cannot create two verified identities; matching DOB alone cannot approve. |
| AC-04 | External reviewer requests info, then approves; separate property approval badge; rejected/revoked/expired correctly removes capability/badge; no identity file publicly accessible. |
| AC-05 | Personal to business upgrade retains UUID/history/saves/listings; direct business enrollment same identity model; no BR means individual business only. |
| AC-06 | Area A cannot access District B listing, assigned identity case or files through UI/API/RLS/export; support/finance denied private docs; admin self-review prevented; MFA timeout. |
| AC-07 | Post draft, upload/approval/rejection/resubmit, quota race, material edits revision stays pending, expiry/renewal/sold and unavailable direct links; photos purge. |
| AC-08 | Room-sharing bed count atomic; zero hides; correct filter category and approximate map; no contact/private address leakage in shared preview. |
| AC-09 | Smart search multilingual 80% benchmark; map radius/denied location, matching chips, slow network and no result/clear; QR scans and unavailable target behavior. |
| AC-10 | FREE mode across website/Android guest/personal/business: no paid plan/prices/teasers/routes, checkout APIs deny, stale clients fail closed, billing jobs/providers stop, public config/sitemap/browser and native caches clean. |
| AC-11 | PAID authorized staging: only enabled services display; plan editor/versioning, 1–2 registered quota and extra ads, Plus/Pro, no badge purchase; concurrent checkout/duplicate callback/forged or mismatched amount rejected. |
| AC-12 | FREE→PAID→FREE transition rechecks in-flight orders, prevents unauthorized renewal, purges caches; old app cannot initiate charge; affected user refund/receipt handling audited. |
| AC-13 | Deletion via in-app and website with OTP/secure recovery, optional reason, confirmation: immediate unpublish/session revoke, notifications stop, provider and records purge/exception, no deleted data on guest/profile/map/QR/caches, job failure retry and completion receipt. |
| AC-14 | Business member deletion and personal-only deletion; paid subscription cancels; retention exception narrowly applied; no mandatory payment or support barrier; backup restore does not revive deleted account; safe re-registration. |
| AC-15 | All 11 approved screen layouts compared to baseline; shared tokens present, no gradients/visual redesign; additional screens use same design; 3 language strings and keyboard/scaling/safe area. |
| AC-16 | Load, k6, monitoring alerts, rate limiting, OTP/image/payment provider outage, worker retries, backup restoration, security and privacy tests; verify release gates. |
| AC-17 | Android install, login/logout/background/resume, deep link, push, camera/gallery, external share/dialer/WhatsApp, offline recovery, deletion link and Play data disclosures. |
| AC-18 | Abuse reports, scoped moderation, appeal, duplicate photo signal, warning and scam thresholds, log integrity with no raw identity. |

Definition of done: code reviewed, tests pass in staging, migrations tested and rollback documented, no mock/stub buttons in release flow, no critical/high security defects, legal/policy review complete, QA evidence accepted, owner visual approval on added screens, production monitoring and backups verified, staff trained and owner signs release checklist. A feature is not finished just because HTML mockup exists.

## 19. Operating metrics, ownership and budget

Weekly operational review:
- Supply: active listings by district/category, real new advertisers, percent verified, expiry/renewal and available sharing beds.
- Demand: visitors, searches, unique saves, call/WhatsApp taps and contact conversion proxy, share/QR use, search failures.
- Quality: approval times, rejection reason, verified badge revocations, scam cases per 1,000 ads, appeal outcomes, support response and deletion SLA.
- Technical: p95 latency/errors, DB CPU/connections, crash-free sessions, image bandwidth/cache hit, queue lag, OTP abuse/spend/recovery.
- Revenue after activation only: paying advertisers as fraction of eligible active, revenue per district/advertiser, boost repeat within 30 days, monthly churn, refunds, settlement mismatch. No revenue targets or conversion nudges in customer Free Mode.

Owner holds domain/DNS, hosting, DB, R2, SMS, Firebase, mapping, app-store and payment accounts; grant staff limited access, company-controlled recovery and MFA. Budget separately for hosting/database, R2 storage/operations, SMS OTP/reminders, maps, monitoring, developer/store fees, staff support/moderation, legal/accounting, gateway/future store billing, and contingency. Obtain current provider quotes before selecting. Use cost alerts and monthly limits without weakening account security or deletion.

## 20. Developer handover, open decisions and delivery checklist

### Decisions already approved (do not reopen without owner direction)

Single customer identity; free guest browsing/contact; basic OTP signup; NIC at first posting; verification independent of payment; external live verification, separate queues; business direct/upgrade same identity; all ads approved; customer account deletion; complete Free Mode with Super-only activation; Plus/Pro configurable and paid personal extras; no automatic conversion; original mobile-first blue flat CSS and UI approved; Colombo/Kandy first; Next.js website + Capacitor Android (no PWA), separate PostgreSQL/R2 architecture; no in-app chat, rent payments or escrow.

### Implementation decisions needing owner/provider/legal confirmation

1. Exact approved NIC rule/conversion and authoritative test corpus; identity ownership evidence checklist, reviewer training, alternative path for non-Sri Lankan advertisers if later permitted.
2. Default free personal/business active listing quotas, renewal limits, photo limits by later plans; 45 days listing/12 months identity targets remain configurable. Policy for already-live ads during identity expiry.
3. Business verification evidence and company representative transfer policy; team accounts deferred.
4. Retention and deletion SLA, legal hold, fraud-marker treatment after deletion, data processing locations, contracts, PDPA counsel and privacy contact.
5. Choose SMS, map, hosting and future payment providers; confirm store-compatible purchase channel and receipts/tax/refunds. No live prices set.
6. Production domain, package ID, support details, staffing and district capacity; exact RPO/RTO and launch traffic assumptions.
7. Policy for migration of free existing ads, prepaid benefits, complimentary membership, unsubscribed business baseline and rollback billing. No compulsory enrollment.
8. Additional screen mockups (account deletion, verification/business, admin and latent commercial) using unchanged visual system; accept functionality/accessibility changes before implementation. Approved CSS extracted verbatim; production tokenization may change implementation, not visual intent.

### Required developer delivery package

Source code and README; environment template without secrets; infrastructure and ownership register; schema/migration/seed scripts with RLS policy docs; API/OpenAPI and state/entitlement rules; shared UI/tokens plus component inventory and baseline screenshots; translations; customer website and signed Android release when ready; staff admin portal; provider setup guides; billing sandbox and Free/Paid test evidence; deletion/retention runbook and public URL; automated tests and load/security results; backups/restore and incident guide; staff training/manual; deployment/rollback scripts; policy drafts for lawyer review; release acceptance checklist and owner sign-off. No production secrets, real NIC evidence or test payment data inside repository.

## 21. Source documents and external policy references

Owner inputs:
- “Pasted markdown.md” — original plan, dated Dec 21, 2026.
- “Property platform UI preview - Customer app.html” — approved design reference (11 embedded customer screens). Companion CSS extracted directly from all-identical shared core; original HTML remains unchanged.
- Latest owner-provided “Property Book — Final User Management and Monetization Plan” — supersedes old signup/posting/business/verification/monetization rules.

External official references checked for deletion/privacy and future mobile billing; reassess before release:
- Google Play account deletion (in-app and web request): https://support.google.com/googleplay/android-developer/answer/13327111
- Google Play user data/retention: https://support.google.com/googleplay/android-developer/answer/10144311
- Google Play payments: https://support.google.com/googleplay/android-developer/answer/9858738
- Apple account deletion guidance: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- Sri Lanka Data Protection Authority FAQ: https://dpa.gov.lk/faqs
- Sri Lanka PDPA (official Act text; check amendments and current applicability): https://www.dpa.gov.lk/acts/Data%20Protection%20Act%20SL%20-%20English%20%282%29.pdf

**Final instruction to development team:** Implement the whole Property Book architecture and approved UI, launch as an unrestricted-to-browse and completely free marketplace with controlled advertising and strong privacy, and preserve the option to deliberately activate already-tested commercial features only when the owner approves. Never confuse identity, advertising permission, property verification, business status or paid membership. Account deletion and backend enforcement are launch-blocking requirements.

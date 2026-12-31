# Property Book • Release review

**Local test build only. Public release is blocked.** This revision supersedes earlier completion claims. The latest owner instructions override the December 23 plan on identity and monetization. Both switches default off. FREE blocks paid actions even if a Super Admin enables boosts. Only listing boosts remain in scope.

## Test access

Open http://127.0.0.1:3101/ and use a test number. Sandbox OTP appears in the browser. Existing staff sign in separately at /admin/login with their assigned portal. Never forward the port or use real customer details. Test credentials are not included. On Windows with Node 22 and the supplied local test environment, restart from the checkout with `powershell -File scripts/start-test.ps1`. Build with PB_LOCAL_ONLY=true for Next start. Test records use the owner's approved Supabase project and Cloudflare R2.

## Current evidence

* Supabase migrations 0009–0014 applied. FREE, require_nic false, boost_enabled false. Four expected listing, media and promotion triggers installed. Authenticated users lack execute access to apply_staff_control. Saves and likes use RLS. A second signed-in account could not read either test row.
* Temporary Super Admin, Central Admin, Area Admin, Support and Finance logins passed. Staff portal, queue, audit, team and control access checked per role. District assignment and removal, permission grant and revocation, staff suspension, reactivation and session revocation requests passed. Suspended staff and customers received 401 on the queue. Central Admin could not enable NIC.
* Customer signup, language preference, individual business approval, Kandy land sale draft, price edit, three processed photos, submission, out-of-district denial, changes requested, correction, approval, public listing and photo, contact suppression, pause, public removal, delete and customer suspension/reactivation passed. The connected five-listing browser run cleaned up all 15 test photos and six synthetic profiles. Audit history remains.
* Local checks covered NIC, boost, category and district switches in both directions and stale versions. The shared project stayed in FREE mode. Unit tests exercised all four purposes against nine categories. Playwright inspected the available form controls for all 19 supported purpose and category pairs in the isolated app. Five representative combinations went through connected approval.
* The 97 local page and method probes returned 40 OK, one redirect and 56 client errors for unauthenticated, missing, invalid, disabled or retired routes. No 5xx. This is a smoke check, not full endpoint coverage. The gallery has 20 sandbox screens at four widths. It does not cover every role and state.

## Browser regression

The Edge script uses independent customer and staff contexts with synthetic test data. Each test listing receives three generated PNG patterns. The reviewer opens and decodes the processed photos before approval. The script reloads the owner page and checks persisted category, status and numeric fields via the owner's session.

| Posting choice | Fields checked | Connected result |
| --- | --- | --- |
| Rent • Shop | 850 sq ft, 3 parking spaces, 12 months, six months of advance at LKR 75,000, fixed water fee and separate electricity meter | Approved and publicly displayed LKR 450,000 advance and three-phase power |
| Rent • House | 2 bedrooms, 1 bathroom | Approved |
| Sale • Land | 12 perches at LKR 500,000 per perch, total LKR 6,000,000 | Approved |
| Lease • Commercial | 825 square feet, 36 months, LKR 2,400,000 total, LKR 66,666.67 monthly equivalent | Approved |
| Room sharing • Bed space | Per room, 5 total, 2 available | Personal quota denied the fourth submission. Individual business approval unlocked it on the same account |

The listing API previously surfaced expected database refusals as 500 responses. The handler now returns 422 with allowlisted guidance for quota, photos, eligibility and unavailable posting options. Other database messages stay private. No additional schema change was needed after 0014.

The final isolated browser run also passed zero-bed occupancy and reopening, extended-field search, saving and restoring a prior posting configuration, registered-company submission, duplicate-photo rejection, availability confirmation, pause and resume, requested corrections, title edit and resubmission, sold status and removal, customer suspension and reactivation with stale session denial, and NIC, paid boost, land and Kandy switches in both directions. Shared configuration remained unchanged.

The staff test creates four subordinate users through the Super Admin form, signs into each portal, checks team menu visibility, suspends each account, verifies its queue returns 401, then reactivates it. A selector originally matched district buttons outside the dialog. It now targets the create-account dialog. Repeated isolated runs reached the staff login rate limit. A fresh isolated test process passed without changing the limit.

## Posting configuration

Open Super Admin → Posting settings → Configure posting forms. Select a purpose and category. Configure advertiser eligibility, stop new posts, change subtype choices, hide or require extended fields, order them within sections, and add text fields. Save with a reason. To restore settings, load a prior configuration and save the selected combination. The history selector reads the last 20 changes. Form versions use the existing append-only audit table. Listing answers and public summaries use the existing attributes JSON. No new migration was required.

The screens share a form engine. Super Admin can add top-level categories for rent, sale or lease, and override fields by subtype. Sharing remains constrained to the three supported bed and room categories. Base price and measurement requirements, quotas, approval mode, expiry and photo limits remain fixed in the form manager. Simultaneous writes should be serialized at database level before multi-admin rollout. The UI checks versions but the read and insert are separate. Historical listing summaries persist until the owner edits the listing.

The posting experience uses grouped sections with a preview and photo step. Choose a different cover or move a photo later while the draft is editable. Map coordinates are rounded to two decimals unless the advertiser explicitly publishes a six-decimal pin. Explore uses only advertised points and estimates distance when the visitor grants location access. OpenStreetMap frames were blocked by the test to avoid transmitting test locations. The marker URL and local filters were verified, not third-party map rendering. The facilities panel uses the available values in the loaded listings. Text search includes the extended summary. The sharing price choice is kept in listing attributes while the legacy price period stays person_month. The web app displays the chosen basis.

## Latest release checks

* The isolated browser run exercised map placement, utility filtering, custom categories, subtype access settings, draft photo reordering and form history. No custom category was created in the shared database.
* A connected disposable Support account enrolled in Supabase TOTP. Password alone was denied access to queues. The valid authenticator challenge granted access, then the temporary account was removed. Existing staff need enrollment and recovery procedures before enforcing production access. Turnstile widgets and server checks are wired but require live site and secret keys. Public OTP requests fail closed while SMS remains unconfigured.
* The 72-request local smoke run used 4 concurrent clients and sample data. Feed, search and detail p95 times were 157, 100 and 109 ms. These figures do not measure Supabase, storage or real-world production load.
* Preflight is expected to exit nonzero against the test environment. Missing settings include live SMS, Turnstile, production session secret, MFA flag and HTTPS origin. Review test records before release. Do not deploy the test launcher or expose either test port.

## Phase assessment

| Phase | State | Work remaining |
| --- | --- | --- |
| 1 Security and deletion | PARTIAL | Live Turnstile verification, proxy and limit validation, public OTP deletion, purge and retention job, exhaustive role matrix and RLS review |
| 2 Authentication | PARTIAL | Live SMS, staff enrollment and step-up, rotation failure handling, phone change and recovery |
| 3 Identity and business | PARTIAL | Confirm NIC conversion rules, permanent secret and legal basis before enabling. Rehearse registered company and resubmission |
| 4 Listings | PARTIAL | Active photo revisions, performance analytics beyond views, permanent approved media storage and live field-check operations |
| 5 Operations | PARTIAL | Atomic multi-table decisions, complete queue and permission coverage, SLA and field-by-field revision differences, larger customer directory pagination |
| 6 Customer tools | PARTIAL | Saved search delivery, localization, support and recovery follow-through |
| 7 Boost payments | BLOCKED | Provider, owner pricing, checkout, signed webhook, reconciliation, refunds, feed limits and rollback. Keep off |
| 8 Release | PARTIAL | Full keyboard and language QA, k6, production R2 and hosting, Android ID and signing keys, Play review and legal review |

## Commands

Run from the repository with the isolated server on 3100 and the connected server on 3101. The local suite requires a matching ephemeral PB_LOCAL_REVIEW_PASSWORD. Leave PB_TEST_RECORDS unset for isolated checks. Set PB_TEST_RECORDS=approved only for the connected test commands with --env-file. Use a disposable test environment only.

```
npm run typecheck
npm test
npm run verify:design-lock
npm run build
npm audit --omit=dev
node scripts/browser-workflow.mjs
node scripts/test-local-load.mjs
node --env-file="$HOME/Downloads/.env" scripts/test-mfa.mjs
node --env-file="$HOME/Downloads/.env" scripts/check-launch.mjs
node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/browser-workflow.mjs
node scripts/test-local.mjs --inventory
node scripts/test-local.mjs
node node_modules/@playwright/test/cli.js test tests/local-ui.spec.mjs --workers=1 --reporter=list
node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/test-connected.mjs
```

32 tests passed. Shared design references matched. Production build passed. No runtime dependency vulnerabilities were reported during this review. Local UI and API scenarios passed. No public deployment or live payment was attempted.


## Posting and live preview verification

Required category fields come before optional sections. House, apartment and annex require bedroom and bathroom counts. Room requires bathroom count, land requires area and commercial requires subtype and floor area. Main labels support Sinhala and Tamil. Optional labels and admin screens still need translation review. The live local browser showed two listings for Super Admin and one for Kandy Area Admin. Central staff management, support cases, finance audit view (empty), and the customer Kandy pin with exact sharing off were opened. Connected Playwright passed and removed 15 photos and six test profiles.

## Web release candidate verification

Scope excludes deployment, live OTP and two-step verification. The 60 API method/path and 37 page probes now assert expected status codes. Coverage includes intentional 404s and missing credentials. The 70 admin checks cover ten methods across guest, customer and five staff roles, using incomplete payloads on write routes. Successful write scenarios are separate tests. Do not treat this as full branch coverage.

The posting wizard now previews Rs. values with lakh and crore equivalents, suggests an editable town-based title and preserves manual totals when changing land area. Re-selecting the current purpose keeps the form. The three fonts ship with the app. Invalid numeric filters, arrays and null bodies in listing and account updates are rejected. Database failures in listing and staff routes have safer responses.

The connected browser run used five listings, three generated images each, and a public map coordinate link. It removed 15 photos and six profiles. Connected API tests separately checked owner and reviewer visibility, guest restrictions before approval, public visibility after approval and removal from public view after pausing. They also checked suspension, reactivation and session revocation. No test profiles remained from that run. The final health-only change adds /api/v1/health?ready=1 for schema availability and R2 configuration. It does not verify bucket writes or replace release preflight.

Use a clean checkout with npm ci and npm run build, PB_LOCAL_ONLY=false. On Windows run scripts/package-local.ps1 to assemble a new standalone directory. Run node apps/web/server.js from the package with runtime configuration supplied separately. Rebuild on the intended host OS for native dependencies. Never deploy sandbox settings. Additional checks used PB_CANDIDATE=1 to select temporary loopback servers.

Clean installation with npm ci --no-fund --no-audit and npm run build passed. The first linked copy lacked Next.js after packaging. The clean install solved that issue and the packaging script now rejects a linked dependency root. The independent Windows package served /post and 11 assets. Readiness returned 503 isolated and 200 with test services. Packaged reruns passed 97 probes, 70 admin checks, the isolated workflow, 72 bounded requests and the 4-width UI test. This does not certify production load or operational readiness. Prior phase limitations still apply.

Additional commands

```
npm audit --omit=dev
./scripts/package-local.ps1
node scripts/check-standalone.mjs
node scripts/test-local-load.mjs
```

## Latest review, verification and expiry pass

**Release decision: hold public launch.** This section supersedes earlier route counts and supersedes the old listing review notes. Live deployment, phone provider setup and two-step verification remain outside this local release pass.

- The SQL editor applied migrations 0015, 0016 and 0017 to the approved Supabase test project. The five-minute maintenance job had two successful runs when inspected. Five concurrent requests for a bucket with two permits yielded two permits and three retry delays. Production uses the database limit function and needs a strong signing secret. Test traffic uses the local limiter.
- Active listing edits now create private revision snapshots. The owner sees the review status, staff compare the proposed listing with the live version, and the guest keeps seeing the approved version. Rejection, resubmission, approval and duplicate decisions were tested. Changes to bed availability can go live immediately. Replacing photos on active ads is still outside this review workflow. Pausing or changing a listing while a review is outstanding can supersede the pending version.
- Verification requests start in My Listings. Staff can request more information, reject, verify or revoke the badge. The badge, decision and audit row are saved in one database transaction. A new approved revision or leaving active status invalidates the badge. Tests used synthetic evidence. Staff still need a real external check process.
- Active ads show expiry dates and listing views. Counts are page views recorded after 1.2 seconds on a visible detail page, not unique visitors. The counter retries competing updates and may undercount during heavy traffic. Additional performance metrics and production-scale load validation remain open.
- The connected tests exercised scoped temporary expiry, renewal, hidden pending media, administrative controls and review. An earlier cleanup left one test profile referenced by revisions. Those synthetic records were removed, zero were left, and cleanup now removes test verification and revision rows before checking for remaining profiles.
- The latest inventory has 61 API method/path pairs and 37 pages. Scope is expected response status, not comprehensive branch coverage. All 70 isolated role checks passed. Playwright checked 19 posting combinations, five public image galleries, live edit publication, badge visibility and immediate sharing availability. The responsive suite used 360, 390, 768 and 1440 px.
- Remaining gaps include production Turnstile and session configuration, testing the target host and its proxy headers, backups and restore rehearsal, comprehensive RLS and accessibility checks, legal retention and account purge, permanent approved photo storage, saved search alerts, full language coverage and recovery. Listing revision publication and audit are still separate writes. Keep paid services and NIC off. Live OTP, mandatory staff MFA and HTTPS origin still fail public preflight.

Additional commands run in the release checkout or its separate build directory

```
npm run build
npm run typecheck
npm test
npm run verify:design-lock
npm audit --omit=dev
node scripts/test-maintenance.mjs db/migrations/0015_operational_limits.sql
node scripts/check-standalone.mjs
node scripts/test-local.mjs --inventory
node scripts/test-local.mjs
node scripts/browser-workflow.mjs
node scripts/test-local-load.mjs
node node_modules/@playwright/test/cli.js test tests/local-ui.spec.mjs --workers=1 --reporter=list
node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/test-connected.mjs
node --env-file="$HOME/Downloads/.env" scripts/check-launch.mjs
```

PB_CANDIDATE=1 selects loopback ports 3130 and 3131 for the test clients. Connected writes used PB_TEST_RECORDS=approved and only the designated test project. Never set these test flags for the public site.

## Local candidate 39 - release review

Local only. No deployment, production switches or scheduled destruction. Use http://127.0.0.1:3130/auth with synthetic numbers and the displayed sandbox code. The isolated preview does not persist records across restarts.

| Area | Result | Evidence and open requirements |
|---|---|---|
| Session and Turnstile | PARTIAL | Origin, HTTPS cookie and hostname checks added. Cloudflare dummy responses tested separately. Supply a real domain, keys and session signing secret and retest over HTTPS. |
| Photos | PARTIAL | Test Supabase migrations 0018-0020 applied. New approvals use private R2 storage. Playwright verified the old image stayed public through review. Inventory legacy staged photos and reconcile retired or orphaned objects before launch. |
| Erasure | PARTIAL | Synthetic account passed hold, due, deletion and retry checks. After approved retention periods are reflected in due dates, configure a restricted scheduled worker with failure alerts. Review dry runs before enabling --apply. No schedule enabled. |
| Localization | PARTIAL | Signup locale switching and mobile wrapping checked. Finish remaining English text, especially validation, consent and staff screens. Obtain native review. |
| Alerts and recovery | PARTIAL | Saved searches and in-app alerts tested. Lost SIM submits a callback request. Support must verify identity manually. No automatic account transfer or external alert delivery. |
| Release engineering | PARTIAL | Local HTTP sampling, route inventory and synthetic two-table PostgreSQL restore with deletion replay. Still need representative staging load, access review and a real database and object storage restore drill. |
| Legal | BLOCKED | Draft multilingual privacy copy. Owner deferred operator, privacy contact and retention terms. Counsel should review notices, consent, retention, support verification and data processors before publication. |
| Live SMS and staff MFA | BLOCKED | Excluded from this local review. Required before launch. |

Commands for this review (test flags and credentials supplied separately)

```
npm run typecheck
npm test
npm run verify:design-lock
npm run build
npm audit --omit=dev
node scripts/test-local.mjs
node scripts/test-local-customer.mjs
node scripts/browser-workflow.mjs
node node_modules/@playwright/test/cli.js test tests/local-ui.spec.mjs --workers=1 --reporter=list
node scripts/test-release-load.mjs
node scripts/test-backup-restore.mjs
node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/test-connected.mjs
node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/test-purge.mjs
node --env-file="$HOME/Downloads/.env" scripts/check-launch.mjs
```

Connected checks used the preceding candidate with approved synthetic test records. The latest browser checks used isolated localhost. The route inventory records anonymous responses and does not certify all role and action combinations.

## Web release review - 28 December 2026

Property Book is a public test service on https://book.staginternational.co. Render watches render-preview. This report distinguishes API fixtures from public login capabilities. No Android or iOS work was included.

| Web release area | State | Evidence and limitations |
|---|---|---|
| Authenticated site testing | PASS for disposable fixtures | Hosted tests used two new customer accounts and five staff roles with provider-issued sessions. No public test endpoint can create those sessions. The public fictional-number demo stays read-only. |
| Posting | PARTIAL | Playwright verified the dynamic category and measurement controls for all 19 combinations on Render. A land sale ran through the full hosted approval lifecycle. The other combinations did not each receive an end-to-end hosted publication. Local regression covered all four purposes, maps, contact controls and live revisions. |
| Account tools | PASS for tested paths | Hosted profile edits, preferred language, business approval, contact validation, saved items, likes, follows, saved searches, matched alerts, support and appeals, account restriction and reinstatement. Real SMS excluded. |
| Moderation | PASS for tested paths | Five roles, MFA-only API access, district denial, field visibility, re-review, request changes, report dismissal, audit access, permissions, staff suspension and session revocation. Switches tested locally only. No commercial flag or identity requirement enabled on the live service. |
| Photos | PASS | 0021 installed in the test project. Draft owner removal, stale rejection, reordering, re-upload, R2 promotion, staged photo privacy and post-approval replacement verified. Detached objects retained for cleanup. Five synthetic objects removed and zero test profiles remaining in the final run. |
| Staff authentication | PARTIAL | Turnstile managed widget restricted to the custom domain. Server secret and client key installed. Browser verified widget loading. Disposable Supabase MFA tests denied password-only access and confirmed TOTP queue access. First-use QR tested separately. A real operator still needs to confirm the complete hosted challenge and authenticator login. Existing staff without an enrolled factor require administrator-assisted enrollment. |
| Search visibility | PASS for preview | Demo mode blocks indexing. Sitemap omits demo listings. Canonical and Open Graph metadata checked. Sample UUIDs are filtered from repository results when demo mode and test flags are disabled. Archive sample data and review all seeded accounts before public release. |
| Maintenance | PARTIAL | Scheduled database maintenance active every five minutes, latest run succeeded. Isolated SQL tested quota limits, eligibility, identity gate, expiry and limits. Permanent erasure remains disabled pending approval of retention rules and worker credentials. |
| Localization and legal | PARTIAL | Expanded Sinhala and Tamil for terms, staff portals, queues, photo management and preview. English operational messages remain. Draft notices await native and legal review. Supply PB_OPERATOR_NAME, PB_PRIVACY_CONTACT, POLICY_VERSION, PB_LEGAL_REVIEW_VERSION and an approved retention schedule. |
| Recovery and performance | PARTIAL | Local synthetic PostgreSQL restore matched checksums and replayed erasures. No hosted backup was restored. Need a separate restore target, a protected database export, an R2 backup and a representative staging load test. |

### Reproduction

Run npm run typecheck, npm test, npm run verify:design-lock, npm run build and npm audit --omit=dev. The isolated loopback candidate uses PB_CANDIDATE=1 and port 3130. Never deploy local testing flags. The public preview uses PB_DEMO_LOGIN=true and neither EXPOSE_SANDBOX_OTP nor PB_TEST_ENVIRONMENT.

- node scripts/test-web-pages.mjs
- node scripts/test-live-demo.mjs
- node scripts/test-hosted-timing.mjs
- node scripts/test-posting-limits.mjs
- node scripts/test-maintenance.mjs db/migrations/0015_operational_limits.sql
- node scripts/test-backup-restore.mjs
- node scripts/test-local.mjs --inventory
- node scripts/test-local.mjs
- node scripts/browser-workflow.mjs
- node node_modules/@playwright/test/cli.js test tests/local-ui.spec.mjs --workers=1 --reporter=list
- node scripts/test-release-load.mjs
- node --env-file="$HOME/Downloads/.env" scripts/test-mfa.mjs (loopback 3101 with PB_TEST_RECORDS=approved)
- node --env-file="$HOME/Downloads/.env" --experimental-strip-types scripts/test-connected.mjs (only approved test project with PB_TEST_RECORDS=approved and PB_HOSTED_TEST=approved, briefly publishes synthetic data)

Before launch remove PB_DEMO_LOGIN, archive demo content, provide real authentication and approved policy settings, and rerun scripts/check-launch.mjs. The launch guard intentionally fails with incomplete configuration.

## Hosted demo posting correction - bd7a7cc

This section supersedes the earlier read-only preview description. The login demo supports isolated test drafts, gallery uploads and a simulated review submission. It never inserts the demo records into the real moderation queue or public feed. The preview belongs to one browser and ends after 30 minutes, logout, or process restart. It is intentionally limited to three drafts and does not grant access to customer records or admin actions.

The hosted Playwright run (node scripts/test-live-demo.mjs) opened Post as a guest, signed in with the displayed test code, returned to Post, refreshed, saved a land sale, uploaded three different images, reopened My listings, refreshed again, submitted and checked pending review. Guest access to the test property and its media was denied. Logout removed access. All 32 unit tests, type checking and design checks passed.

The authenticated synthetic provider workflow is separate. It exercised real R2 storage and staff approval on the hosted service. Resuming a paused ad sent it for review and the server refused to mark it sold until approval. Cleanup verified five image removals and zero test profiles. The hosted layout check covered 18 paths at 360, 390, 768 and 1440 px with no horizontal overflow. The final low-volume hosted sample completed 28 requests at concurrency 1, 2 and 4. This does not establish production capacity.

Remaining release conditions include actual customer authentication, owner staff authenticator enrollment and a human Turnstile sign-in test, approved legal and retention information, guarded purge scheduling, a real backup and recovery rehearsal, review of residual English copy, removal of test accounts and sample data before launch, and representative production load testing. Keep test flags off except PB_DEMO_LOGIN during the preview.

### Hosted web lifecycle verification at a351ffd

PASS for the tested live browser flows on book.staginternational.co with synthetic customers and an MFA reviewer. Customer and staff sessions used Supabase fixtures. The separate mobile demo checked sandbox login and posting after reload. Identity evidence was synthetic with NIC off.

- Personal land sale, customer approval, business conversion, boarding house and bed space sharing passed. Staff approved each listing and property. Guest views decoded all nine approved photos and displayed verification. Both shared properties reached full occupancy.
- Before the fix, one detached draft photo and six photos on two removed posts remained stored. After the fix, each removal returned zero matching R2 objects. Account deletion with the final listing attached returned a detached receipt, removed the tested profile, Auth user, business, verification and listing records, and left all ten tracked keys absent in all three buckets. Both runs removed the temporary reviewers.
- Commands passed: npm run typecheck, npm test (32), npm run verify:design-lock, npm run build, node scripts/test-live-demo.mjs. With PB_TEST_RECORDS=approved and PB_HOSTED_TEST=approved and a private environment file, run node --env-file=<file> --experimental-strip-types scripts/test-hosted-lifecycle.mjs and node --env-file=<file> --experimental-strip-types scripts/test-purge.mjs only on the authorized test project.
- PARTIAL for operational retention. Holds and retry behavior passed. No bulk historical cleanup, backup erasure, or automatic retry scheduler enabled. An owner-approved backup and retention policy is still needed. Closing a post hides it. Explicit removal erases photos and keeps the listing record until account purge.

## Web release verification

Tested https://book.staginternational.co with disposable fixtures and isolated local builds. The deployed web changes are in 88832a5 and 2fb1737. No real identity evidence or real mobile OTP was used.

| Area | Result | Evidence and limits |
| --- | --- | --- |
| Posting | PASS | Hosted Playwright verified category and field visibility across 6 rent, 4 sale, 6 lease and 3 sharing combinations. The isolated build exercised draft, three uploads, submit, approval, public detail and removal for all 19. |
| Replacement and reapproval | PASS | Connected test preserved the public version until approval and checked durable storage, stale requests, resubmission and duplicate decisions. |
| Staff roles | PASS | Super, Central, Area, Support and Finance sessions used test MFA. A district filter could not expose an out-of-area listing. Assignment, removal, grant, revoke, suspension, reactivation and session revocation passed. |
| Customer state | PASS for access | Super Admin suspension blocked My listings, restoration returned access, and a database-seeded restricted customer was denied. A separate restricted-state admin toggle was not tested. |
| Alerts | PASS | A newly approved property matched a saved search and generated an in-app notification. No SMS or email delivery was tested. |
| Lost SIM | PARTIAL | Local request reached the support queue. Hosted synthetic tickets required support review and an outcome, rejected repeated closure and erased callback details. Changing an actual login number remains dependent on independent identity and mobile verification. |
| Expiry | PASS | Supabase cron job property-book-expire-v1 runs every five minutes. A successful scheduled run had zero listings due. Expiry and renewed approval were separately tested with a disposable listing. |
| Sinhala and Tamil | PARTIAL | Added translations for guest posting, search, staff entry, settings, safety, help and deletion. Screen checks covered 13 routes per locale. Authenticated pages, all validation errors and human translation quality have not been exhaustively verified. |
| Accessibility | PASS for automated checks | 20 hosted routes at 360, 390, 768 and 1440 px plus initial Tab focus after forms loaded. Axe tested 13 routes per language at 360 px for Sinhala and 768 px for Tamil. Zero reported violations or horizontal overflow. These checks exclude third-party frames and do not certify WCAG compliance. |
| SEO | PASS for metadata checks | Canonical URL, Open Graph title and URL, Twitter card, sample noindex, robots and sitemap exclusion checked. Local approved house pages included the cover image in Open Graph metadata. External social networks and indexing remain unverified. |
| Performance | PASS for bounded tests | Isolated release server handled 960 requests with zero errors across 4, 12 and 24 concurrent workers. At 24 workers p95 was 707 ms for home, 550 ms for search, 683 ms for detail and 104 ms for the feed API. Render returned success for 28 reads up to four concurrent workers, maximum 1254 ms. No production capacity claim. |
| Storage | PASS | After fixture cleanup, all three buckets returned zero objects. No historical deletion needed. The inventory command is read-only. |

Commands used include npm run typecheck, npm test, npm run verify:design-lock, npm run build, node scripts/test-web-pages.mjs, node scripts/test-accessibility.mjs, node scripts/test-hosted-timing.mjs, node scripts/test-release-load.mjs and node --experimental-strip-types scripts/test-all-posts.mjs. Connected testing used node --env-file=<private-file> --experimental-strip-types scripts/test-connected.mjs with PB_TEST_RECORDS=approved and PB_HOSTED_TEST=approved. New customer-control and recovery checks ran separately against disposable fixtures. The inventory used node --env-file=<private-file> --experimental-strip-types scripts/storage-inventory.mjs. Both connected cleanup checks reported zero remaining test profiles.

### Connected sandbox signup
Hosted Playwright test scripts/test-hosted-lifecycle.mjs --sandbox-signup passed browser-bound Sri Lankan number signup, repeat login, unrelated browser denial, private room submission, MFA review queue visibility and cleanup of three R2 objects and both test accounts. Device cookie lasts 30 days from last login. No number ownership is verified. The zero-number preview remains isolated. All 51 tests, typecheck and design lock passed.
Hosted test mode staff login uses passwords with Turnstile. Disable PB_DEMO_LOGIN to restore MFA. Password session, dashboard, queues and guest denial passed. Automated login form timed out. For regression scripts set PB_TEST_PASSWORD_ONLY=true with PB_HOSTED_TEST=approved.

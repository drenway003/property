# Property Book • Google Flow AI implementation brief

Use the December 23 v2.1 plan with the latest owner changes. Keep the current shared components and packages/ui/styles/ui.css. No other stylesheets, tokens, new palette, gradients or mock success states. Use synthetic data in previews. Never upload .env, user records or identity documents to a design tool.

## Screen walkthrough

1. Show guest browsing, language choice, sign-up, sign-in, resend cooldown, invalid code and recovery. The browser code is local test UI only. Require verified SMS in public builds. Restore language and return to the requested screen.
2. Show Post, choose Sale, Rent, Lease or Room sharing, then filter options using posting-options and the category rules in lib/posting.ts. Show only available districts. Use total, monthly, lease total or monthly per person as appropriate. Land needs perches. Commercial uses floor area, parking and bathrooms. Sharing uses total and available beds and bathrooms. Clear stale fields on category change.
3. Show location, description, independent call and WhatsApp choices, draft save, 3–15 processed photos, removal, duplicate feedback, preview and review submission. NIC is off. Omit the form and prompts entirely unless enabled. When enabled, use masked summaries and info-required recovery.
4. Show My Listings by status, correction reason, edit and resubmit, pause, renew, sold or rented and delete. Finish pending revisions so a previously approved version remains public until material edits pass. Compare price, photos, location and type in review. Add metrics, property verification and expiry jobs.
5. Show business status for individual and registered company paths on the same account. Cover approval, more information, rejection and suspension.
6. Show role-specific staff sign-in and mandatory MFA. Review listing, verification, business, reports, appeals and support with timers, reasons and an audit trail. Enforce district and permission checks on the server. Show team grants, expiry and revocation, customer search and suspension, catalog availability and version conflict recovery. Test concurrent decisions and rollback on failed writes.
7. Only Super Admin changes NIC and boost switches. Both default off. FREE overrides boost. Never offer subscriptions, bump or featured. Keep checkout disabled until reviewed provider integration, idempotent credit use, report cancellation, refunds and feed limits pass staging.
8. Complete alerts, notifications, data export, deletion receipt and retention workflows. Test loading, offline, retry, keyboard and empty states at 360, 390, 768 and 1440 pixels in English, Sinhala and Tamil.

## Acceptance

Use the real routes and verify persisted results after refresh. Run the commands in STATUS.md. For each page list role, route, action, before and after state, denied case, screenshot and remaining blocker. A generated walkthrough is a visual reference only. Keep deployment on hold until release gates pass.

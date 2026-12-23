# Property Book — AGENTS.md

Binding instructions for all coding agents working on this repository:

1. Read `docs/Property_Book_Final_Codex_Execution_Plan.md` and `docs/progress/STATUS.md` before changing code.
2. NEVER modify files in `docs/design-reference/`. Run `npm run verify:design-lock` to verify SHA-256 hashes.
3. Single canonical CSS: `packages/ui/styles/ui.css`. No gradients, glass, blur, glow, neon, or alternate palettes. Solid fills, 1px borders, `#1B64D6` primary, `#067647` property badge.
4. Platform contract: conventional responsive Next.js SSR website + Capacitor Android shell. **NO PWA, NO service worker, NO web app manifest or install prompt.**
5. **FREE mode enforced by default** on both server and client. Never expose paid plans, prices (other than property prices), upgrades, checkouts, boosts, or `Promoted` tags while `platform_mode === 'FREE'`.
6. One account for customer and advertiser. Basic signup uses name, Sri Lankan mobile OTP, and language (optional email). Legal name/NIC/DOB only at first post or voluntary verification. Never log or expose raw NIC/DOB/OTP or private document URLs.
7. Independent blue user badge and green property badge. Never tie badges to payment.
8. Real account deletion (in-app + public `/account/delete`), never mere deactivation.
9. Never commit `.env*` (except `.env.example`), secrets, service keys, signing keys, or real personal data.
10. Never reuse KAGA production infrastructure or data.

# Property Book

Mobile-first Sri Lankan real estate classified marketplace (Next.js SSR website + Capacitor Android shell, Supabase PostgreSQL/PostGIS backend). **No PWA, no service worker.** Launches in **FREE mode** by default.

## Quick Start (Localhost)

```bash
npm install
npm run verify:design-lock
npm test
npm run dev
```

Open `http://127.0.0.1:3000`.

### Key Routes
- `/` — Home Feed (Mobile & Desktop 3-column layout, exact approved design, FREE mode)
- `/listings/[slug]` — Property detail, safety warning, Call/WhatsApp contact sheet, share preview
- `/listings/[slug]/qr` — Printable A4 To Let QR board
- `/explore` — Map & Near Me search (1/2/5 km approximate geo pins)
- `/search` — Trilingual Smart Search (English / Sinhala / Tamil)
- `/advertisers/[slug]` — Advertiser trust profile (factual signals, no star ratings in v1)
- `/post` — 8-step posting wizard including Room Sharing (screen 04) & NIC format validator
- `/saved` — Saved properties & follows
- `/profile` — Unified customer/business/verification hub & language switch
- `/auth` — Basic mobile OTP signup/login (no NIC/DOB at signup)
- `/account/delete` — Public & in-app genuine account deletion request
- `/admin` — Scoped staff operations console & FREE mode lock panel
- `/safety` & `/privacy` — Safety guidelines & draft privacy retention summary

## Applying Supabase Migrations
See [docs/runbooks/SUPABASE_SETUP.md](docs/runbooks/SUPABASE_SETUP.md). Never commit `.env.local` or secrets.

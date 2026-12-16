# Payment Recovery Desk

**100% free web app that chases clients who don't pay on time, so a business gets its stuck money back.**

Built for India micro businesses, freelancers, agencies, contractors and suppliers whose work is delivered but payment is stuck 30–90+ days. Core promise: *see every rupee stuck, chase it professionally, and be legally ready on day 46.*

## Design

Premium fintech UI, mobile-first: gradient money hero with count-up totals,
floating pill navigation, client avatars with payment-score bars, severity
pills, a visual chase ladder, bottom-sheet forms, dark-mode support and
reduced-motion-safe micro-animations. The standalone build shares the exact
same `App.tsx` / `theme.css`, so the GitHub copy always matches this design.

## Features (all free, no paywall)

- **Dashboard** — total stuck, overdue now, due this week, recovered this month, aging buckets (not due / 1–15 / 16–45 / 46–90 / 90+ days) and today's chase list.
- **Invoices** — client, amount, invoice no./date, acceptance/delivery date, agreed payment days (max 45), Udyam flag, phone/email, status (sent/viewed/promised/part-paid/paid/disputed), CSV import + template.
- **Client page** — total owed, average days late, broken promises, payment score (from your own data only) and full timeline.
- **Chase ladder** — templates for Day −3, due date, +3, +7, +15 (with interest note), +30 final notice and Day 46 legal-ready. Send via WhatsApp deep-link, email draft or copy text. **No auto-send — you approve every message.**
- **Promise tracker** — record "paying Friday" promises; broken promises are flagged automatically.
- **MSME interest calculator** — default 18.75%/year (3× RBI Bank Rate 6.25%, Dec 2026), compound monthly, editable rate, with source + disclaimer.
- **Evidence pack** — export PDF/CSV (invoices, acceptance dates, reminder log, promises, interest sheet) plus an MSME ODR filing checklist for [odr.msme.gov.in](https://odr.msme.gov.in). You file it yourself.
- **Settings** — business profile, Udyam number, reminder tone, export all (JSON/CSV), import backup, delete all data.

## Privacy & rules

- **Starts empty.** No demo data, no fake clients or amounts.
- **No bank login. No payment collection. No account.**
- **Local-first:** all data lives in each visitor's own browser (`localStorage`). Nothing is sent to a server, so the app can be hosted free as a static site and every visitor's data stays private on their device.
- Export/import/delete your data anytime from the **More** tab.

## Legal note

Delayed-payment interest and the 45-day maximum are general information based on the MSMED Act; the default rate (18.75%/year = 3× RBI Bank Rate 6.25%, Dec 2026) is editable because the Bank Rate changes. **This is not legal advice** — verify your claim with a CA or lawyer before filing.

## Run / deploy (free)

The client is plain React + TypeScript with no server dependency
(`client/src/App.tsx`, `client/src/lib/core.ts`, `client/src/theme.css`).
Libraries used: [Lucide](https://lucide.dev) icons, [Recharts](https://recharts.org)
dashboard chart, [jsPDF](https://github.com/parallax/jsPDF) evidence-pack PDF,
Tailwind CSS.

To host it free for everyone on **GitHub Pages** or **Cloudflare Pages**:

1. Create a Vite React-TS app (or use this repo's `client/` folder as the source).
2. Use `standalone/main.tsx` as the entry (plain ReactDOM, no platform SDK) and
   `standalone/index.html` as the page shell; keep `client/src/App.tsx`,
   `client/src/lib/core.ts` and `client/src/theme.css` as-is.
3. `npm install react react-dom lucide-react recharts jspdf` (+ Tailwind v4 for `theme.css`).
4. Build (`vite build`) and deploy the static output — GitHub Pages, Cloudflare
   Pages and Netlify all host it free. Each visitor's data stays in their browser.

> Note: `client/src/main.tsx` and `server/` in this repo are the Muse web-artifact
> shell (the server stores nothing — it only publishes product info). For a public
> static deployment, use the `standalone/` entry instead; the app logic is identical.

## License

Free to use. Built by [Divyesh Builds](https://github.com/divyeshbuilds).

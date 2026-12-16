# Payment Recovery Desk — Blueprint
Date: 2026-12-16 | Status: plan only, no build approved

## One line
Website that chases clients who don't pay on time, so a business gets its stuck money back.

## Who it's for (v1)
India micro businesses, freelancers, agencies, contractors, suppliers.
Pain: work delivered, invoice sent, payment stuck 30-90+ days.
Not for: large finance teams (they have ERP/FinFloh), accounting replacement.

## Core promise
"See every rupee stuck, chase it professionally, and be legally ready on day 46."

## Screens
1. Dashboard
   - Total stuck, overdue now, due this week, recovered this month
   - Buckets: not due / 1-15 / 16-45 / 46-90 / 90+ days overdue
   - Today's chase list (who to remind today, one tap)
2. Invoices
   - Add: client, amount, invoice no/date, acceptance/delivery date, agreed payment days (max 45), Udyam yes/no
   - CSV import; photo/manual entry; status: sent/viewed/promised/part-paid/paid/disputed
3. Client page
   - Total owed, avg days late, broken promises, payment score (own data only)
   - Full timeline: invoice, reminders, promises, payments
4. Chase ladder (templates, approval before send)
   - Day -3 gentle heads-up; due date polite; +3 reminder; +7 firm; +15 serious + interest note;
     +30 final notice; +46 legal-ready (ODR evidence pack)
   - Channels: WhatsApp deep-link, email draft, copy text. No auto-send in v1.
5. Promise tracker
   - Promised date + amount; auto-flag broken promise; next chase auto-scheduled
6. Interest calculator (free public tool)
   - Principal, due date, rate default 18.75%/yr (3x Bank Rate 6.25%, Dec 2026), compound monthly, editable
   - Output: interest owed today, total claim, day-46 date
7. Evidence pack
   - Export PDF/CSV: invoices, acceptance proof list, reminder log, promises, interest sheet
   - Checklist for MSME ODR filing (odr.msme.gov.in); user files themselves; not legal advice
8. Settings / data
   - Business profile, Udyam number (optional), reminder tone, export all, delete all

## Rules built in
- Start empty. No demo data, no fake numbers.
- No bank login, no payment collection in v1, no auto-send without approval.
- Private data: local-first v1 / encrypted account later; export + delete always.
- Legal info shows source + date + disclaimer; rate editable because RBI Bank Rate changes.

## Money — FREE product (Devansh decision 2026-12-16)
All core features free forever: unlimited invoices, chase ladder, promise tracker,
interest calculator, evidence pack. No paywall, no payment collection.
Revenue later only if users come: optional donations, CA/legal referral partnerships,
sponsored listings clearly labelled, ads only if they don't hurt trust. Never sell user data.

## Build order
Phase 0 validation: 15 interviews (5 freelancer/agency, 5 contractor/supplier, 5 MSME seller).
Pass: 8+ have Rs 50k+ stuck or 30+ days late; 5+ would use it weekly; 3 pilots with real invoices.
Phase 1: free calculator + landing + waitlist (SEO lead magnet).
Phase 2: MVP web app (screens above, local-first).
Phase 3: accounts, WhatsApp Business API auto-reminders, Tally/Zoho CSV sync, CA referrals.

## Go-to-market
Free tools SEO: "MSME interest calculator", "45 day payment rule", "payment reminder templates".
Content: Samadhaan vs ODR guide, late-payment scripts. Communities: freelancer/agency/MSME groups.

## Risks
Zoho free reminders; BucksBuddy direct rival from Rs 999/mo.
Win on: no accounting migration, micro price, ODR evidence pack, promise tracker.
WhatsApp auto-send = API cost/compliance, later phase only.

## Success metric
Pilot users recover money faster: days-to-pay drops, broken promises visible, 3+ paying users before scaling.

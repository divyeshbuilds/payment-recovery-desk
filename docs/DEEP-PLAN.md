# Payment Recovery Desk — Deep Research Plan
Date: 2026-12-16

## Problem
Late payments / cash stuck after delivery.
- India MSME delayed payments estimated Rs 8.1 lakh crore locked (Economic Survey 2025-26 via Parliament reply).
- Samadhaan: 2,56,892 applications, Rs 55,244.26 crore claimed, ~Rs 20,459 crore pending (Oct 2026 reports).
- Global SMB: 59% invoices 30+ days overdue, $17.7K average owed (QuickBooks 2026).
- India freelancers: ~49 days average wait reported; 85% face late payments in cited surveys (secondary sources, treat carefully).

## Law wedge (India)
- Micro/small supplier: pay by agreed date, max 45 days from acceptance; 15 days if no written agreement.
- Late: compound interest monthly rests at 3x RBI Bank Rate. Bank Rate 6.25% from 4 Dec 2026 => 18.75%/year.
- New complaints: MSME ODR portal odr.msme.gov.in since 15 Oct 2025; MSEFC conciliation/arbitration, 90-day statutory timeline.
- Udyam registration must predate supply for strongest claim.
- Not legal advice; product prepares evidence, user files.

## Competitors
- Zoho Books: free micro plan, reminders included, paid Rs 749/mo annual. Full accounting migration required.
- TallyPrime: Rs 750/mo rental, outstanding reports, reminders manual.
- Refrens / Hisabkitab (Rs 2,999-6,999/yr): invoicing + reminders, accounting replacement.
- BucksBuddy: from Rs 999/mo, WhatsApp reminders, GST, MSME Act positioning, AI follow-up. Direct competitor — verify live before claims.
- FinFloh / enterprise AR: quote-only, finance-team focus.
- Global: Chaser $259/mo, Invoice Sherpa $49/mo, Upflow quote/free discover.
- India receivables software spend ~Rs 530 crore FY26 (DMRK estimate), concentrated in large firms.

## Gap / wedge
Micro businesses, freelancers, agencies, contractors who will NOT migrate accounting.
They need: import invoice (CSV/photo/manual), reminder ladder on WhatsApp+email, promise tracker,
45-day clock + interest calculator, evidence pack for ODR, client risk score from own history.
No bank login. No accounting replacement. Start empty. Private data, export/delete.

## MVP (web only)
1. Dashboard: total stuck, overdue buckets 0-15/16-45/46-90/90+, cash expected this week.
2. Clients + invoices: manual/CSV import, acceptance date, agreed days, Udyam flag.
3. Reminder ladder: Day -3, due, +3, +7, +15, +30, +45 legal-ready. Templates polite->firm, WhatsApp deep-link + email draft. No auto-send in v1 without approval.
4. Promise tracker: promised date/amount, broken-promise flag.
5. Interest calculator: principal, due date, 3x Bank Rate compound monthly, editable rate.
6. Evidence pack export: invoice list, reminders log, promises, interest sheet (PDF/CSV) for ODR filing.
7. Client score: avg days late, broken promises, % paid on time (own data only).

## Pricing hypothesis
Free: 5 invoices, calculator, templates.
Pro Rs 299/mo or Rs 2,999/yr: unlimited invoices, ladder, evidence pack.
Agency Rs 999/mo: multi-business, team.
Global later: $9-19/mo micro tier under Chaser/Sherpa.

## Validation gate (before build)
15 interviews: 5 freelancers/agencies, 5 contractors/suppliers, 5 MSME sellers.
Questions: amount stuck now, days late, current chasing method, hours/month, paid tool?, would pay Rs 299?
Pass: 8+ have >Rs 50k stuck or >30 days late; 5+ say pay; 3 pilot with real invoices.
Fail: kill or pivot to free calculator lead magnet only.

## Risks
- Zoho free reminders; BucksBuddy direct. Differentiate on ODR evidence + no-migration + micro price.
- WhatsApp auto-send needs Business API cost/compliance; v1 deep-links only.
- Legal accuracy: rate changes, eligibility. Show source/date, disclaimer.
- Trust: financial data. Local-first/export/delete, no bank linking.

## Go-to-market
Free tools SEO: MSME interest calculator, 45-day due date calculator, reminder templates.
Content: Samadhaan vs ODR guide. Communities: freelancer/agency/MSME groups. CA/accountant referrals later.

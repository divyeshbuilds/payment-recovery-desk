// Payment Recovery Desk — core domain logic.
// Pure TypeScript, no framework or server dependency: this file (and the whole
// client) is portable to any static host (GitHub Pages, Cloudflare Pages).
// All data lives in the visitor's own browser via localStorage.

export type InvoiceStatus = "sent" | "viewed" | "promised" | "part-paid" | "paid" | "disputed";

export interface Invoice {
  id: string;
  client: string;
  phone: string;
  email: string;
  amount: number;
  invoiceNo: string;
  invoiceDate: string; // yyyy-mm-dd
  acceptanceDate: string; // delivery / acceptance date, yyyy-mm-dd
  agreedDays: number; // agreed payment days, capped at 45 (MSMED Act maximum)
  udyam: boolean; // covered by Udyam (MSME) registration
  status: InvoiceStatus;
  notes: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  date: string;
  note: string;
}

export interface PromiseToPay {
  id: string;
  invoiceId: string;
  promisedDate: string;
  amount: number;
  note: string;
  createdAt: string;
}

export interface ReminderLog {
  id: string;
  invoiceId: string;
  stage: string;
  channel: "whatsapp" | "email" | "copy";
  date: string;
  text: string;
}

export interface Settings {
  businessName: string;
  udyamNumber: string;
  tone: "polite" | "balanced" | "firm";
  rate: number; // annual % for MSME interest calculator
}

export interface DeskData {
  invoices: Invoice[];
  payments: Payment[];
  promises: PromiseToPay[];
  reminders: ReminderLog[];
  settings: Settings;
}

export const DEFAULT_RATE = 18.75; // 3x RBI Bank Rate 6.25% (Dec 2026)
export const RATE_SOURCE =
  "Default 18.75%/year = 3× RBI Bank Rate of 6.25% (Dec 2026), per MSMED Act delayed-payment interest. The Bank Rate changes — edit the rate if needed. This is general information, not legal advice.";

export const emptyData = (): DeskData => ({
  invoices: [],
  payments: [],
  promises: [],
  reminders: [],
  settings: { businessName: "", udyamNumber: "", tone: "balanced", rate: DEFAULT_RATE },
});

export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

export const todayISO = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const parseDate = (iso: string) => new Date(`${iso}T00:00:00`);

export const addDays = (iso: string, days: number) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const diffDays = (fromISO: string, toISO: string) =>
  Math.round((parseDate(toISO).getTime() - parseDate(fromISO).getTime()) / 86400000);

export const fmtDate = (iso: string) => {
  if (!iso) return "—";
  return parseDate(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const inr = (n: number) =>
  "₹" +
  Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export const inrExact = (n: number) =>
  "₹" +
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Due date = acceptance/delivery date + agreed days (max 45). */
export const dueDate = (inv: Invoice) =>
  addDays(inv.acceptanceDate, Math.min(45, Math.max(0, inv.agreedDays)));

/** Day 46 from acceptance: the MSME legal-ready date. */
export const legalDate = (inv: Invoice) => addDays(inv.acceptanceDate, 46);

export const paidFor = (data: DeskData, invoiceId: string) =>
  data.payments.filter((p) => p.invoiceId === invoiceId).reduce((s, p) => s + p.amount, 0);

export const balanceFor = (data: DeskData, inv: Invoice) =>
  Math.max(0, inv.amount - paidFor(data, inv.id));

export const isOpen = (data: DeskData, inv: Invoice) =>
  inv.status !== "paid" && balanceFor(data, inv) > 0;

export const overdueDays = (inv: Invoice, asOf = todayISO()) =>
  diffDays(dueDate(inv), asOf);

/**
 * MSME delayed-payment interest, compound monthly.
 * interest = P × ((1 + r/12)^(months) − 1), months = overdueDays × 12 / 365.
 */
export function interestOwed(principal: number, dueISO: string, annualRatePct: number, asOf = todayISO()) {
  const days = Math.max(0, diffDays(dueISO, asOf));
  const months = (days * 12) / 365;
  const interest = principal * (Math.pow(1 + annualRatePct / 100 / 12, months) - 1);
  return { days, interest, total: principal + interest };
}

export interface ChaseStage {
  key: string;
  label: string;
  offset: number; // days relative to due date; legal stage handled separately
  legal?: boolean;
  toneLabel: string;
}

export const CHASE_STAGES: ChaseStage[] = [
  { key: "d-3", label: "Day −3 · Gentle heads-up", offset: -3, toneLabel: "Gentle" },
  { key: "d0", label: "Due date · Polite reminder", offset: 0, toneLabel: "Polite" },
  { key: "d3", label: "Day +3 · Reminder", offset: 3, toneLabel: "Polite" },
  { key: "d7", label: "Day +7 · Firm follow-up", offset: 7, toneLabel: "Firm" },
  { key: "d15", label: "Day +15 · Serious + interest note", offset: 15, toneLabel: "Serious" },
  { key: "d30", label: "Day +30 · Final notice", offset: 30, toneLabel: "Final" },
  { key: "d46", label: "Day 46 · Legal-ready (ODR)", offset: 46, legal: true, toneLabel: "Legal-ready" },
];

export const stageDate = (inv: Invoice, stage: ChaseStage) =>
  stage.legal ? legalDate(inv) : addDays(dueDate(inv), stage.offset);

/** The latest chase stage whose date has arrived (or the first upcoming one). */
export function currentStage(inv: Invoice, asOf = todayISO()): ChaseStage {
  let current: ChaseStage = CHASE_STAGES[0] ?? { key: "d-3", label: "", offset: -3, toneLabel: "" };
  for (const s of CHASE_STAGES) {
    if (diffDays(stageDate(inv, s), asOf) >= 0) current = s;
  }
  return current;
}

export function chaseMessage(
  data: DeskData,
  inv: Invoice,
  stage: ChaseStage,
  asOf = todayISO(),
): string {
  const balance = balanceFor(data, inv);
  const due = dueDate(inv);
  const od = overdueDays(inv, asOf);
  const { interest, total } = interestOwed(balance, due, data.settings.rate, asOf);
  const from = data.settings.businessName.trim();
  const tone = data.settings.tone;
  const toneLine =
    tone === "polite" && stage.key !== "d30" && stage.key !== "d46"
      ? "\n\nWe value our working relationship and hope this can be settled smoothly."
      : tone === "firm" && stage.key !== "d-3"
        ? "\n\nPlease treat this as urgent and respond today with the payment date."
        : "";
  const sign = `${toneLine}${from ? `\n\n— ${from}` : ""}`;
  const ref = `invoice ${inv.invoiceNo || "(no number)"} for ${inr(balance)}`;
  const dueStr = fmtDate(due);

  switch (stage.key) {
    case "d-3":
      return `Hello ${inv.client}, a gentle heads-up that ${ref} is due on ${dueStr}. Please let me know if you need anything from my side to process it on time. Thank you!${sign}`;
    case "d0":
      return `Hello ${inv.client}, this is a polite reminder that ${ref} is due today (${dueStr}). Kindly process the payment and share the reference once done. Thank you!${sign}`;
    case "d3":
      return `Hello ${inv.client}, following up on ${ref}, which was due on ${dueStr} and is now ${od} day${od === 1 ? "" : "s"} overdue. Please confirm the payment date today. Thank you.${sign}`;
    case "d7":
      return `Hello ${inv.client}, ${ref} is now ${od} days overdue (due ${dueStr}). This is affecting our cash flow. Please release the payment this week, or confirm a firm date in writing.${sign}`;
    case "d15":
      return `Hello ${inv.client}, this is a serious follow-up. ${ref} is ${od} days overdue (due ${dueStr}). Under the MSMED Act, delayed payments to micro/small suppliers attract compound interest at 3× the RBI Bank Rate — at ${data.settings.rate}%/year, interest so far is about ${inrExact(interest)}, making the total claim ${inrExact(total)}. Please pay ${inr(balance)} immediately to stop further interest.${sign}`;
    case "d30":
      return `Final notice — ${inv.client}, ${ref} remains unpaid ${od} days after the due date (${dueStr}). Total claim including MSME interest at ${data.settings.rate}%/year is now about ${inrExact(total)}. If payment is not received within 7 days, we will proceed with formal recovery, including filing on the MSME ODR portal, without further notice.${sign}`;
    case "d46":
      return `${inv.client}, ${ref} is now past the 45-day maximum payment period under the MSMED Act (due ${dueStr}, ${od} days overdue). Total claim with interest at ${data.settings.rate}%/year is about ${inrExact(total)}. We have prepared our evidence pack and will file on the MSME ODR portal (odr.msme.gov.in) unless full payment is received immediately.${sign}`;
    default:
      return `Hello ${inv.client}, reminder for ${ref}, due ${dueStr}.${sign}`;
  }
}

export type PromiseState = "upcoming" | "due-today" | "broken" | "kept";

export function promiseState(data: DeskData, p: PromiseToPay, asOf = todayISO()): PromiseState {
  const inv = data.invoices.find((i) => i.id === p.invoiceId);
  if (inv && !isOpen(data, inv)) return "kept";
  // A payment on/after the promise date covering the promised amount keeps it.
  const paidAfter = data.payments
    .filter((pay) => pay.invoiceId === p.invoiceId && diffDays(p.promisedDate, pay.date) >= 0)
    .reduce((s, pay) => s + pay.amount, 0);
  if (paidAfter >= p.amount && p.amount > 0) return "kept";
  const d = diffDays(p.promisedDate, asOf);
  if (d > 0) return "broken";
  if (d === 0) return "due-today";
  return "upcoming";
}

// ---------- CSV ----------

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? "";
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); cell = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

export const csvEscape = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCSV = (rows: (string | number)[][]) =>
  rows.map((r) => r.map(csvEscape).join(",")).join("\n");

export function download(filename: string, content: string | Blob, type = "text/plain") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const CSV_TEMPLATE =
  "client,amount,invoice_no,invoice_date,acceptance_date,agreed_days,phone,email,udyam,status\n";

/** Normalise an Indian phone number for a wa.me deep link. */
export function waLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(text)}`;
}

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
AlarmClock, ArrowRight, BadgeIndianRupee, Building2, Calculator, CalendarClock,
Check, CheckCircle2, ChevronRight, ClipboardCopy, Download, FileSpreadsheet, FileText,
HandCoins, Landmark, Lock, Mail, MessageCircle, Pencil, Phone, Plus, ReceiptText,
Scale, Search, Settings as SettingsIcon, ShieldCheck, Sparkles, Trash2, TrendingDown,
Upload, Users, Wallet, X,
} from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
CHASE_STAGES, CSV_TEMPLATE, RATE_SOURCE, addDays, balanceFor, chaseMessage,
currentStage, diffDays, download, dueDate, emptyData, fmtDate, inr, inrExact,
interestOwed, isOpen, legalDate, overdueDays, paidFor, parseCSV, promiseState,
stageDate, todayISO, toCSV, uid, waLink,
type DeskData, type Invoice, type InvoiceStatus,
} from "./lib/core";

const STORAGE_KEY = "payment-recovery-desk-v1";

function loadData(): DeskData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as DeskData;
    return { ...emptyData(), ...parsed, settings: { ...emptyData().settings, ...parsed.settings } };
  } catch {
    return emptyData();
  }
}

type Tab = "desk" | "invoices" | "chase" | "calc" | "more";

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  sent: "Sent", viewed: "Viewed", promised: "Promised",
  "part-paid": "Part-paid", paid: "Paid", disputed: "Disputed",
};
const STATUS_STYLE: Record<InvoiceStatus, { bg: string; fg: string }> = {
  sent: { bg: "rgba(91,141,239,.14)", fg: "#3b6fd4" },
  viewed: { bg: "rgba(139,92,246,.14)", fg: "#7c4dff" },
  promised: { bg: "rgba(245,166,35,.16)", fg: "var(--amber)" },
  "part-paid": { bg: "rgba(20,184,166,.15)", fg: "#0d9488" },
  paid: { bg: "rgba(16,185,129,.15)", fg: "var(--emerald)" },
  disputed: { bg: "rgba(220,38,38,.12)", fg: "var(--red)" },
};

function severity(od: number, legalReady = false): { label: string; color: string; bg: string } {
  if (legalReady && od > 0) return { label: `${od}d · legal-ready`, color: "#fff", bg: "var(--red)" };
  if (od < 0) return { label: `Due in ${-od}d`, color: "var(--dim)", bg: "var(--surface2)" };
  if (od === 0) return { label: "Due today", color: "var(--amber)", bg: "rgba(245,166,35,.16)" };
  if (od <= 15) return { label: `${od}d overdue`, color: "var(--amber)", bg: "rgba(245,166,35,.16)" };
  return { label: `${od}d overdue`, color: "var(--red)", bg: "rgba(220,38,38,.11)" };
}
const isLegalReady = (inv: Invoice) => diffDays(legalDate(inv), todayISO()) >= 0;

function useCountUp(value: number): number {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    let start: number | null = null;
    let raf = 0;
    const tick = (t: number) => {
      if (start === null) start = t;
      const k = Math.min(1, Math.max(0, (t - start) / 650));
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

const AVATAR_HUES = [152, 210, 262, 24, 336, 186, 96, 44];
function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = AVATAR_HUES[hash % AVATAR_HUES.length] ?? 152;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w.slice(0, 1)).join("").toUpperCase() || "?";
  return (
    <span aria-hidden="true" className="font-display flex shrink-0 items-center justify-center rounded-2xl font-extrabold text-white"
      style={{
        width: size, height: size, fontSize: size * 0.34,
        background: `linear-gradient(135deg, hsl(${hue} 72% 46%), hsl(${(hue + 36) % 360} 78% 34%))`,
        boxShadow: `0 10px 20px -10px hsl(${hue} 72% 40% / .8)`,
      }}>
      {initials}
    </span>
  );
}

function Pill({ children, bg, fg }: { children: ReactNode; bg: string; fg: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wide whitespace-nowrap uppercase"
      style={{ background: bg, color: fg }}>
      {children}
    </span>
  );
}

function SectionTitle({ icon: Icon, children, right, tone = "var(--emerald)" }: {
  icon: typeof Wallet; children: ReactNode; right?: ReactNode; tone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display flex items-center gap-2.5 text-lg font-bold tracking-tight">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ background: "color-mix(in srgb, " + tone + " 14%, transparent)", color: tone }}>
          <Icon size={18} />
        </span>
        {children}
      </h2>
      {right}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-extrabold tracking-widest text-[var(--dim)] uppercase">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-[var(--dim)]">{hint}</span>}
    </label>
  );
}

const inputCls = "input";

function Sheet({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-[#04101f]/60 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="sheet-in max-h-[93dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[var(--bg)] px-5 pt-3 pb-12 shadow-2xl sm:rounded-[28px] sm:pb-6"
        onClick={(e) => e.stopPropagation()}>
        <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-[var(--border)] sm:hidden" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-[var(--dim)]">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose}
            className="press shrink-0 rounded-full bg-[var(--surface)] p-2.5 shadow-sm">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function App() {
  const [data, setData] = useState<DeskData>(loadData);
  const [tab, setTab] = useState<Tab>("desk");
  const [toast, setToast] = useState("");
  const [invoiceForm, setInvoiceForm] = useState<{ inv?: Invoice } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  const [chaseFor, setChaseFor] = useState<{ invoiceId: string; stageKey?: string } | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [invoiceView, setInvoiceView] = useState<"invoices" | "clients">("invoices");

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* storage full/blocked */ }
  }, [data]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  const today = todayISO();
  const open = useMemo(() => data.invoices.filter((i) => isOpen(data, i)), [data]);
  const totalStuck = open.reduce((s, i) => s + balanceFor(data, i), 0);
  const overdueNow = open.filter((i) => overdueDays(i, today) > 0);
  const overdueAmt = overdueNow.reduce((s, i) => s + balanceFor(data, i), 0);
  const dueThisWeek = open.filter((i) => {
    const d = diffDays(today, dueDate(i));
    return d >= 0 && d <= 7;
  });
  const monthPrefix = today.slice(0, 7);
  const recoveredMonth = data.payments
    .filter((p) => p.date.startsWith(monthPrefix))
    .reduce((s, p) => s + p.amount, 0);

  const buckets = useMemo(() => {
    const defs = [
      { name: "Not due", test: (od: number) => od <= 0, color: "#5b8def" },
      { name: "1–15d", test: (od: number) => od >= 1 && od <= 15, color: "#f5b942" },
      { name: "16–45d", test: (od: number) => od >= 16 && od <= 45, color: "#f97316" },
      { name: "46–90d", test: (od: number) => od >= 46 && od <= 90, color: "#dc2626" },
      { name: "90d+", test: (od: number) => od > 90, color: "#7f1d1d" },
    ];
    return defs.map((d) => ({
      name: d.name,
      color: d.color,
      amount: open.filter((i) => d.test(overdueDays(i, today))).reduce((s, i) => s + balanceFor(data, i), 0),
      count: open.filter((i) => d.test(overdueDays(i, today))).length,
    }));
  }, [data, open, today]);

  const chaseList = useMemo(() => {
    return open
      .map((inv) => {
        const stage = currentStage(inv, today);
        const stageArrived = diffDays(stageDate(inv, stage), today) >= 0;
        const logged = data.reminders.some((r) => r.invoiceId === inv.id && r.stage === stage.key);
        const broken = data.promises.some(
          (p) => p.invoiceId === inv.id && promiseState(data, p, today) === "broken",
        );
        return { inv, stage, due: (stageArrived && !logged) || broken, broken };
      })
      .filter((x) => x.due)
      .sort((a, b) => overdueDays(b.inv, today) - overdueDays(a.inv, today));
  }, [data, open, today]);

  const brokenPromises = data.promises.filter((p) => promiseState(data, p, today) === "broken");

  const saveInvoice = (inv: Invoice) => {
    setData((d) => {
      const exists = d.invoices.some((i) => i.id === inv.id);
      return {
        ...d,
        invoices: exists ? d.invoices.map((i) => (i.id === inv.id ? inv : i)) : [inv, ...d.invoices],
      };
    });
    setInvoiceForm(null);
    setToast(`Invoice ${inv.invoiceNo || ""} saved for ${inv.client}.`);
  };

  const deleteInvoice = (id: string) => {
    setData((d) => ({
      ...d,
      invoices: d.invoices.filter((i) => i.id !== id),
      payments: d.payments.filter((p) => p.invoiceId !== id),
      promises: d.promises.filter((p) => p.invoiceId !== id),
      reminders: d.reminders.filter((r) => r.invoiceId !== id),
    }));
    setDetailId(null);
    setToast("Invoice deleted.");
  };

  const logReminder = (invoiceId: string, stageKey: string, channel: "whatsapp" | "email" | "copy", text: string) => {
    setData((d) => ({
      ...d,
      reminders: [{ id: uid(), invoiceId, stage: stageKey, channel, date: today, text }, ...d.reminders],
    }));
  };

  const detail = detailId ? data.invoices.find((i) => i.id === detailId) : undefined;
  const chaseInv = chaseFor ? data.invoices.find((i) => i.id === chaseFor.invoiceId) : undefined;
  const dateLabel = new Date(`${today}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long",
  });

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-6xl px-4 pt-safe pb-36 sm:px-6">
        <div className="flex items-center justify-between gap-3 pt-5 pb-4">
          <div>
            <p className="text-[11px] font-extrabold tracking-widest text-[var(--dim)] uppercase">{dateLabel}</p>
            <p className="font-display mt-0.5 text-lg leading-tight font-extrabold tracking-tight">
              {chaseList.length > 0
                ? `${chaseList.length} chase${chaseList.length > 1 ? "s" : ""} due today`
                : data.invoices.length === 0 ? "Recover your stuck money" : "All caught up today"}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[11px] font-extrabold shadow-sm">
            <Lock size={12} className="text-[var(--emerald)]" /> Private<span className="hidden min-[430px]:inline">&nbsp;· in your browser</span>
          </span>
        </div>

        {tab === "desk" && (
          <Desk
            data={data} totalStuck={totalStuck} overdueAmt={overdueAmt}
            overdueCount={overdueNow.length} dueWeekAmt={dueThisWeek.reduce((s, i) => s + balanceFor(data, i), 0)}
            dueWeekCount={dueThisWeek.length} recoveredMonth={recoveredMonth}
            buckets={buckets} chaseList={chaseList} brokenCount={brokenPromises.length}
            onAdd={() => setInvoiceForm({})}
            onChase={(id) => setChaseFor({ invoiceId: id })}
            onOpen={(id) => setDetailId(id)}
            goCalc={() => setTab("calc")} goInvoices={() => setTab("invoices")} goChase={() => setTab("chase")}
          />
        )}
        {tab === "invoices" && (
          <Invoices
            data={data} search={search} setSearch={setSearch}
            statusFilter={statusFilter} setStatusFilter={setStatusFilter}
            view={invoiceView} setView={setInvoiceView}
            onAdd={() => setInvoiceForm({})}
            onOpen={(id) => setDetailId(id)}
            onClient={(name) => setClientName(name)}
            onImport={(invs, msg) => {
              setData((d) => ({ ...d, invoices: [...invs, ...d.invoices] }));
              setToast(msg);
            }}
            setToast={setToast}
          />
        )}
        {tab === "chase" && (
          <Chase data={data} chaseList={chaseList} setData={setData} setToast={setToast}
            onChase={(id) => setChaseFor({ invoiceId: id })} onOpen={(id) => setDetailId(id)} />
        )}
        {tab === "calc" && <CalculatorView data={data} setData={setData} setToast={setToast} />}
        {tab === "more" && (
          <More data={data} setData={setData} setToast={setToast}
            onClient={(name) => setClientName(name)} />
        )}
      </main>

      <nav aria-label="Main"
        className="fixed inset-x-3 bottom-safe-offset-3 z-40 mx-auto max-w-xl rounded-[26px] border border-[var(--border)]/70 bg-[var(--surface)]/92 shadow-[0_24px_50px_-18px_rgba(7,26,51,.45)] backdrop-blur-xl">
        <div className="grid grid-cols-5 p-1.5">
          {([
            ["desk", "Desk", Wallet],
            ["invoices", "Invoices", ReceiptText],
            ["chase", "Chase", MessageCircle],
            ["calc", "Calculator", Calculator],
            ["more", "More", SettingsIcon],
          ] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}
              className={`press relative flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[10.5px] font-extrabold transition-colors ${
                tab === key ? "bg-[#0b1f3a] text-white shadow-md dark:bg-emerald-500" : "text-[var(--dim)]"}`}>
              <Icon size={20} strokeWidth={tab === key ? 2.4 : 2} />
              {label}
              {key === "chase" && chaseList.length > 0 && (
                <span className="absolute top-1 right-[calc(50%-19px)] flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--red)] px-1 text-[10px] font-extrabold text-white ring-2 ring-[var(--surface)]">
                  {chaseList.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {detail && (
        <InvoiceDetail
          data={data} inv={detail} setData={setData} setToast={setToast}
          onClose={() => setDetailId(null)}
          onEdit={() => { setInvoiceForm({ inv: detail }); }}
          onDelete={() => deleteInvoice(detail.id)}
          onChase={() => setChaseFor({ invoiceId: detail.id })}
        />
      )}
      {invoiceForm && (
        <InvoiceForm initial={invoiceForm.inv} onClose={() => setInvoiceForm(null)} onSave={saveInvoice} />
      )}
      {clientName && (
        <ClientPage data={data} name={clientName} onClose={() => setClientName(null)}
          onOpen={(id) => { setClientName(null); setDetailId(id); }} />
      )}
      {chaseInv && chaseFor && (
        <ChaseSheet data={data} inv={chaseInv} initialStage={chaseFor.stageKey}
          onClose={() => setChaseFor(null)} logReminder={logReminder} setToast={setToast} />
      )}
      {toast && (
        <div role="status"
          className="toast-in fixed inset-x-4 bottom-28 z-[60] mx-auto flex max-w-md items-center justify-center gap-2 rounded-2xl bg-[#0b1f3a] px-4 py-3.5 text-center text-sm font-bold text-white shadow-2xl dark:bg-emerald-500 dark:text-[#06251a]">
          <CheckCircle2 size={17} className="shrink-0" /> {toast}
        </div>
      )}
    </div>
  );
}

// ---------------- Desk (dashboard) ----------------

function InvoiceRow({ data, inv, onOpen, right }: {
  data: DeskData; inv: Invoice; onOpen: (id: string) => void; right?: ReactNode;
}) {
  const od = overdueDays(inv);
  const sev = severity(od, isLegalReady(inv));
  const bal = balanceFor(data, inv);
  const paid = paidFor(data, inv.id);
  const pct = inv.amount > 0 ? Math.min(100, Math.round((paid / inv.amount) * 100)) : 0;
  const st = STATUS_STYLE[inv.status];
  return (
    <div className="card lift flex min-w-0 items-center gap-3 p-3.5">
      <button type="button" onClick={() => onOpen(inv.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-label={`Open invoice ${inv.invoiceNo || ""} for ${inv.client}`}>
        <Avatar name={inv.client} size={42} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-display max-w-full truncate font-bold tracking-tight">{inv.client}</span>
            <Pill bg={st.bg} fg={st.fg}>{STATUS_LABEL[inv.status]}</Pill>
            {inv.udyam && <Pill bg="var(--surface2)" fg="var(--dim)">Udyam</Pill>}
          </span>
          <span className="mt-1 block truncate text-[11px] text-[var(--dim)] sm:text-xs">
            {inv.invoiceNo || "No invoice no."} · Due {fmtDate(dueDate(inv))}
          </span>
          <span className="mt-1.5 flex items-center gap-2">
            <Pill bg={sev.bg} fg={sev.color}>{sev.label}</Pill>
            {paid > 0 && bal > 0 && (
              <span className="flex min-w-16 flex-1 items-center gap-1.5" aria-label={`${pct}% paid`}>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <span className="bar-grow block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </span>
                <span className="tnum text-[10px] font-extrabold text-[var(--emerald)]">{pct}% paid</span>
              </span>
            )}
          </span>
        </span>
      </button>
      <div className="shrink-0 text-right">
        <div className="tnum font-display text-[15px] font-extrabold tracking-tight whitespace-nowrap sm:text-[17px]">{inr(bal)}</div>
        {paid > 0 && bal > 0 && <div className="tnum text-[11px] text-[var(--dim)]">of {inr(inv.amount)}</div>}
      </div>
      {right}
    </div>
  );
}

function Desk(props: {
  data: DeskData; totalStuck: number; overdueAmt: number; overdueCount: number;
  dueWeekAmt: number; dueWeekCount: number; recoveredMonth: number;
  buckets: { name: string; amount: number; count: number; color: string }[];
  chaseList: { inv: Invoice; broken: boolean }[]; brokenCount: number;
  onAdd: () => void; onChase: (id: string) => void; onOpen: (id: string) => void;
  goCalc: () => void; goInvoices: () => void; goChase: () => void;
}) {
  const { data } = props;
  const empty = data.invoices.length === 0;
  const animatedTotal = useCountUp(props.totalStuck);
  const openInvs = data.invoices.filter((i) => isOpen(data, i));
  const interestTotal = openInvs.reduce(
    (s, i) => s + interestOwed(balanceFor(data, i), dueDate(i), data.settings.rate).interest, 0);
  const legalReady = openInvs.filter((i) => diffDays(legalDate(i), todayISO()) >= 0);
  const stats = [
    { label: "Overdue", sub: `${props.overdueCount} invoice${props.overdueCount === 1 ? "" : "s"}`,
      value: props.overdueAmt, color: "text-red-300", dot: "bg-red-400" },
    { label: "Due soon", sub: `this week · ${props.dueWeekCount}`,
      value: props.dueWeekAmt, color: "text-amber-300", dot: "bg-amber-400" },
    { label: "Recovered", sub: "this month",
      value: props.recoveredMonth, color: "text-emerald-300", dot: "bg-emerald-400" },
  ];
  return (
    <div className="stagger">
      <section aria-label="Money summary" className="hero relative overflow-hidden rounded-[28px] p-5 text-white sm:p-7">
        <div aria-hidden="true" className="font-display pointer-events-none absolute -top-10 -right-3 text-[190px] leading-none font-extrabold text-white/[.045] select-none">₹</div>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-24 h-64 w-64 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-6 -bottom-14 h-40 w-40 rounded-full border border-white/10" />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[.18em] text-white/55 uppercase">
                <Wallet size={13} /> Total stuck<span className="hidden sm:inline">&nbsp;with clients</span>
              </p>
              <p className="tnum font-display mt-1.5 text-[44px] leading-none font-extrabold tracking-tight sm:text-6xl">
                {inr(animatedTotal)}
              </p>
              <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-white/70">
                See every rupee stuck, chase it professionally, and be legally ready on day 46.
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1.5 text-[11px] font-extrabold tracking-wide text-emerald-300 ring-1 ring-emerald-300/30">
              <Sparkles size={13} /> 100% FREE
            </span>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl bg-white/[.08] p-3 ring-1 ring-white/10 backdrop-blur-sm sm:p-4">
                <p className="flex items-center gap-1.5 text-[9.5px] font-extrabold tracking-[.07em] text-white/55 uppercase">
                  <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} /> <span className="truncate">{s.label}</span>
                </p>
                <p className={`tnum font-display mt-1.5 truncate text-base font-extrabold tracking-tight sm:text-[22px] ${s.color}`}>
                  {inr(s.value)}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-white/50">{s.sub}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={props.onAdd}
              className="btn-primary font-display flex flex-1 items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold">
              <Plus size={19} strokeWidth={2.6} /> Add stuck invoice
            </button>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button type="button" onClick={props.goInvoices}
                className="press flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm">
                <Upload size={15} /> Import CSV
              </button>
              <button type="button" onClick={props.goCalc}
                className="press flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm">
                <Calculator size={15} /> Calculator
              </button>
            </div>
          </div>
        </div>
      </section>

      {empty ? (
        <section aria-label="Get started" className="card mt-5 overflow-hidden">
          <div className="grid sm:grid-cols-2">
            <div className="relative flex min-h-52 items-center justify-center overflow-hidden bg-[var(--surface2)]/60 p-6" aria-hidden="true">
              <div className="floaty relative" style={{ "--rot": "-5deg" } as CSSProperties}>
                <div className="absolute inset-0 translate-x-4 translate-y-3 rotate-6 rounded-3xl bg-[var(--surface)] opacity-60 shadow-lg" />
                <div className="relative w-52 -rotate-3 rounded-3xl bg-[var(--surface)] p-5 shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="font-display flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500 text-lg font-extrabold text-white">₹</span>
                    <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-[var(--amber)] uppercase">45-day clock</span>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-2.5 w-4/5 rounded-full bg-[var(--surface2)]" />
                    <div className="h-2.5 w-3/5 rounded-full bg-[var(--surface2)]" />
                    <div className="h-2.5 w-2/3 rounded-full bg-[var(--surface2)]" />
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-dashed border-[var(--border)] pt-3">
                    <span className="text-[10px] font-extrabold tracking-widest text-[var(--dim)] uppercase">Chase ladder</span>
                    <span className="flex gap-1">
                      {["#5b8def", "#f5b942", "#f97316", "#dc2626"].map((c) => (
                        <span key={c} className="h-2 w-2 rounded-full" style={{ background: c }} />
                      ))}
                    </span>
                  </div>
                </div>
                <span className="absolute -right-4 -bottom-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#0b1f3a] text-emerald-300 shadow-lg ring-4 ring-[var(--bg)]">
                  <Check size={20} strokeWidth={3} />
                </span>
              </div>
            </div>
            <div className="p-6 sm:p-7">
              <h2 className="font-display text-xl font-extrabold tracking-tight">Your desk is empty — add your first stuck invoice</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                No demo data, no bank login, no account. Add an invoice and the desk tracks its
                45-day deadline, chase ladder and interest for you.
              </p>
              <ol className="mt-5 space-y-3">
                {[
                  ["Add the invoice", "Client, amount, acceptance date — 30 seconds."],
                  ["Chase on schedule", "Polite → firm templates. You approve every message."],
                  ["Be legal-ready on day 46", "Interest sheet + ODR evidence pack, one tap."],
                ].map(([t, s], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-extrabold text-[var(--emerald)]">
                      {i + 1}
                    </span>
                    <span className="text-sm">
                      <b className="font-display">{t}</b>
                      <span className="block text-[var(--dim)]">{s}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={props.onAdd}
                className="btn-primary font-display mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-bold sm:w-auto sm:px-6">
                Add my first invoice <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="card p-4">
              <p className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-[var(--dim)] uppercase">
                <Scale size={13} className="text-[var(--amber)]" /> Interest accruing
              </p>
              <p className="tnum font-display mt-1.5 text-xl font-extrabold tracking-tight text-[var(--amber)] sm:text-2xl">
                {inrExact(interestTotal)}
              </p>
              <p className="mt-0.5 text-xs text-[var(--dim)]">at {data.settings.rate}%/yr on overdue balances</p>
            </div>
            <div className="card p-4">
              <p className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-[var(--dim)] uppercase">
                <Landmark size={13} className="text-[var(--red)]" /> Legal-ready
              </p>
              <p className="tnum font-display mt-1.5 text-xl font-extrabold tracking-tight sm:text-2xl">
                {legalReady.length} <span className="text-sm font-bold text-[var(--dim)]">invoice{legalReady.length === 1 ? "" : "s"}</span>
              </p>
              <p className="mt-0.5 text-xs text-[var(--dim)]">
                {legalReady.length > 0
                  ? `${inr(legalReady.reduce((s, i) => s + balanceFor(data, i), 0))} past day 46 from acceptance — ODR pack ready`
                  : "Nothing past day 46 yet"}
              </p>
            </div>
          </div>

          <div className="mt-7 grid items-start gap-7 lg:grid-cols-5">
            <section aria-label="Aging buckets" className="card min-w-0 overflow-hidden p-5 lg:col-span-2">
              <SectionTitle icon={TrendingDown}>How old is your stuck money?</SectionTitle>
              <div className="mt-4 h-44 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={props.buckets} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--dim)", fontWeight: 700 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip formatter={(v: number) => [inr(v), "Stuck"]} cursor={{ fill: "var(--surface2)", radius: 8 }}
                      contentStyle={{ borderRadius: 14, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontWeight: 700 }} />
                    <Bar dataKey="amount" radius={[9, 9, 3, 3]} maxBarSize={52}>
                      {props.buckets.map((b) => <Cell key={b.name} fill={b.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5">
                {props.buckets.map((b) => (
                  <div key={b.name} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: b.color }} />
                    <span className="flex-1 font-semibold text-[var(--dim)]">{b.name}</span>
                    <span className="tnum text-xs text-[var(--dim)]">{b.count} inv</span>
                    <span className="tnum font-display w-24 text-right font-extrabold">{inr(b.amount)}</span>
                  </div>
                ))}
              </div>
            </section>

            <section aria-label="Today's chase list" className="min-w-0 lg:col-span-3">
              <SectionTitle icon={AlarmClock} tone="var(--amber)"
                right={props.brokenCount > 0 ? (
                  <Pill bg="var(--red)" fg="#fff">{props.brokenCount} broken promise{props.brokenCount > 1 ? "s" : ""}</Pill>
                ) : undefined}>
                Today's chase list
              </SectionTitle>
              {props.chaseList.length === 0 ? (
                <div className="card mt-3.5 flex items-center gap-3.5 p-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-[var(--emerald)]">
                    <CheckCircle2 size={22} />
                  </span>
                  <p className="text-sm">
                    <b className="font-display block">Nothing to chase today</b>
                    <span className="text-[var(--dim)]">Every due reminder has been sent. The desk will flag the next one.</span>
                  </p>
                </div>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {props.chaseList.map(({ inv, broken }) => (
                    <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={props.onOpen}
                      right={
                        <button type="button" onClick={() => props.onChase(inv.id)}
                          aria-label={`Chase ${inv.client}${broken ? " (broken promise)" : ""}`}
                          className="btn-primary flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-bold">
                          <MessageCircle size={16} /> {broken ? "Broken!" : "Chase"}
                        </button>
                      } />
                  ))}
                  <button type="button" onClick={props.goChase}
                    className="press flex w-full items-center justify-center gap-1.5 py-2 text-sm font-extrabold text-[var(--emerald)]">
                    Open full chase desk <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <p className="mt-7 flex items-start gap-2 text-xs leading-relaxed text-[var(--dim)]">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[var(--emerald)]" />
        Free forever, all features unlocked. No bank login, no payment collection, no auto-send —
        you approve every message. Data stays in your browser; export or delete it anytime in More.
      </p>
    </div>
  );
}

// ---------------- Invoices & clients ----------------

function clientStats(data: DeskData) {
  const map = new Map<string, { name: string; owed: number; invoices: Invoice[]; broken: number; lateDays: number[] }>();
  for (const inv of data.invoices) {
    const key = inv.client.trim().toLowerCase();
    const entry = map.get(key) ?? { name: inv.client, owed: 0, invoices: [], broken: 0, lateDays: [] };
    entry.invoices.push(inv);
    if (isOpen(data, inv)) entry.owed += balanceFor(data, inv);
    map.set(key, entry);
  }
  for (const p of data.promises) {
    if (promiseState(data, p) !== "broken") continue;
    const inv = data.invoices.find((i) => i.id === p.invoiceId);
    if (!inv) continue;
    const entry = map.get(inv.client.trim().toLowerCase());
    if (entry) entry.broken += 1;
  }
  for (const entry of map.values()) {
    for (const inv of entry.invoices) {
      const pays = data.payments.filter((p) => p.invoiceId === inv.id);
      if (pays.length && balanceFor(data, inv) === 0) {
        const last = pays.map((p) => p.date).sort().at(-1);
        if (last) entry.lateDays.push(Math.max(0, diffDays(dueDate(inv), last)));
      } else if (isOpen(data, inv)) {
        entry.lateDays.push(Math.max(0, overdueDays(inv)));
      }
    }
  }
  return [...map.values()].sort((a, b) => b.owed - a.owed);
}

function scoreOf(c: { lateDays: number[]; broken: number }) {
  const avgLate = c.lateDays.length ? Math.round(c.lateDays.reduce((s, n) => s + n, 0) / c.lateDays.length) : 0;
  return { avgLate, score: Math.max(0, 100 - avgLate - c.broken * 15) };
}

function Invoices(props: {
  data: DeskData; search: string; setSearch: (s: string) => void;
  statusFilter: string; setStatusFilter: (s: string) => void;
  view: "invoices" | "clients"; setView: (v: "invoices" | "clients") => void;
  onAdd: () => void; onOpen: (id: string) => void; onClient: (name: string) => void;
  onImport: (invs: Invoice[], msg: string) => void; setToast: (s: string) => void;
}) {
  const { data } = props;
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = data.invoices
    .filter((inv) => {
      if (props.statusFilter === "open" && !isOpen(data, inv)) return false;
      if (props.statusFilter === "overdue" && !(isOpen(data, inv) && overdueDays(inv) > 0)) return false;
      if (props.statusFilter !== "all" && props.statusFilter !== "open" && props.statusFilter !== "overdue"
        && inv.status !== props.statusFilter) return false;
      const q = props.search.trim().toLowerCase();
      return !q || inv.client.toLowerCase().includes(q) || inv.invoiceNo.toLowerCase().includes(q);
    })
    .sort((a, b) => overdueDays(b) - overdueDays(a));

  const handleImport = async (file: File) => {
    const text = await file.text();
    const rows = parseCSV(text);
    if (rows.length < 2) { props.setToast("CSV has no data rows. Download the template first."); return; }
    const header = (rows[0] ?? []).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
    const col = (names: string[]) => header.findIndex((h) => names.includes(h));
    const ci = {
      client: col(["client", "client_name", "customer", "name"]),
      amount: col(["amount", "total", "invoice_amount"]),
      invoiceNo: col(["invoice_no", "invoice_number", "invoice", "bill_no"]),
      invoiceDate: col(["invoice_date", "date"]),
      acceptance: col(["acceptance_date", "delivery_date", "accepted_date"]),
      agreed: col(["agreed_days", "payment_days", "credit_days", "terms_days"]),
      phone: col(["phone", "mobile", "whatsapp"]),
      email: col(["email"]),
      udyam: col(["udyam", "msme"]),
      status: col(["status"]),
    };
    if (ci.client < 0 || ci.amount < 0) {
      props.setToast("CSV needs at least 'client' and 'amount' columns. Download the template.");
      return;
    }
    const validStatus: InvoiceStatus[] = ["sent", "viewed", "promised", "part-paid", "paid", "disputed"];
    const invs: Invoice[] = [];
    let skipped = 0;
    for (const row of rows.slice(1)) {
      const client = (row[ci.client] ?? "").trim();
      const amount = Number((row[ci.amount] ?? "").replace(/[₹,]/g, ""));
      if (!client || !amount || amount <= 0) { skipped++; continue; }
      const invDate = ci.invoiceDate >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(row[ci.invoiceDate] ?? "")
        ? (row[ci.invoiceDate] as string) : todayISO();
      const acc = ci.acceptance >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(row[ci.acceptance] ?? "")
        ? (row[ci.acceptance] as string) : invDate;
      const agreedRaw = ci.agreed >= 0 ? Number(row[ci.agreed]) : 30;
      const statusRaw = (ci.status >= 0 ? (row[ci.status] ?? "") : "").toLowerCase() as InvoiceStatus;
      invs.push({
        id: uid(), client, amount,
        phone: ci.phone >= 0 ? (row[ci.phone] ?? "") : "",
        email: ci.email >= 0 ? (row[ci.email] ?? "") : "",
        invoiceNo: ci.invoiceNo >= 0 ? (row[ci.invoiceNo] ?? "") : "",
        invoiceDate: invDate, acceptanceDate: acc,
        agreedDays: Math.min(45, Math.max(0, Number.isFinite(agreedRaw) ? agreedRaw : 30)),
        udyam: ci.udyam >= 0 && /^(yes|y|true|1)$/i.test(row[ci.udyam] ?? ""),
        status: validStatus.includes(statusRaw) ? statusRaw : "sent",
        notes: "", createdAt: new Date().toISOString(),
      });
    }
    if (!invs.length) { props.setToast("No valid rows found in that CSV."); return; }
    props.onImport(invs, `Imported ${invs.length} invoice${invs.length > 1 ? "s" : ""}${skipped ? `, skipped ${skipped} invalid row${skipped > 1 ? "s" : ""}` : ""}.`);
  };

  const openTotal = data.invoices.filter((i) => isOpen(data, i)).reduce((s, i) => s + balanceFor(data, i), 0);

  return (
    <div className="rise">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] leading-none font-extrabold tracking-tight">Invoices</h1>
          <p className="tnum mt-1.5 text-sm text-[var(--dim)]">
            {data.invoices.length === 0
              ? "Nothing here yet — your desk starts empty."
              : `${inr(openTotal)} still stuck across ${data.invoices.filter((i) => isOpen(data, i)).length} open invoices`}
          </p>
        </div>
        <button type="button" onClick={props.onAdd}
          className="btn-primary font-display flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-bold">
          <Plus size={17} strokeWidth={2.6} /> Add invoice
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-[var(--surface2)] p-1" role="tablist" aria-label="Invoices or clients">
        {(["invoices", "clients"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={props.view === v} onClick={() => props.setView(v)}
            className={`press font-display flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold capitalize transition-colors ${
              props.view === v ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"}`}>
            {v === "invoices" ? <ReceiptText size={15} /> : <Users size={15} />} {v}
          </button>
        ))}
      </div>

      {props.view === "invoices" ? (
        <>
          <div className="mt-3.5 flex gap-2">
            <div className="relative flex-1">
              <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--dim)]" />
              <input aria-label="Search invoices" placeholder="Search client or invoice no."
                value={props.search} onChange={(e) => props.setSearch(e.target.value)}
                className={`${inputCls} pl-10`} />
            </div>
            <select aria-label="Filter by status" value={props.statusFilter}
              onChange={(e) => props.setStatusFilter(e.target.value)}
              className="w-32 shrink-0 rounded-[14px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm font-bold outline-none">
              <option value="open">Open</option>
              <option value="overdue">Overdue</option>
              <option value="all">All</option>
              {(Object.keys(STATUS_LABEL) as InvoiceStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()}
              className="press card flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold">
              <Upload size={15} className="text-[var(--emerald)]" /> Import CSV
            </button>
            <button type="button" onClick={() => download("invoice-import-template.csv", CSV_TEMPLATE, "text/csv")}
              className="press card flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold">
              <FileSpreadsheet size={15} className="text-[var(--emerald)]" /> CSV template
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Choose CSV file to import"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = ""; }} />
          </div>

          {filtered.length === 0 ? (
            <div className="card mt-5 p-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[var(--surface2)] text-[var(--dim)]">
                <ReceiptText size={26} />
              </span>
              <p className="font-display mt-3.5 font-bold">
                {data.invoices.length === 0 ? "No invoices yet" : "Nothing matches"}
              </p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
                {data.invoices.length === 0
                  ? "Add one manually or import a CSV — no demo data, ever."
                  : "Try a different search or filter."}
              </p>
              {data.invoices.length === 0 && (
                <button type="button" onClick={props.onAdd}
                  className="btn-primary font-display mt-5 rounded-2xl px-6 py-3 font-bold">
                  Add invoice
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 grid gap-2.5 lg:grid-cols-2">
              {filtered.map((inv) => (
                <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={props.onOpen}
                  right={<ChevronRight size={18} className="shrink-0 text-[var(--dim)]" />} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 grid gap-2.5 lg:grid-cols-2">
          {clientStats(data).length === 0 && (
            <div className="card p-8 text-center lg:col-span-2">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[var(--surface2)] text-[var(--dim)]">
                <Users size={26} />
              </span>
              <p className="font-display mt-3.5 font-bold">No clients yet</p>
              <p className="mt-1 text-sm text-[var(--dim)]">They appear here once you add invoices, ranked by money owed.</p>
            </div>
          )}
          {clientStats(data).map((c) => {
            const { avgLate, score } = scoreOf(c);
            const scoreColor = score >= 70 ? "var(--emerald)" : score >= 40 ? "var(--amber)" : "var(--red)";
            return (
              <button key={c.name} type="button" onClick={() => props.onClient(c.name)}
                aria-label={`Open client ${c.name}`}
                className="card lift flex w-full items-center gap-3 p-4 text-left">
                <Avatar name={c.name} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="font-display block truncate font-bold tracking-tight">{c.name}</span>
                  <span className="mt-0.5 block text-xs text-[var(--dim)]">
                    {c.invoices.length} invoice{c.invoices.length > 1 ? "s" : ""} · avg {avgLate}d late
                    {c.broken > 0 && <span className="font-bold text-[var(--red)]"> · {c.broken} broken</span>}
                  </span>
                  <span className="mt-2 flex items-center gap-2">
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--surface2)]">
                      <span className="bar-grow block h-full rounded-full" style={{ width: `${score}%`, background: scoreColor }} />
                    </span>
                    <span className="tnum text-[11px] font-extrabold" style={{ color: scoreColor }}>Score {score}/100</span>
                  </span>
                </span>
                <span className="tnum font-display shrink-0 text-[17px] font-extrabold tracking-tight">{inr(c.owed)}</span>
                <ChevronRight size={18} className="shrink-0 text-[var(--dim)]" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ClientPage({ data, name, onClose, onOpen }: {
  data: DeskData; name: string; onClose: () => void; onOpen: (id: string) => void;
}) {
  const stats = clientStats(data).find((c) => c.name === name);
  const invs = data.invoices.filter((i) => i.client === name);
  const ids = new Set(invs.map((i) => i.id));
  const timeline = [
    ...invs.map((i) => ({ date: i.invoiceDate, text: `Invoice ${i.invoiceNo || ""} raised · ${inr(i.amount)} · due ${fmtDate(dueDate(i))}`, dot: "#5b8def" })),
    ...data.reminders.filter((r) => ids.has(r.invoiceId)).map((r) => ({ date: r.date, text: `Reminder sent (${r.stage}, ${r.channel})`, dot: "#f5b942" })),
    ...data.promises.filter((p) => ids.has(p.invoiceId)).map((p) => ({
      date: p.promisedDate,
      text: `Promised ${inr(p.amount)} by ${fmtDate(p.promisedDate)} — ${promiseState(data, p)}`,
      dot: promiseState(data, p) === "broken" ? "#dc2626" : "#f97316",
    })),
    ...data.payments.filter((p) => ids.has(p.invoiceId)).map((p) => ({ date: p.date, text: `Payment received · ${inr(p.amount)}`, dot: "#10b981" })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const { avgLate, score } = stats ? scoreOf(stats) : { avgLate: 0, score: 100 };

  return (
    <Sheet title={name} subtitle="Payment behaviour from your own records only" onClose={onClose}>
      <div className="flex items-center gap-4">
        <Avatar name={name} size={60} />
        <div>
          <p className="text-[10px] font-extrabold tracking-widest text-[var(--dim)] uppercase">Total owed to you</p>
          <p className="tnum font-display text-3xl font-extrabold tracking-tight">{inr(stats?.owed ?? 0)}</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        {[
          [`${score}/100`, "Payment score"],
          [`${avgLate}d`, "Avg days late"],
          [String(stats?.broken ?? 0), "Broken promises"],
        ].map(([v, l]) => (
          <div key={l} className="card p-3.5">
            <p className="tnum font-display text-lg font-extrabold" style={{ color: l === "Broken promises" && (stats?.broken ?? 0) > 0 ? "var(--red)" : undefined }}>{v}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <h3 className="font-display mt-6 font-bold">Invoices</h3>
      <div className="mt-2.5 space-y-2.5">
        {invs.map((inv) => <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen} />)}
      </div>
      <h3 className="font-display mt-6 font-bold">Timeline</h3>
      {timeline.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nothing yet.</p> : (
        <ol className="relative mt-3 space-y-3.5 border-l-2 border-[var(--border)] pl-5">
          {timeline.map((t, i) => (
            <li key={i} className="relative text-sm">
              <span aria-hidden="true" className="absolute top-1 -left-[27px] h-3 w-3 rounded-full ring-4 ring-[var(--bg)]" style={{ background: t.dot }} />
              <span className="tnum block text-[11px] font-extrabold tracking-wide text-[var(--dim)] uppercase">{fmtDate(t.date)}</span>
              <span className="mt-0.5 block">{t.text}</span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

// ---------------- Invoice form & detail ----------------

function InvoiceForm({ initial, onClose, onSave }: {
  initial?: Invoice; onClose: () => void; onSave: (inv: Invoice) => void;
}) {
  const [client, setClient] = useState(initial?.client ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [invoiceNo, setInvoiceNo] = useState(initial?.invoiceNo ?? "");
  const [invoiceDate, setInvoiceDate] = useState(initial?.invoiceDate ?? todayISO());
  const [acceptanceDate, setAcceptanceDate] = useState(initial?.acceptanceDate ?? todayISO());
  const [agreedDays, setAgreedDays] = useState(String(initial?.agreedDays ?? 30));
  const [udyam, setUdyam] = useState(initial?.udyam ?? false);
  const [status, setStatus] = useState<InvoiceStatus>(initial?.status ?? "sent");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const days = Math.min(45, Math.max(0, Number(agreedDays) || 0));
  const previewDue = acceptanceDate ? addDays(acceptanceDate, days) : "";
  const previewLegal = acceptanceDate ? addDays(acceptanceDate, 46) : "";

  const submit = () => {
    if (!client.trim()) { setError("Enter the client name."); return; }
    const amt = Number(amount);
    if (!amt || amt <= 0) { setError("Enter an amount greater than ₹0."); return; }
    if (!invoiceDate || !acceptanceDate) { setError("Enter invoice and acceptance/delivery dates."); return; }
    onSave({
      id: initial?.id ?? uid(),
      client: client.trim(), phone: phone.trim(), email: email.trim(),
      amount: amt, invoiceNo: invoiceNo.trim(), invoiceDate, acceptanceDate,
      agreedDays: days, udyam, status, notes: notes.trim(),
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <Sheet title={initial ? "Edit invoice" : "Add stuck invoice"}
      subtitle="30 seconds now — the desk tracks the rest." onClose={onClose}>
      <div className="space-y-4">
        <Field label="Client name *">
          <input aria-label="Client name" value={client} onChange={(e) => setClient(e.target.value)}
            placeholder="Who owes you?" className={inputCls} autoFocus={!initial} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹) *">
            <div className="relative">
              <span aria-hidden="true" className="font-display pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-extrabold text-[var(--dim)]">₹</span>
              <input aria-label="Amount in rupees" inputMode="decimal" value={amount}
                onChange={(e) => setAmount(e.target.value)} placeholder="50,000"
                className={`${inputCls} tnum pl-8 font-display text-lg font-bold`} />
            </div>
          </Field>
          <Field label="Invoice no.">
            <input aria-label="Invoice number" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="INV-001" className={inputCls} />
          </Field>
        </div>
        <div className="card space-y-4 p-4">
          <p className="font-display flex items-center gap-2 text-sm font-bold">
            <CalendarClock size={16} className="text-[var(--emerald)]" /> The 45-day clock
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Invoice date">
              <input aria-label="Invoice date" type="date" value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Acceptance / delivery">
              <input aria-label="Acceptance or delivery date" type="date" value={acceptanceDate}
                onChange={(e) => setAcceptanceDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Field label="Agreed payment days (max 45)">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Agreed payment days presets">
              {[0, 7, 15, 30, 45].map((d) => (
                <button key={d} type="button" aria-pressed={days === d} onClick={() => setAgreedDays(String(d))}
                  className={`press rounded-full px-3.5 py-2 text-sm font-extrabold ${
                    days === d ? "bg-[#0b1f3a] text-white dark:bg-emerald-500 dark:text-[#06251a]" : "bg-[var(--surface2)]"}`}>
                  {d === 0 ? "Immediate" : `${d} days`}
                </button>
              ))}
              <input aria-label="Agreed payment days, maximum 45" inputMode="numeric" value={agreedDays}
                onChange={(e) => setAgreedDays(e.target.value)}
                className="w-20 rounded-full border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 text-center text-sm font-bold outline-none" />
            </div>
          </Field>
          {previewDue && (
            <p className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5 text-[13px]">
              <span>Due <b>{fmtDate(previewDue)}</b></span>
              <span className="text-[var(--dim)]">Day-46 legal-ready <b className="text-[var(--red)]">{fmtDate(previewLegal)}</b></span>
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="WhatsApp / phone">
            <input aria-label="Client phone or WhatsApp number" inputMode="tel" value={phone}
              onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" className={inputCls} />
          </Field>
          <Field label="Email">
            <input aria-label="Client email" inputMode="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com" className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-2 items-stretch gap-3">
          <Field label="Status">
            <select aria-label="Invoice status" value={status} onChange={(e) => setStatus(e.target.value as InvoiceStatus)} className={inputCls}>
              {(Object.keys(STATUS_LABEL) as InvoiceStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          </Field>
          <label className="card flex cursor-pointer items-center gap-3 p-3.5">
            <input type="checkbox" checked={udyam} onChange={(e) => setUdyam(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-emerald-600" aria-label="Udyam registered MSME" />
            <span className="text-sm leading-tight">
              <span className="font-display block font-bold">Udyam MSME</span>
              <span className="text-xs text-[var(--dim)]">45-day rule + ODR cover</span>
            </span>
          </label>
        </div>
        <Field label="Notes">
          <textarea aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Work delivered, PO number, anything useful…" rows={2} className={inputCls} />
        </Field>
        {error && <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-[var(--red)]">{error}</p>}
        <button type="button" onClick={submit}
          className="btn-primary font-display flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold">
          {initial ? "Save changes" : "Add to my desk"} <ArrowRight size={17} />
        </button>
      </div>
    </Sheet>
  );
}

function InvoiceDetail({ data, inv, setData, setToast, onClose, onEdit, onDelete, onChase }: {
  data: DeskData; inv: Invoice;
  setData: (fn: (d: DeskData) => DeskData) => void; setToast: (s: string) => void;
  onClose: () => void; onEdit: () => void; onDelete: () => void; onChase: () => void;
}) {
  const [payAmt, setPayAmt] = useState("");
  const [payDate, setPayDate] = useState(todayISO());
  const [promiseDate, setPromiseDate] = useState(addDays(todayISO(), 7));
  const [promiseAmt, setPromiseAmt] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bal = balanceFor(data, inv);
  const paid = paidFor(data, inv.id);
  const pct = inv.amount > 0 ? Math.min(100, Math.round((paid / inv.amount) * 100)) : 0;
  const od = overdueDays(inv);
  const { interest, total } = interestOwed(bal, dueDate(inv), data.settings.rate);
  const promises = data.promises.filter((p) => p.invoiceId === inv.id);
  const payments = data.payments.filter((p) => p.invoiceId === inv.id);
  const reminders = data.reminders.filter((r) => r.invoiceId === inv.id);
  const clockPct = Math.min(100, Math.max(0, Math.round((diffDays(inv.acceptanceDate, todayISO()) / 46) * 100)));

  const recordPayment = () => {
    const amt = Number(payAmt);
    if (!amt || amt <= 0) { setToast("Enter a payment amount greater than ₹0."); return; }
    setData((d) => {
      const payments2 = [{ id: uid(), invoiceId: inv.id, amount: amt, date: payDate, note: "" }, ...d.payments];
      const paidTotal = payments2.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + p.amount, 0);
      const status: InvoiceStatus = paidTotal >= inv.amount ? "paid" : "part-paid";
      return {
        ...d, payments: payments2,
        invoices: d.invoices.map((i) => (i.id === inv.id ? { ...i, status } : i)),
      };
    });
    setPayAmt("");
    setToast(`Payment of ${inr(amt)} recorded.${amt >= bal ? " Invoice fully recovered!" : ""}`);
  };

  const addPromise = () => {
    const amt = Number(promiseAmt) || bal;
    if (!promiseDate) { setToast("Pick the promised date."); return; }
    setData((d) => ({
      ...d,
      promises: [{ id: uid(), invoiceId: inv.id, promisedDate: promiseDate, amount: amt, note: "", createdAt: new Date().toISOString() }, ...d.promises],
      invoices: d.invoices.map((i) => (i.id === inv.id && i.status !== "paid" ? { ...i, status: "promised" as InvoiceStatus } : i)),
    }));
    setPromiseAmt("");
    setToast(`Promise saved: ${inr(amt)} by ${fmtDate(promiseDate)}. We'll flag it if broken.`);
  };

  return (
    <Sheet title={`${inv.client}`} subtitle={`${inv.invoiceNo || "Invoice"} · ${STATUS_LABEL[inv.status]}${inv.udyam ? " · Udyam MSME" : ""}`} onClose={onClose}>
      <div className="hero relative overflow-hidden rounded-[24px] p-5 text-white">
        <div aria-hidden="true" className="font-display pointer-events-none absolute -top-8 -right-2 text-[130px] leading-none font-extrabold text-white/[.05] select-none">₹</div>
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold tracking-[.18em] text-white/55 uppercase">Balance stuck</p>
              <p className="tnum font-display mt-1 text-4xl font-extrabold tracking-tight">{inr(bal)}</p>
              <p className="tnum mt-1 text-sm text-white/65">of {inr(inv.amount)} · due {fmtDate(dueDate(inv))}</p>
            </div>
            <Pill bg={severity(od, isLegalReady(inv)).bg} fg={severity(od, isLegalReady(inv)).color}>{severity(od, isLegalReady(inv)).label}</Pill>
          </div>
          {paid > 0 && (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-white/15">
                <div className="bar-grow h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
              </div>
              <p className="tnum mt-1.5 text-xs font-bold text-emerald-300">{inr(paid)} recovered · {pct}%</p>
            </div>
          )}
          {od > 0 && bal > 0 && (
            <p className="tnum mt-4 rounded-2xl bg-white/[.08] px-3.5 py-3 text-sm ring-1 ring-white/10">
              MSME interest so far ({data.settings.rate}%/yr): <b className="text-amber-300">{inrExact(interest)}</b>
              <span className="block text-white/65">Total claim <b className="text-white">{inrExact(total)}</b></span>
            </p>
          )}
          <div className="mt-4">
            <div className="flex justify-between text-[10px] font-extrabold tracking-wide text-white/50 uppercase">
              <span>Accepted {fmtDate(inv.acceptanceDate)}</span>
              <span>Day 46 · {fmtDate(legalDate(inv))}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="bar-grow h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-400" style={{ width: `${clockPct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-white/60">Agreed {inv.agreedDays} days · 45-day legal clock {clockPct}% elapsed</p>
          </div>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-3 gap-2">
        <button type="button" onClick={onChase} className="btn-primary font-display flex items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-bold">
          <MessageCircle size={16} /> Chase
        </button>
        <button type="button" onClick={onEdit} className="press card font-display flex items-center justify-center gap-1.5 py-3 text-sm font-bold">
          <Pencil size={16} /> Edit
        </button>
        <button type="button" onClick={() => setConfirmDelete(true)} className="press card font-display flex items-center justify-center gap-1.5 py-3 text-sm font-bold text-[var(--red)]">
          <Trash2 size={16} /> Delete
        </button>
      </div>
      {confirmDelete && (
        <div className="mt-3 rounded-2xl bg-red-500/10 p-4 text-sm">
          <p className="font-bold text-[var(--red)]">Delete this invoice and its payments, promises and reminders?</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={onDelete} className="press rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white">Yes, delete</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="press rounded-xl bg-[var(--surface)] px-4 py-2 font-bold">Cancel</button>
          </div>
        </div>
      )}
      {(inv.phone || inv.email) && (
        <p className="mt-3.5 flex flex-wrap gap-2 text-sm">
          {inv.phone && <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-semibold shadow-sm"><Phone size={13} className="text-[var(--emerald)]" /> {inv.phone}</span>}
          {inv.email && <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-semibold shadow-sm"><Mail size={13} className="text-[var(--emerald)]" /> {inv.email}</span>}
        </p>
      )}
      {inv.notes && <p className="card mt-3 p-4 text-sm leading-relaxed">{inv.notes}</p>}

      <h3 className="font-display mt-7 flex items-center gap-2 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--emerald)]"><HandCoins size={16} /></span>
        Record payment received
      </h3>
      <div className="mt-2.5 flex gap-2">
        <div className="relative flex-1">
          <span aria-hidden="true" className="font-display pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-extrabold text-[var(--dim)]">₹</span>
          <input aria-label="Payment amount in rupees" inputMode="decimal" value={payAmt}
            onChange={(e) => setPayAmt(e.target.value)} placeholder={bal ? String(bal) : "Amount"}
            className={`${inputCls} tnum pl-8`} />
        </div>
        <input aria-label="Payment date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)}
          className="w-[9.5rem] shrink-0 rounded-[14px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-2.5 outline-none" />
        <button type="button" aria-label="Save payment" onClick={recordPayment}
          className="press font-display shrink-0 rounded-[14px] bg-[#0b1f3a] px-4 text-sm font-bold text-white dark:bg-emerald-500 dark:text-[#06251a]">
          Save
        </button>
      </div>
      {bal > 0 && (
        <button type="button" onClick={() => setPayAmt(String(bal))}
          className="press mt-2 text-xs font-extrabold text-[var(--emerald)]">
          Fill full balance {inr(bal)}
        </button>
      )}
      {payments.length > 0 && (
        <ul className="mt-2.5 space-y-1.5 text-sm">
          {payments.map((p) => (
            <li key={p.id} className="card tnum flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-[var(--emerald)]" /> {fmtDate(p.date)}</span>
              <b className="font-display text-[var(--emerald)]">+ {inr(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}

      <h3 className="font-display mt-7 flex items-center gap-2 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/20 text-[var(--amber)]"><CalendarClock size={16} /></span>
        Promise to pay
      </h3>
      <div className="mt-2.5 flex gap-2">
        <div className="relative flex-1">
          <span aria-hidden="true" className="font-display pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-extrabold text-[var(--dim)]">₹</span>
          <input aria-label="Promised amount in rupees" inputMode="decimal" value={promiseAmt}
            onChange={(e) => setPromiseAmt(e.target.value)} placeholder={bal ? String(bal) : "Amount"}
            className={`${inputCls} tnum pl-8`} />
        </div>
        <input aria-label="Promised date" type="date" value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)}
          className="w-[9.5rem] shrink-0 rounded-[14px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-2.5 outline-none" />
        <button type="button" aria-label="Save promise" onClick={addPromise}
          className="press font-display shrink-0 rounded-[14px] bg-[#0b1f3a] px-4 text-sm font-bold text-white dark:bg-emerald-500 dark:text-[#06251a]">
          Save
        </button>
      </div>
      {promises.length > 0 && (
        <ul className="mt-2.5 space-y-1.5 text-sm">
          {promises.map((p) => {
            const st = promiseState(data, p);
            return (
              <li key={p.id} className="card flex items-center justify-between px-3.5 py-2.5">
                <span className="tnum">{inr(p.amount)} by {fmtDate(p.promisedDate)}</span>
                <Pill bg={st === "broken" ? "var(--red)" : st === "kept" ? "rgba(16,185,129,.15)" : "rgba(245,166,35,.18)"}
                  fg={st === "broken" ? "#fff" : st === "kept" ? "var(--emerald)" : "var(--amber)"}>
                  {st === "due-today" ? "Due today" : st}
                </Pill>
              </li>
            );
          })}
        </ul>
      )}

      {reminders.length > 0 && (
        <>
          <h3 className="font-display mt-7 font-bold">Reminder log</h3>
          <ul className="mt-2.5 space-y-1.5 text-sm">
            {reminders.map((r) => (
              <li key={r.id} className="card flex items-center gap-2.5 px-3.5 py-2.5">
                <MessageCircle size={15} className="shrink-0 text-[var(--emerald)]" />
                <span>{fmtDate(r.date)} · {CHASE_STAGES.find((s) => s.key === r.stage)?.label ?? r.stage} · via {r.channel}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

// ---------------- Chase ladder & promise tracker ----------------

const STAGE_COLORS: Record<string, string> = {
  "d-3": "#5b8def", d0: "#14b8a6", d3: "#f5b942", d7: "#f59e0b",
  d15: "#f97316", d30: "#dc2626", d46: "#7f1d1d",
};

function Chase({ data, chaseList, setData, setToast, onChase, onOpen }: {
  data: DeskData;
  chaseList: { inv: Invoice; broken: boolean }[];
  setData: (fn: (d: DeskData) => DeskData) => void; setToast: (s: string) => void;
  onChase: (id: string) => void; onOpen: (id: string) => void;
}) {
  const today = todayISO();
  const promises = [...data.promises].sort((a, b) => a.promisedDate.localeCompare(b.promisedDate));
  const openInvs = data.invoices.filter((i) => isOpen(data, i))
    .sort((a, b) => overdueDays(b, today) - overdueDays(a, today));

  return (
    <div className="rise">
      <h1 className="font-display text-[28px] leading-none font-extrabold tracking-tight">Chase desk</h1>
      <p className="mt-1.5 max-w-xl text-sm text-[var(--dim)]">
        Polite first, firm later — you approve every message. Nothing is ever auto-sent.
      </p>

      <div className="card mt-5 p-4">
        <p className="text-[10px] font-extrabold tracking-widest text-[var(--dim)] uppercase">The chase ladder</p>
        <ol className="mt-3 flex items-start">
          {CHASE_STAGES.map((s, i) => (
            <li key={s.key} className="relative flex-1 text-center">
              {i > 0 && <span aria-hidden="true" className="absolute top-[7px] right-1/2 left-[-50%] h-0.5 bg-[var(--border)]" />}
              <span aria-hidden="true" className="relative mx-auto block h-4 w-4 rounded-full ring-4 ring-[var(--surface)]"
                style={{ background: STAGE_COLORS[s.key] }} />
              <span className="mt-1.5 block px-0.5 text-[9.5px] leading-tight font-extrabold text-[var(--dim)]">
                {s.key === "d-3" ? "Day −3" : s.key === "d0" ? "Due" : s.key === "d46" ? "Day 46" : `+${s.offset}d`}
                <span className="block font-bold normal-case">{s.toneLabel}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-7">
        <SectionTitle icon={AlarmClock} tone="var(--amber)"
          right={<Pill bg={chaseList.length ? "rgba(220,38,38,.12)" : "rgba(16,185,129,.15)"}
            fg={chaseList.length ? "var(--red)" : "var(--emerald)"}>{chaseList.length} due</Pill>}>
          Chase today
        </SectionTitle>
        {chaseList.length === 0 ? (
          <div className="card mt-3.5 flex items-center gap-3.5 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-[var(--emerald)]">
              <CheckCircle2 size={22} />
            </span>
            <p className="text-sm">
              <b className="font-display block">All caught up</b>
              <span className="text-[var(--dim)]">No reminders due today. New ones appear here on schedule.</span>
            </p>
          </div>
        ) : (
          <div className="mt-3.5 grid gap-2.5 lg:grid-cols-2">
            {chaseList.map(({ inv, broken }) => (
              <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen}
                right={
                  <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client}`}
                    className="btn-primary font-display flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-bold">
                    <MessageCircle size={16} /> {broken ? "Broken!" : "Chase"}
                  </button>
                } />
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <SectionTitle icon={CalendarClock} tone="var(--amber)">Promise tracker</SectionTitle>
        {promises.length === 0 ? (
          <div className="card mt-3.5 p-5 text-sm text-[var(--dim)]">
            No promises recorded yet. When a client says “paying Friday”, open their invoice and
            save the promise — broken ones get flagged here automatically.
          </div>
        ) : (
          <div className="mt-3.5 grid gap-2.5 lg:grid-cols-2">
            {promises.map((p) => {
              const inv = data.invoices.find((i) => i.id === p.invoiceId);
              if (!inv) return null;
              const st = promiseState(data, p, today);
              return (
                <div key={p.id} className="card flex items-center gap-3 p-3.5">
                  <Avatar name={inv.client} size={40} />
                  <button type="button" onClick={() => onOpen(inv.id)} className="min-w-0 flex-1 text-left"
                    aria-label={`Open invoice for ${inv.client}`}>
                    <span className="font-display block truncate font-bold tracking-tight">{inv.client}</span>
                    <span className="tnum block text-xs text-[var(--dim)]">
                      Promised {inr(p.amount)} by {fmtDate(p.promisedDate)}
                    </span>
                  </button>
                  <Pill bg={st === "broken" ? "var(--red)" : st === "kept" ? "rgba(16,185,129,.15)" : "rgba(245,166,35,.18)"}
                    fg={st === "broken" ? "#fff" : st === "kept" ? "var(--emerald)" : "var(--amber)"}>
                    {st === "due-today" ? "Due today" : st}
                  </Pill>
                  {st === "broken" && (
                    <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client} about broken promise`}
                      className="btn-primary font-display shrink-0 rounded-xl px-3 py-2.5 text-sm font-bold">Chase</button>
                  )}
                  <button type="button" aria-label="Delete promise"
                    onClick={() => {
                      setData((d) => ({ ...d, promises: d.promises.filter((x) => x.id !== p.id) }));
                      setToast("Promise removed.");
                    }}
                    className="press shrink-0 rounded-xl bg-[var(--surface2)] p-2.5 text-[var(--dim)]">
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8">
        <SectionTitle icon={ReceiptText}>All open invoices</SectionTitle>
        {openInvs.length === 0 ? (
          <div className="card mt-3.5 p-5 text-sm text-[var(--dim)]">
            No open invoices. Add one from the Desk and its chase ladder appears here.
          </div>
        ) : (
          <div className="mt-3.5 grid gap-2.5 lg:grid-cols-2">
            {openInvs.map((inv) => {
              const stage = currentStage(inv, today);
              return (
                <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen}
                  right={
                    <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client}`}
                      className="press font-display flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-bold text-white"
                      style={{ background: STAGE_COLORS[stage.key] }}>
                      <MessageCircle size={15} /> {stage.toneLabel}
                    </button>
                  } />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function ChaseSheet({ data, inv, initialStage, onClose, logReminder, setToast }: {
  data: DeskData; inv: Invoice; initialStage?: string;
  onClose: () => void;
  logReminder: (invoiceId: string, stageKey: string, channel: "whatsapp" | "email" | "copy", text: string) => void;
  setToast: (s: string) => void;
}) {
  const [stageKey, setStageKey] = useState(initialStage ?? currentStage(inv).key);
  const stage = CHASE_STAGES.find((s) => s.key === stageKey) ?? CHASE_STAGES[1]!;
  const [text, setText] = useState(() => chaseMessage(data, inv, stage));
  const [phone, setPhone] = useState(inv.phone);

  const pickStage = (key: string) => {
    setStageKey(key);
    const s = CHASE_STAGES.find((x) => x.key === key);
    if (s) setText(chaseMessage(data, inv, s));
  };

  const sendWhatsApp = () => {
    if (!phone.trim()) { setToast("Add the client's WhatsApp number first."); return; }
    logReminder(inv.id, stage.key, "whatsapp", text);
    window.open(waLink(phone, text), "_blank", "noopener");
    setToast("WhatsApp opened with your message — press send there. Reminder logged.");
    onClose();
  };
  const sendEmail = () => {
    if (!inv.email) { setToast("No email saved for this client — copy the text instead."); return; }
    logReminder(inv.id, stage.key, "email", text);
    const subject = encodeURIComponent(`Payment reminder: invoice ${inv.invoiceNo || ""} — ${inr(balanceFor(data, inv))}`);
    window.open(`mailto:${inv.email}?subject=${subject}&body=${encodeURIComponent(text)}`, "_blank", "noopener");
    setToast("Email draft opened. Reminder logged.");
    onClose();
  };
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      logReminder(inv.id, stage.key, "copy", text);
      setToast("Message copied. Reminder logged.");
      onClose();
    } catch {
      setToast("Copy failed — select the text and copy manually.");
    }
  };

  return (
    <Sheet title={`Chase ${inv.client}`}
      subtitle={`${inr(balanceFor(data, inv))} stuck · due ${fmtDate(dueDate(inv))} · ${severity(overdueDays(inv), isLegalReady(inv)).label}`}
      onClose={onClose}>
      <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1" role="group" aria-label="Reminder stage">
        {CHASE_STAGES.map((s) => {
          const active = stageKey === s.key;
          return (
            <button key={s.key} type="button" onClick={() => pickStage(s.key)} aria-pressed={active}
              className={`press shrink-0 rounded-2xl px-3.5 py-2.5 text-left ${active ? "text-white shadow-md" : "card"}`}
              style={active ? { background: STAGE_COLORS[s.key] } : undefined}>
              <span className="block text-xs font-extrabold whitespace-nowrap">{s.label}</span>
              <span className={`tnum block text-[11px] font-semibold ${active ? "text-white/75" : "text-[var(--dim)]"}`}>
                {fmtDate(stageDate(inv, s))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <Field label="Message — edit before sending">
          <div className="relative">
            <textarea aria-label="Reminder message" value={text} onChange={(e) => setText(e.target.value)}
              rows={7} className={`${inputCls} rounded-[20px] rounded-br-md leading-relaxed shadow-sm`} />
            <span aria-hidden="true" className="absolute right-3.5 bottom-3 flex items-center gap-1 text-[11px] font-bold text-[var(--emerald)]">
              <Check size={13} strokeWidth={3} /><Check size={13} strokeWidth={3} className="-ml-2.5" />
            </span>
          </div>
        </Field>
      </div>
      <div className="mt-4">
        <Field label="Client WhatsApp number">
          <input aria-label="Client WhatsApp number" inputMode="tel" value={phone}
            onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" className={inputCls} />
        </Field>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <button type="button" onClick={sendWhatsApp}
          className="btn-primary font-display flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-sm font-bold">
          <MessageCircle size={16} /> WhatsApp
        </button>
        <button type="button" onClick={sendEmail}
          className="press card font-display flex items-center justify-center gap-1.5 py-3.5 text-sm font-bold">
          <Mail size={16} /> Email
        </button>
        <button type="button" onClick={() => void copyText()}
          className="press card font-display flex items-center justify-center gap-1.5 py-3.5 text-sm font-bold">
          <ClipboardCopy size={16} /> Copy
        </button>
      </div>
      <p className="mt-3.5 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[var(--emerald)]" />
        No auto-send: WhatsApp/email opens with your approved text, and you press send yourself.
      </p>
    </Sheet>
  );
}

// ---------------- MSME interest calculator ----------------

function CalculatorView({ data, setData, setToast }: {
  data: DeskData; setData: (fn: (d: DeskData) => DeskData) => void; setToast: (s: string) => void;
}) {
  const [principal, setPrincipal] = useState("");
  const [acceptance, setAcceptance] = useState(addDays(todayISO(), -60));
  const [agreedDays, setAgreedDays] = useState("30");
  const [rate, setRate] = useState(String(data.settings.rate));
  const [asOf, setAsOf] = useState(todayISO());

  const p = Number(principal) || 0;
  const days = Math.min(45, Math.max(0, Number(agreedDays) || 0));
  const due = acceptance ? addDays(acceptance, days) : todayISO();
  const legal = acceptance ? addDays(acceptance, 46) : todayISO();
  const r = Number(rate) || 0;
  const { days: od, interest, total } = interestOwed(p, due, r, asOf || todayISO());
  const perDay = od > 0 ? interest / od : (p * r) / 100 / 365;
  const animatedTotal = useCountUp(Math.round(total));

  return (
    <div className="rise">
      <h1 className="font-display text-[28px] leading-none font-extrabold tracking-tight">MSME interest calculator</h1>
      <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--dim)]">
        Micro/small suppliers must be paid within the agreed period, maximum 45 days from
        acceptance. After that, compound interest applies at 3× the RBI Bank Rate.
      </p>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <div className="card space-y-4 p-5 sm:p-6">
          <Field label="Principal stuck (₹)">
            <div className="relative">
              <span aria-hidden="true" className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-extrabold text-[var(--dim)]">₹</span>
              <input aria-label="Principal amount in rupees" inputMode="decimal" value={principal}
                onChange={(e) => setPrincipal(e.target.value)} placeholder="1,00,000"
                className={`${inputCls} tnum font-display py-3.5 pl-10 text-2xl font-extrabold tracking-tight`} />
            </div>
          </Field>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick amounts">
            {[25000, 50000, 100000, 500000].map((v) => (
              <button key={v} type="button" onClick={() => setPrincipal(String(v))}
                aria-pressed={p === v}
                className={`press tnum rounded-full px-3.5 py-2 text-sm font-extrabold ${
                  p === v ? "bg-[#0b1f3a] text-white dark:bg-emerald-500 dark:text-[#06251a]" : "bg-[var(--surface2)]"}`}>
                {inr(v)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Acceptance / delivery date">
              <input aria-label="Acceptance or delivery date" type="date" value={acceptance}
                onChange={(e) => setAcceptance(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Agreed days (max 45)">
              <input aria-label="Agreed payment days, maximum 45" inputMode="numeric" value={agreedDays}
                onChange={(e) => setAgreedDays(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Interest rate (%/year)" hint="Editable — Bank Rate changes.">
              <input aria-label="Annual interest rate percent" inputMode="decimal" value={rate}
                onChange={(e) => setRate(e.target.value)} className={`${inputCls} tnum`} />
            </Field>
            <Field label="Calculate as of">
              <input aria-label="Calculate interest as of date" type="date" value={asOf}
                onChange={(e) => setAsOf(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <button type="button"
            onClick={() => {
              setData((d) => ({ ...d, settings: { ...d.settings, rate: r || d.settings.rate } }));
              setToast(`Default rate saved: ${r}%/year.`);
            }}
            className="press rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-extrabold">
            Save {rate || "—"}% as my default rate
          </button>
        </div>

        <div className="hero relative overflow-hidden rounded-[28px] p-5 text-white sm:p-7">
          <div aria-hidden="true" className="font-display pointer-events-none absolute -top-9 -right-2 text-[150px] leading-none font-extrabold text-white/[.045] select-none">%</div>
          <div className="relative">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[.18em] text-white/55 uppercase">
              <Scale size={13} /> Total claim {asOf === todayISO() ? "today" : `as of ${fmtDate(asOf)}`}
            </p>
            <p className="tnum font-display mt-2 text-[42px] leading-none font-extrabold tracking-tight sm:text-5xl">
              {p > 0 ? inr(animatedTotal) : "₹0"}
            </p>
            {p > 0 && od > 0 && (
              <p className="tnum mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-300/30">
                + {inrExact(perDay)} interest every day it stays unpaid
              </p>
            )}
            <dl className="tnum mt-6 space-y-3 text-sm">
              {[
                ["Principal", inrExact(p), ""],
                [`Interest owed (${r}%/yr, compound monthly)`, inrExact(interest), "text-amber-300"],
                ["Due date", fmtDate(due), ""],
                ["Days overdue", String(od), od > 45 ? "text-red-300" : ""],
                ["Day-46 legal-ready date", fmtDate(legal), "text-emerald-300"],
              ].map(([k, v, cls]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-2.5 last:border-0 last:pb-0">
                  <dt className="text-white/60">{k}</dt>
                  <dd className={`font-display shrink-0 font-extrabold ${cls}`}>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6" aria-hidden="true">
              <div className="flex items-center">
                {[
                  [fmtDate(acceptance), "Accepted", "#5b8def"],
                  [fmtDate(due), "Due", "#f5b942"],
                  [fmtDate(legal), "Day 46", "#34d399"],
                ].map(([d, l, c], i) => (
                  <div key={l} className={`flex items-center ${i < 2 ? "flex-1" : ""}`}>
                    <div className="text-center">
                      <span className="mx-auto block h-3.5 w-3.5 rounded-full ring-4 ring-white/10" style={{ background: c }} />
                      <span className="tnum mt-1.5 block text-[10px] font-extrabold whitespace-nowrap text-white/70">{d}</span>
                      <span className="block text-[9px] font-bold tracking-widest text-white/40 uppercase">{l}</span>
                    </div>
                    {i < 2 && <span className="mx-2 mb-7 h-0.5 flex-1 rounded bg-gradient-to-r from-white/25 to-white/10" />}
                  </div>
                ))}
              </div>
            </div>
            {p === 0 && <p className="mt-4 text-sm text-white/60">Enter the stuck amount to see interest owed and your total claim.</p>}
          </div>
        </div>
      </div>

      <p className="card mt-5 p-4 text-xs leading-relaxed text-[var(--dim)]">
        <b className="text-[var(--text)]">Source &amp; disclaimer:</b> {RATE_SOURCE} Formula:
        interest = principal × ((1 + rate/12)<sup>months overdue</sup> − 1), months = overdue days × 12/365.
        Verify your claim with a CA or lawyer before filing.
      </p>
    </div>
  );
}

// ---------------- More: evidence pack, settings, data ----------------

function evidenceRows(data: DeskData) {
  const header = ["Client", "Invoice No", "Invoice Date", "Acceptance Date", "Agreed Days", "Due Date",
    "Day-46 Date", "Amount (Rs)", "Paid (Rs)", "Balance (Rs)", "Days Overdue",
    "Interest @ rate (Rs)", "Total Claim (Rs)", "Status", "Udyam"];
  const rows = data.invoices.map((inv) => {
    const bal = balanceFor(data, inv);
    const { interest, total } = interestOwed(bal, dueDate(inv), data.settings.rate);
    return [inv.client, inv.invoiceNo, inv.invoiceDate, inv.acceptanceDate, inv.agreedDays,
      dueDate(inv), legalDate(inv), inv.amount, paidFor(data, inv.id), bal,
      Math.max(0, overdueDays(inv)), Math.round(interest * 100) / 100,
      Math.round(total * 100) / 100, STATUS_LABEL[inv.status], inv.udyam ? "Yes" : "No"];
  });
  return [header, ...rows];
}

async function downloadEvidencePDF(data: DeskData) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const today = todayISO();
  let y = 18;
  const line = (text: string, size = 10, bold = false, gap = 6) => {
    if (y > 278) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    for (const part of doc.splitTextToSize(text, 180) as string[]) {
      if (y > 278) { doc.addPage(); y = 18; }
      doc.text(part, 15, y);
      y += gap;
    }
  };
  line("Payment Recovery Desk — Evidence Pack", 16, true, 8);
  line(`Business: ${data.settings.businessName || "(not set)"}${data.settings.udyamNumber ? ` · Udyam: ${data.settings.udyamNumber}` : ""}`);
  line(`Generated: ${fmtDate(today)} · Interest rate: ${data.settings.rate}%/year (compound monthly)`);
  line(RATE_SOURCE, 8, false, 4.5);
  y += 3;
  line("Invoices & claims", 13, true, 8);
  if (!data.invoices.length) line("No invoices recorded.");
  for (const inv of data.invoices) {
    const bal = balanceFor(data, inv);
    const { interest, total } = interestOwed(bal, dueDate(inv), data.settings.rate);
    line(`${inv.client} — Invoice ${inv.invoiceNo || "(no number)"} — ${STATUS_LABEL[inv.status]}`, 11, true, 6);
    line(`Invoice date ${fmtDate(inv.invoiceDate)} · Acceptance ${fmtDate(inv.acceptanceDate)} · Agreed ${inv.agreedDays} days · Due ${fmtDate(dueDate(inv))} · Day-46 ${fmtDate(legalDate(inv))}${inv.udyam ? " · Udyam MSME" : ""}`);
    line(`Amount Rs ${inv.amount.toLocaleString("en-IN")} · Paid Rs ${paidFor(data, inv.id).toLocaleString("en-IN")} · Balance Rs ${bal.toLocaleString("en-IN")} · Interest Rs ${interest.toFixed(2)} · Total claim Rs ${total.toFixed(2)}`);
    const pays = data.payments.filter((p) => p.invoiceId === inv.id);
    for (const p of pays) line(`  Payment: Rs ${p.amount.toLocaleString("en-IN")} on ${fmtDate(p.date)}`);
    const proms = data.promises.filter((p) => p.invoiceId === inv.id);
    for (const p of proms) line(`  Promise: Rs ${p.amount.toLocaleString("en-IN")} by ${fmtDate(p.promisedDate)} — ${promiseState(data, p)}`);
    const rems = data.reminders.filter((r) => r.invoiceId === inv.id);
    for (const r of rems) line(`  Reminder: ${fmtDate(r.date)} · ${r.stage} · via ${r.channel}`);
    y += 2;
  }
  y += 2;
  line("Acceptance proof checklist (attach your own copies)", 13, true, 8);
  for (const item of [
    "[ ] Invoice copy for each claim",
    "[ ] Delivery challan / acceptance proof / work-completion evidence",
    "[ ] Purchase order or agreement showing agreed payment days",
    "[ ] Udyam registration certificate",
    "[ ] Reminder messages / emails sent (this pack logs dates & channels)",
    "[ ] Bank statement showing part-payments received (if any)",
  ]) line(item);
  y += 2;
  line("MSME ODR filing checklist", 13, true, 8);
  for (const item of [
    "1. Go to odr.msme.gov.in and register/login with your Udyam details.",
    "2. File the delayed-payment application against the buyer with invoice details.",
    "3. Upload the evidence above (invoices, acceptance proof, reminders).",
    "4. Track the case on the portal and respond to notices on time.",
    "You file it yourself — this app never files or sends anything on your behalf. Not legal advice.",
  ]) line(item);
  doc.save(`evidence-pack-${today}.pdf`);
}

function More({ data, setData, setToast, onClient }: {
  data: DeskData; setData: (fn: (d: DeskData) => DeskData) => void;
  setToast: (s: string) => void; onClient: (name: string) => void;
}) {
  const [businessName, setBusinessName] = useState(data.settings.businessName);
  const [udyamNumber, setUdyamNumber] = useState(data.settings.udyamNumber);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const clients = clientStats(data);
  const totalClaim = data.invoices
    .filter((i) => isOpen(data, i))
    .reduce((s, i) => s + interestOwed(balanceFor(data, i), dueDate(i), data.settings.rate).total, 0);

  const exportAllCSV = () => {
    download(`payment-recovery-desk-${todayISO()}.csv`, toCSV(evidenceRows(data)), "text/csv");
    setToast("CSV exported.");
  };
  const exportBackup = () => {
    download(`payment-recovery-desk-backup-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json");
    setToast("Backup JSON exported. Import it anytime to restore.");
  };
  const importBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as DeskData;
      if (!Array.isArray(parsed.invoices)) throw new Error("bad file");
      setData(() => ({ ...emptyData(), ...parsed, settings: { ...emptyData().settings, ...parsed.settings } }));
      setBusinessName(parsed.settings?.businessName ?? "");
      setUdyamNumber(parsed.settings?.udyamNumber ?? "");
      setToast(`Backup restored: ${parsed.invoices.length} invoices.`);
    } catch {
      setToast("That file is not a valid Payment Recovery Desk backup.");
    }
  };

  return (
    <div className="stagger">
      <div>
        <h1 className="font-display text-[28px] leading-none font-extrabold tracking-tight">More</h1>
        <p className="mt-1.5 text-sm text-[var(--dim)]">Evidence pack, business profile and your data.</p>
      </div>

      <section aria-label="Evidence pack" className="hero relative mt-5 overflow-hidden rounded-[28px] p-5 text-white sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
        <div className="relative">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[.18em] text-white/55 uppercase">
            <Landmark size={13} /> Evidence pack &amp; ODR filing
          </p>
          <p className="tnum font-display mt-2 text-4xl font-extrabold tracking-tight">{inrExact(totalClaim)}</p>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/70">
            Total claim incl. interest across {data.invoices.filter((i) => isOpen(data, i)).length} open
            invoice{data.invoices.filter((i) => isOpen(data, i)).length === 1 ? "" : "s"}. One pack with
            invoices, acceptance dates, reminder log, promises and the interest sheet — ready for the
            MSME ODR portal. You file it yourself; nothing is auto-filed.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:max-w-md">
            <button type="button" onClick={() => { void downloadEvidencePDF(data).then(() => setToast("Evidence pack PDF downloaded.")); }}
              className="btn-primary font-display flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-sm font-bold">
              <FileText size={16} /> Download PDF
            </button>
            <button type="button" onClick={exportAllCSV}
              className="press font-display flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 py-3.5 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm">
              <FileSpreadsheet size={16} /> Download CSV
            </button>
          </div>
        </div>
      </section>

      <section aria-label="ODR checklist" className="card mt-4 p-5 sm:p-6">
        <SectionTitle icon={Landmark}>ODR filing checklist</SectionTitle>
        <ol className="mt-4 space-y-3">
          {[
            <>Keep ready: invoice copies, delivery/acceptance proof, PO or agreement, Udyam certificate.</>,
            <>Open <a href="https://odr.msme.gov.in" target="_blank" rel="noopener noreferrer" className="font-extrabold text-[var(--emerald)] underline underline-offset-2">odr.msme.gov.in</a> and register/login with your Udyam details.</>,
            <>File the delayed-payment application against the buyer with invoice + interest details from this pack.</>,
            <>Upload evidence and track notices on the portal; respond on time.</>,
          ].map((item, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed">
              <span className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-extrabold text-[var(--emerald)]">
                {i + 1}
              </span>
              <span className="pt-0.5">{item}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 border-t border-dashed border-[var(--border)] pt-3.5 text-xs leading-relaxed text-[var(--dim)]">{RATE_SOURCE}</p>
      </section>

      {clients.length > 0 && (
        <section aria-label="Clients" className="card mt-4 p-5 sm:p-6">
          <SectionTitle icon={Building2}>Clients by money owed</SectionTitle>
          <div className="mt-3 space-y-1">
            {clients.slice(0, 8).map((c) => (
              <button key={c.name} type="button" onClick={() => onClient(c.name)} aria-label={`Open client ${c.name}`}
                className="press flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-[var(--surface2)]">
                <Avatar name={c.name} size={36} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{c.name}</span>
                <span className="tnum font-display flex items-center gap-1 font-extrabold">
                  {inr(c.owed)} <ArrowRight size={14} className="text-[var(--dim)]" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Settings" className="card mt-4 p-5 sm:p-6">
        <SectionTitle icon={SettingsIcon}>Business profile</SectionTitle>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Business name (signs your reminders)">
            <input aria-label="Business name" value={businessName} onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Your business / your name" className={inputCls} />
          </Field>
          <Field label="Udyam number (optional)">
            <input aria-label="Udyam number" value={udyamNumber} onChange={(e) => setUdyamNumber(e.target.value)}
              placeholder="UDYAM-XX-00-0000000" className={inputCls} />
          </Field>
          <Field label="Reminder tone">
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--surface2)] p-1" role="group" aria-label="Reminder tone">
              {(["polite", "balanced", "firm"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={data.settings.tone === t}
                  onClick={() => setData((d) => ({ ...d, settings: { ...d.settings, tone: t } }))}
                  className={`press font-display rounded-xl py-2.5 text-sm font-bold capitalize ${
                    data.settings.tone === t ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"}`}>
                  {t}
                </button>
              ))}
            </div>
          </Field>
          <div className="flex items-end pb-1 text-sm text-[var(--dim)]">
            <p>Interest rate: <b className="tnum text-[var(--text)]">{data.settings.rate}%/year</b> — change it in the Calculator tab.</p>
          </div>
        </div>
        <button type="button"
          onClick={() => {
            setData((d) => ({ ...d, settings: { ...d.settings, businessName: businessName.trim(), udyamNumber: udyamNumber.trim() } }));
            setToast("Profile saved.");
          }}
          className="press font-display mt-5 rounded-2xl bg-[#0b1f3a] px-6 py-3 text-sm font-bold text-white dark:bg-emerald-500 dark:text-[#06251a]">
          Save profile
        </button>
      </section>

      <section aria-label="Your data" className="card mt-4 p-5 sm:p-6">
        <SectionTitle icon={BadgeIndianRupee}>Your data — free &amp; private</SectionTitle>
        <p className="mt-2.5 flex items-start gap-2 text-sm leading-relaxed text-[var(--dim)]">
          <Lock size={15} className="mt-0.5 shrink-0 text-[var(--emerald)]" />
          Everything is stored only in this browser. No account, no bank login, no server copy.
          Export a backup before switching devices.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={exportBackup}
            className="press flex items-center gap-1.5 rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-extrabold">
            <Download size={15} /> Export all (JSON)
          </button>
          <button type="button" onClick={exportAllCSV}
            className="press flex items-center gap-1.5 rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-extrabold">
            <Download size={15} /> Export all (CSV)
          </button>
          <button type="button" onClick={() => importRef.current?.click()}
            className="press flex items-center gap-1.5 rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-extrabold">
            <Upload size={15} /> Import backup
          </button>
          <input ref={importRef} type="file" accept=".json,application/json" className="hidden"
            aria-label="Choose backup JSON to import"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ""; }} />
        </div>
        {!confirmDeleteAll ? (
          <button type="button" onClick={() => setConfirmDeleteAll(true)}
            className="press mt-4 flex items-center gap-1.5 rounded-2xl bg-red-500/10 px-4 py-2.5 text-sm font-extrabold text-[var(--red)]">
            <Trash2 size={15} /> Delete all my data
          </button>
        ) : (
          <div className="mt-4 rounded-2xl bg-red-500/10 p-4 text-sm">
            <p className="font-bold text-[var(--red)]">
              Permanently delete all {data.invoices.length} invoices, payments, promises and reminders from this browser?
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button"
                onClick={() => {
                  setData(() => emptyData());
                  setBusinessName(""); setUdyamNumber("");
                  setConfirmDeleteAll(false);
                  setToast("All data deleted. Your desk is empty again.");
                }}
                className="press rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white">Yes, delete everything</button>
              <button type="button" onClick={() => setConfirmDeleteAll(false)}
                className="press rounded-xl bg-[var(--surface)] px-4 py-2 font-bold">Cancel</button>
            </div>
          </div>
        )}
      </section>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-[var(--dim)]">
        <Sparkles size={13} className="text-[var(--emerald)]" />
        Payment Recovery Desk · 100% free forever · all features unlocked · no paywall
      </p>
    </div>
  );
}

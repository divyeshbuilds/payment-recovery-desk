import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
AlarmClock, ArrowRight, BadgeIndianRupee, Building2, Calculator, CalendarClock,
CheckCircle2, ChevronRight, ClipboardCopy, Download, FileSpreadsheet, FileText,
HandCoins, Inbox, Landmark, Mail, MessageCircle, Pencil, Phone, Plus, ReceiptText,
Scale, Settings as SettingsIcon, ShieldCheck, Sparkles, Trash2, TrendingDown,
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

function severity(od: number): { label: string; color: string } {
  if (od < 0) return { label: `Due in ${-od}d`, color: "var(--dim)" };
  if (od === 0) return { label: "Due today", color: "var(--amber)" };
  if (od <= 15) return { label: `${od}d overdue`, color: "var(--amber)" };
  if (od <= 45) return { label: `${od}d overdue`, color: "var(--red)" };
  return { label: `${od}d overdue · legal-ready`, color: "var(--red)" };
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[var(--dim)]">{hint}</span>}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--emerald)]";

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="rise max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--bg)] p-5 pb-12 sm:rounded-3xl sm:pb-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-[var(--surface2)] p-2 text-[var(--text)]">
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
    const t = setTimeout(() => setToast(""), 3400);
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

  // Today's chase list: stage date arrived & that stage not yet logged, or broken promise.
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

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-5xl px-4 pt-safe pb-28 sm:px-6">
        <div className="pt-4" />
        {tab === "desk" && (
          <Desk
            data={data} totalStuck={totalStuck} overdueAmt={overdueAmt}
            overdueCount={overdueNow.length} dueWeekAmt={dueThisWeek.reduce((s, i) => s + balanceFor(data, i), 0)}
            dueWeekCount={dueThisWeek.length} recoveredMonth={recoveredMonth}
            buckets={buckets} chaseList={chaseList} brokenCount={brokenPromises.length}
            onAdd={() => setInvoiceForm({})}
            onChase={(id) => setChaseFor({ invoiceId: id })}
            onOpen={(id) => setDetailId(id)}
            goCalc={() => setTab("calc")} goInvoices={() => setTab("invoices")}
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
        {tab === "calc" && <CalculatorView data={data} setData={setData} />}
        {tab === "more" && (
          <More data={data} setData={setData} setToast={setToast}
            onClient={(name) => setClientName(name)} />
        )}
      </main>

      {/* Bottom nav */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
        <div className="mx-auto grid max-w-5xl grid-cols-5">
          {([
            ["desk", "Desk", Wallet],
            ["invoices", "Invoices", ReceiptText],
            ["chase", "Chase", MessageCircle],
            ["calc", "Calculator", Calculator],
            ["more", "More", SettingsIcon],
          ] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${tab === key ? "text-[var(--emerald)]" : "text-[var(--dim)]"}`}>
              <Icon size={21} />
              {label}
              {key === "chase" && chaseList.length > 0 && (
                <span className="absolute top-1 right-[calc(50%-20px)] rounded-full bg-[var(--red)] px-1.5 text-[10px] font-bold text-white">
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
        <div role="status" className="rise fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-md rounded-2xl bg-[var(--ink)] px-4 py-3 text-center text-sm font-semibold text-[var(--bg)] shadow-xl">
          {toast}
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
  const sev = severity(od);
  const bal = balanceFor(data, inv);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-sm">
      <button type="button" onClick={() => onOpen(inv.id)} className="min-w-0 flex-1 text-left"
        aria-label={`Open invoice ${inv.invoiceNo || ""} for ${inv.client}`}>
        <span className="flex items-center gap-2">
          <span className="truncate font-display font-bold">{inv.client}</span>
          {inv.udyam && <span className="shrink-0 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[10px] font-bold text-[var(--dim)]">UDYAM</span>}
        </span>
        <span className="mt-0.5 block truncate text-xs text-[var(--dim)]">
          {inv.invoiceNo || "No invoice no."} · Due {fmtDate(dueDate(inv))} · {STATUS_LABEL[inv.status]}
        </span>
        <span className="mt-0.5 block text-xs font-bold" style={{ color: sev.color }}>{sev.label}</span>
      </button>
      <div className="shrink-0 text-right">
        <div className="tnum font-display text-base font-extrabold">{inr(bal)}</div>
        {paidFor(data, inv.id) > 0 && bal > 0 && (
          <div className="tnum text-[11px] text-[var(--dim)]">of {inr(inv.amount)}</div>
        )}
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
  goCalc: () => void; goInvoices: () => void;
}) {
  const { data } = props;
  const empty = data.invoices.length === 0;
  return (
    <div className="rise">
      <div className="overflow-hidden rounded-3xl bg-[#0b1f3a] p-5 text-white shadow-lg sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/60 uppercase">Total stuck with clients</p>
            <p className="tnum font-display mt-1 text-4xl font-extrabold sm:text-5xl">{inr(props.totalStuck)}</p>
            <p className="mt-2 max-w-sm text-sm text-white/70">
              See every rupee stuck, chase it professionally, and be legally ready on day 46.
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-300">
            <Sparkles size={13} /> 100% FREE
          </span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center sm:gap-3">
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="tnum font-display text-base font-extrabold text-red-300 sm:text-xl">{inr(props.overdueAmt)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/60">Overdue now · {props.overdueCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="tnum font-display text-base font-extrabold text-amber-300 sm:text-xl">{inr(props.dueWeekAmt)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/60">Due this week · {props.dueWeekCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="tnum font-display text-base font-extrabold text-emerald-300 sm:text-xl">{inr(props.recoveredMonth)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/60">Recovered this month</p>
          </div>
        </div>
        <button type="button" onClick={props.onAdd}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 font-display text-base font-bold text-white transition hover:bg-emerald-400">
          <Plus size={19} /> Add stuck invoice
        </button>
      </div>

      {empty ? (
        <div className="mt-6 rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <Inbox className="mx-auto text-[var(--dim)]" size={40} />
          <h2 className="font-display mt-3 text-lg font-bold">Your desk is empty — add your first stuck invoice</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--dim)]">
            No demo data, no bank login, no account. Your data stays private in this browser.
            Add an invoice and the desk will track its 45-day deadline, chase ladder and interest.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button type="button" onClick={props.onAdd} className="rounded-2xl bg-[var(--accent)] px-5 py-3 font-display font-bold text-[var(--on-accent)]">
              Add invoice
            </button>
            <button type="button" onClick={props.goInvoices} className="rounded-2xl bg-[var(--surface2)] px-5 py-3 font-display font-bold">
              Import from CSV
            </button>
            <button type="button" onClick={props.goCalc} className="rounded-2xl bg-[var(--surface2)] px-5 py-3 font-display font-bold">
              Interest calculator
            </button>
          </div>
          <div className="mx-auto mt-6 grid max-w-lg gap-2 text-left text-sm sm:grid-cols-3">
            {[
              [CalendarClock, "45-day clock", "Legal deadline per invoice"],
              [MessageCircle, "Chase ladder", "Polite → firm templates"],
              [Scale, "ODR-ready", "Evidence pack export"],
            ].map(([Icon, t, s]) => {
              const I = Icon as typeof CalendarClock;
              return (
                <div key={t as string} className="rounded-2xl bg-[var(--surface2)] p-3">
                  <I size={18} className="text-[var(--emerald)]" />
                  <p className="font-display mt-1 font-bold">{t as string}</p>
                  <p className="text-xs text-[var(--dim)]">{s as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Aging buckets" className="mt-6 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
            <h2 className="font-display flex items-center gap-2 font-bold"><TrendingDown size={18} className="text-[var(--emerald)]" /> How old is your stuck money?</h2>
            <div className="mt-3 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={props.buckets} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--dim)" }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip formatter={(v: number) => [inr(v), "Stuck"]} cursor={{ fill: "var(--surface2)" }} />
                  <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                    {props.buckets.map((b) => <Cell key={b.name} fill={b.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1 text-center">
              {props.buckets.map((b) => (
                <div key={b.name}>
                  <p className="tnum text-xs font-extrabold sm:text-sm">{inr(b.amount)}</p>
                  <p className="text-[10px] text-[var(--dim)]">{b.count} inv</p>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Today's chase list" className="mt-6">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              <AlarmClock size={19} className="text-[var(--amber)]" /> Today's chase list
              {props.brokenCount > 0 && (
                <span className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[11px] font-bold text-white">
                  {props.brokenCount} broken promise{props.brokenCount > 1 ? "s" : ""}
                </span>
              )}
            </h2>
            {props.chaseList.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
                <CheckCircle2 size={18} className="text-[var(--emerald)]" />
                Nothing to chase today. Every due reminder has been sent.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {props.chaseList.map(({ inv, broken }) => (
                  <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={props.onOpen}
                    right={
                      <button type="button" onClick={() => props.onChase(inv.id)}
                        aria-label={`Chase ${inv.client}${broken ? " (broken promise)" : ""}`}
                        className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-bold text-white">
                        <MessageCircle size={16} /> Chase
                      </button>
                    } />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-[var(--dim)]">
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

  return (
    <div className="rise">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold">Invoices</h1>
        <button type="button" onClick={props.onAdd}
          className="flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-2.5 font-display text-sm font-bold text-white">
          <Plus size={17} /> Add invoice
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-[var(--surface2)] p-1" role="tablist" aria-label="Invoices or clients">
        {(["invoices", "clients"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={props.view === v} onClick={() => props.setView(v)}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-bold capitalize ${props.view === v ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"}`}>
            {v === "invoices" ? <ReceiptText size={15} /> : <Users size={15} />} {v}
          </button>
        ))}
      </div>

      {props.view === "invoices" ? (
        <>
          <div className="mt-3 flex gap-2">
            <input aria-label="Search invoices" placeholder="Search client or invoice no."
              value={props.search} onChange={(e) => props.setSearch(e.target.value)} className={inputCls} />
            <select aria-label="Filter by status" value={props.statusFilter}
              onChange={(e) => props.setStatusFilter(e.target.value)}
              className="w-36 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 text-sm font-semibold">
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
              className="flex items-center gap-1.5 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold shadow-sm">
              <Upload size={15} /> Import CSV
            </button>
            <button type="button" onClick={() => download("invoice-import-template.csv", CSV_TEMPLATE, "text/csv")}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold shadow-sm">
              <FileSpreadsheet size={15} /> CSV template
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Choose CSV file to import"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = ""; }} />
          </div>

          {filtered.length === 0 ? (
            <p className="mt-6 rounded-3xl bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)] shadow-sm">
              {data.invoices.length === 0
                ? "No invoices yet. Add one manually or import a CSV — your desk starts empty, with no demo data."
                : "No invoices match this search/filter."}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {filtered.map((inv) => (
                <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={props.onOpen}
                  right={<ChevronRight size={18} className="shrink-0 text-[var(--dim)]" />} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 space-y-2">
          {clientStats(data).length === 0 && (
            <p className="rounded-3xl bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)] shadow-sm">
              No clients yet — they appear here once you add invoices.
            </p>
          )}
          {clientStats(data).map((c) => {
            const avgLate = c.lateDays.length ? Math.round(c.lateDays.reduce((s, n) => s + n, 0) / c.lateDays.length) : 0;
            const score = Math.max(0, 100 - avgLate - c.broken * 15);
            return (
              <button key={c.name} type="button" onClick={() => props.onClient(c.name)}
                aria-label={`Open client ${c.name}`}
                className="flex w-full items-center gap-3 rounded-2xl bg-[var(--surface)] p-4 text-left shadow-sm">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] font-display font-extrabold text-[var(--emerald)]">
                  {c.name.trim().slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-bold">{c.name}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {c.invoices.length} invoice{c.invoices.length > 1 ? "s" : ""} · avg {avgLate}d late
                    {c.broken > 0 && <span className="font-bold text-[var(--red)]"> · {c.broken} broken promise{c.broken > 1 ? "s" : ""}</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="tnum block font-display font-extrabold">{inr(c.owed)}</span>
                  <span className="text-[11px] font-bold" style={{ color: score >= 70 ? "var(--emerald)" : score >= 40 ? "var(--amber)" : "var(--red)" }}>
                    Score {score}/100
                  </span>
                </span>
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
    ...invs.map((i) => ({ date: i.invoiceDate, text: `Invoice ${i.invoiceNo || ""} raised · ${inr(i.amount)} · due ${fmtDate(dueDate(i))}` })),
    ...data.reminders.filter((r) => ids.has(r.invoiceId)).map((r) => ({ date: r.date, text: `Reminder sent (${r.stage}, ${r.channel})` })),
    ...data.promises.filter((p) => ids.has(p.invoiceId)).map((p) => ({
      date: p.promisedDate,
      text: `Promised ${inr(p.amount)} by ${fmtDate(p.promisedDate)} — ${promiseState(data, p)}`,
    })),
    ...data.payments.filter((p) => ids.has(p.invoiceId)).map((p) => ({ date: p.date, text: `Payment received · ${inr(p.amount)}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const avgLate = stats && stats.lateDays.length
    ? Math.round(stats.lateDays.reduce((s, n) => s + n, 0) / stats.lateDays.length) : 0;

  return (
    <Sheet title={name} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-sm">
          <p className="tnum font-display font-extrabold">{inr(stats?.owed ?? 0)}</p>
          <p className="text-[11px] text-[var(--dim)]">Total owed</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-sm">
          <p className="tnum font-display font-extrabold">{avgLate}d</p>
          <p className="text-[11px] text-[var(--dim)]">Avg days late</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-sm">
          <p className="tnum font-display font-extrabold" style={{ color: (stats?.broken ?? 0) > 0 ? "var(--red)" : undefined }}>
            {stats?.broken ?? 0}
          </p>
          <p className="text-[11px] text-[var(--dim)]">Broken promises</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">Payment score is calculated only from your own records in this app.</p>
      <h3 className="font-display mt-5 font-bold">Invoices</h3>
      <div className="mt-2 space-y-2">
        {invs.map((inv) => <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen} />)}
      </div>
      <h3 className="font-display mt-5 font-bold">Timeline</h3>
      {timeline.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nothing yet.</p> : (
        <ol className="mt-2 space-y-2">
          {timeline.map((t, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="tnum w-24 shrink-0 text-xs font-semibold text-[var(--dim)]">{fmtDate(t.date)}</span>
              <span>{t.text}</span>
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
    <Sheet title={initial ? "Edit invoice" : "Add stuck invoice"} onClose={onClose}>
      <div className="space-y-3.5">
        <Field label="Client name *">
          <input aria-label="Client name" value={client} onChange={(e) => setClient(e.target.value)}
            placeholder="Who owes you?" className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹) *">
            <input aria-label="Amount in rupees" inputMode="decimal" value={amount}
              onChange={(e) => setAmount(e.target.value)} placeholder="50000" className={inputCls} />
          </Field>
          <Field label="Invoice no.">
            <input aria-label="Invoice number" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="INV-001" className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Invoice date">
            <input aria-label="Invoice date" type="date" value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Acceptance / delivery date" hint="The 45-day clock starts here.">
            <input aria-label="Acceptance or delivery date" type="date" value={acceptanceDate}
              onChange={(e) => setAcceptanceDate(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Agreed payment days (max 45)" hint={previewDue ? `Due date: ${fmtDate(previewDue)}` : undefined}>
            <input aria-label="Agreed payment days, maximum 45" inputMode="numeric" value={agreedDays}
              onChange={(e) => setAgreedDays(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Status">
            <select aria-label="Invoice status" value={status} onChange={(e) => setStatus(e.target.value as InvoiceStatus)} className={inputCls}>
              {(Object.keys(STATUS_LABEL) as InvoiceStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          </Field>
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
        <label className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-sm">
          <input type="checkbox" checked={udyam} onChange={(e) => setUdyam(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-emerald-600" aria-label="Udyam registered MSME" />
          <span className="text-sm">
            <span className="font-bold">Udyam-registered (MSME)</span>
            <span className="block text-xs text-[var(--dim)]">Covered by the 45-day rule + interest + ODR filing.</span>
          </span>
        </label>
        <Field label="Notes">
          <textarea aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Work delivered, PO number, anything useful…" rows={2} className={inputCls} />
        </Field>
        {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm font-semibold text-[var(--red)]">{error}</p>}
        <button type="button" onClick={submit}
          className="w-full rounded-2xl bg-emerald-500 py-3.5 font-display text-base font-bold text-white">
          {initial ? "Save changes" : "Add to my desk"}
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
  const od = overdueDays(inv);
  const { interest, total } = interestOwed(bal, dueDate(inv), data.settings.rate);
  const promises = data.promises.filter((p) => p.invoiceId === inv.id);
  const payments = data.payments.filter((p) => p.invoiceId === inv.id);
  const reminders = data.reminders.filter((r) => r.invoiceId === inv.id);

  const recordPayment = () => {
    const amt = Number(payAmt);
    if (!amt || amt <= 0) { setToast("Enter a payment amount greater than ₹0."); return; }
    setData((d) => {
      const payments2 = [{ id: uid(), invoiceId: inv.id, amount: amt, date: payDate, note: "" }, ...d.payments];
      const paid = payments2.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + p.amount, 0);
      const status: InvoiceStatus = paid >= inv.amount ? "paid" : "part-paid";
      return {
        ...d, payments: payments2,
        invoices: d.invoices.map((i) => (i.id === inv.id ? { ...i, status } : i)),
      };
    });
    setPayAmt("");
    setToast(`Payment of ${inr(amt)} recorded. ${amt >= bal ? "Invoice fully recovered!" : ""}`);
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
    <Sheet title={`${inv.client} · ${inv.invoiceNo || "Invoice"}`} onClose={onClose}>
      <div className="rounded-3xl bg-[#0b1f3a] p-5 text-white">
        <p className="text-xs font-bold tracking-widest text-white/60 uppercase">Balance stuck</p>
        <p className="tnum font-display text-4xl font-extrabold">{inr(bal)}</p>
        <p className="mt-1 text-sm text-white/70">
          of {inr(inv.amount)} · due {fmtDate(dueDate(inv))} · {severity(od).label}
        </p>
        {od > 0 && bal > 0 && (
          <p className="tnum mt-2 rounded-xl bg-white/10 px-3 py-2 text-sm">
            MSME interest so far ({data.settings.rate}%/yr): <b>{inrExact(interest)}</b> · total claim <b>{inrExact(total)}</b>
          </p>
        )}
        <p className="mt-2 text-xs text-white/60">
          Acceptance {fmtDate(inv.acceptanceDate)} · agreed {inv.agreedDays} days · day-46 legal-ready {fmtDate(legalDate(inv))}
          {inv.udyam ? " · Udyam MSME" : ""}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={onChase} className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-white">
          <MessageCircle size={16} /> Chase
        </button>
        <button type="button" onClick={onEdit} className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface)] py-3 text-sm font-bold shadow-sm">
          <Pencil size={16} /> Edit
        </button>
        <button type="button" onClick={() => setConfirmDelete(true)} className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface)] py-3 text-sm font-bold text-[var(--red)] shadow-sm">
          <Trash2 size={16} /> Delete
        </button>
      </div>
      {confirmDelete && (
        <div className="mt-3 rounded-2xl bg-red-500/10 p-4 text-sm">
          <p className="font-bold text-[var(--red)]">Delete this invoice and its payments, promises and reminders?</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onDelete} className="rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white">Yes, delete</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-xl bg-[var(--surface)] px-4 py-2 font-bold">Cancel</button>
          </div>
        </div>
      )}
      {(inv.phone || inv.email) && (
        <p className="mt-3 flex flex-wrap gap-3 text-sm text-[var(--dim)]">
          {inv.phone && <span className="flex items-center gap-1"><Phone size={14} /> {inv.phone}</span>}
          {inv.email && <span className="flex items-center gap-1"><Mail size={14} /> {inv.email}</span>}
        </p>
      )}
      {inv.notes && <p className="mt-2 rounded-2xl bg-[var(--surface)] p-3.5 text-sm shadow-sm">{inv.notes}</p>}

      <h3 className="font-display mt-6 flex items-center gap-2 font-bold"><HandCoins size={18} className="text-[var(--emerald)]" /> Record payment received</h3>
      <div className="mt-2 flex gap-2">
        <input aria-label="Payment amount in rupees" inputMode="decimal" value={payAmt}
          onChange={(e) => setPayAmt(e.target.value)} placeholder={bal ? String(bal) : "Amount"} className={inputCls} />
        <input aria-label="Payment date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)}
          className="w-40 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2" />
        <button type="button" aria-label="Save payment" onClick={recordPayment} className="shrink-0 rounded-xl bg-[var(--accent)] px-4 font-display text-sm font-bold text-[var(--on-accent)]">
          Save
        </button>
      </div>
      {payments.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {payments.map((p) => (
            <li key={p.id} className="tnum flex justify-between rounded-xl bg-[var(--surface)] px-3 py-2 shadow-sm">
              <span>{fmtDate(p.date)}</span><b className="text-[var(--emerald)]">+ {inr(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}

      <h3 className="font-display mt-6 flex items-center gap-2 font-bold"><CalendarClock size={18} className="text-[var(--amber)]" /> Promise to pay</h3>
      <div className="mt-2 flex gap-2">
        <input aria-label="Promised amount in rupees" inputMode="decimal" value={promiseAmt}
          onChange={(e) => setPromiseAmt(e.target.value)} placeholder={bal ? String(bal) : "Amount"} className={inputCls} />
        <input aria-label="Promised date" type="date" value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)}
          className="w-40 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2" />
        <button type="button" aria-label="Save promise" onClick={addPromise} className="shrink-0 rounded-xl bg-[var(--accent)] px-4 font-display text-sm font-bold text-[var(--on-accent)]">
          Save
        </button>
      </div>
      {promises.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {promises.map((p) => {
            const st = promiseState(data, p);
            return (
              <li key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--surface)] px-3 py-2 shadow-sm">
                <span className="tnum">{inr(p.amount)} by {fmtDate(p.promisedDate)}</span>
                <span className="text-xs font-extrabold uppercase" style={{
                  color: st === "broken" ? "var(--red)" : st === "kept" ? "var(--emerald)" : "var(--amber)",
                }}>{st === "due-today" ? "Due today" : st}</span>
              </li>
            );
          })}
        </ul>
      )}

      {reminders.length > 0 && (
        <>
          <h3 className="font-display mt-6 font-bold">Reminder log</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {reminders.map((r) => (
              <li key={r.id} className="rounded-xl bg-[var(--surface)] px-3 py-2 shadow-sm">
                {fmtDate(r.date)} · {CHASE_STAGES.find((s) => s.key === r.stage)?.label ?? r.stage} · via {r.channel}
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

// ---------------- Chase ladder & promise tracker ----------------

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
      <h1 className="font-display text-2xl font-extrabold">Chase desk</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Polite first, firm later — you approve every message. Nothing is ever auto-sent.
      </p>

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" aria-label="Chase ladder stages">
        {CHASE_STAGES.map((s) => (
          <span key={s.key} className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[11px] font-bold shadow-sm">
            {s.label}
          </span>
        ))}
      </div>

      <h2 className="font-display mt-5 flex items-center gap-2 text-lg font-bold">
        <AlarmClock size={18} className="text-[var(--amber)]" /> Chase today ({chaseList.length})
      </h2>
      {chaseList.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 rounded-2xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
          <CheckCircle2 size={18} className="text-[var(--emerald)]" /> All caught up — no reminders due today.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {chaseList.map(({ inv, broken }) => (
            <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen}
              right={
                <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client}`}
                  className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-bold text-white">
                  <MessageCircle size={16} /> {broken ? "Broken!" : "Chase"}
                </button>
              } />
          ))}
        </div>
      )}

      <h2 className="font-display mt-7 flex items-center gap-2 text-lg font-bold">
        <CalendarClock size={18} className="text-[var(--amber)]" /> Promise tracker
      </h2>
      {promises.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
          No promises recorded yet. When a client says “paying Friday”, open their invoice and save the promise — broken ones get flagged here automatically.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {promises.map((p) => {
            const inv = data.invoices.find((i) => i.id === p.invoiceId);
            if (!inv) return null;
            const st = promiseState(data, p, today);
            return (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-sm">
                <button type="button" onClick={() => onOpen(inv.id)} className="min-w-0 flex-1 text-left"
                  aria-label={`Open invoice for ${inv.client}`}>
                  <span className="block truncate font-display font-bold">{inv.client}</span>
                  <span className="tnum block text-xs text-[var(--dim)]">
                    Promised {inr(p.amount)} by {fmtDate(p.promisedDate)}
                  </span>
                </button>
                <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase"
                  style={{
                    color: st === "broken" ? "#fff" : st === "kept" ? "var(--emerald)" : "var(--amber)",
                    background: st === "broken" ? "var(--red)" : "var(--surface2)",
                  }}>
                  {st === "due-today" ? "Due today" : st}
                </span>
                {st === "broken" && (
                  <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client} about broken promise`}
                    className="shrink-0 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-bold text-white">Chase</button>
                )}
                <button type="button" aria-label="Delete promise"
                  onClick={() => {
                    setData((d) => ({ ...d, promises: d.promises.filter((x) => x.id !== p.id) }));
                    setToast("Promise removed.");
                  }}
                  className="shrink-0 rounded-xl bg-[var(--surface2)] p-2.5 text-[var(--dim)]">
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <h2 className="font-display mt-7 text-lg font-bold">All open invoices</h2>
      {openInvs.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
          No open invoices. Add one from the Desk and its chase ladder appears here.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {openInvs.map((inv) => (
            <InvoiceRow key={inv.id} data={data} inv={inv} onOpen={onOpen}
              right={
                <button type="button" onClick={() => onChase(inv.id)} aria-label={`Chase ${inv.client}`}
                  className="shrink-0 rounded-xl bg-[var(--surface2)] px-3 py-2.5 text-sm font-bold">
                  {currentStage(inv, today).toneLabel}
                </button>
              } />
          ))}
        </div>
      )}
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
    <Sheet title={`Chase ${inv.client}`} onClose={onClose}>
      <p className="tnum text-sm text-[var(--dim)]">
        {inr(balanceFor(data, inv))} stuck · due {fmtDate(dueDate(inv))} · {severity(overdueDays(inv)).label}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Reminder stage">
        {CHASE_STAGES.map((s) => (
          <button key={s.key} type="button" onClick={() => pickStage(s.key)} aria-pressed={stageKey === s.key}
            className={`rounded-full px-3 py-2 text-xs font-bold ${stageKey === s.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] shadow-sm"}`}>
            {s.label} · {fmtDate(stageDate(inv, s))}
          </button>
        ))}
      </div>
      <Field label="Message (edit before sending)">
        <textarea aria-label="Reminder message" value={text} onChange={(e) => setText(e.target.value)}
          rows={7} className={`${inputCls} mt-3 leading-relaxed`} />
      </Field>
      <div className="mt-3">
        <Field label="Client WhatsApp number">
          <input aria-label="Client WhatsApp number" inputMode="tel" value={phone}
            onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" className={inputCls} />
        </Field>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={sendWhatsApp}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-white">
          <MessageCircle size={16} /> WhatsApp
        </button>
        <button type="button" onClick={sendEmail}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface)] py-3 text-sm font-bold shadow-sm">
          <Mail size={16} /> Email
        </button>
        <button type="button" onClick={() => void copyText()}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface)] py-3 text-sm font-bold shadow-sm">
          <ClipboardCopy size={16} /> Copy
        </button>
      </div>
      <p className="mt-3 text-xs text-[var(--dim)]">
        No auto-send: WhatsApp/email opens with your approved text, and you press send yourself.
      </p>
    </Sheet>
  );
}

// ---------------- MSME interest calculator ----------------

function CalculatorView({ data, setData }: {
  data: DeskData; setData: (fn: (d: DeskData) => DeskData) => void;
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

  return (
    <div className="rise">
      <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold">
        <Scale className="text-[var(--emerald)]" /> MSME interest calculator
      </h1>
      <p className="mt-1 max-w-xl text-sm text-[var(--dim)]">
        Micro/small suppliers must be paid within the agreed period, maximum 45 days from
        acceptance. After that, compound interest applies at 3× the RBI Bank Rate.
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-3.5 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
          <Field label="Principal stuck (₹)">
            <input aria-label="Principal amount in rupees" inputMode="decimal" value={principal}
              onChange={(e) => setPrincipal(e.target.value)} placeholder="100000" className={inputCls} />
          </Field>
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
                onChange={(e) => setRate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Calculate as of">
              <input aria-label="Calculate interest as of date" type="date" value={asOf}
                onChange={(e) => setAsOf(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <button type="button"
            onClick={() => setData((d) => ({ ...d, settings: { ...d.settings, rate: r || d.settings.rate } }))}
            className="rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-bold">
            Save {rate}% as my default rate
          </button>
        </div>

        <div className="rounded-3xl bg-[#0b1f3a] p-5 text-white shadow-lg sm:p-6">
          <p className="text-xs font-bold tracking-widest text-white/60 uppercase">Total claim today</p>
          <p className="tnum font-display mt-1 text-4xl font-extrabold">{p > 0 ? inrExact(total) : "₹0"}</p>
          <dl className="tnum mt-5 space-y-2.5 text-sm">
            <div className="flex justify-between border-b border-white/10 pb-2"><dt className="text-white/60">Principal</dt><dd className="font-bold">{inrExact(p)}</dd></div>
            <div className="flex justify-between border-b border-white/10 pb-2"><dt className="text-white/60">Interest owed ({r}%/yr, compound monthly)</dt><dd className="font-bold text-amber-300">{inrExact(interest)}</dd></div>
            <div className="flex justify-between border-b border-white/10 pb-2"><dt className="text-white/60">Due date</dt><dd className="font-bold">{fmtDate(due)}</dd></div>
            <div className="flex justify-between border-b border-white/10 pb-2"><dt className="text-white/60">Days overdue</dt><dd className="font-bold">{od}</dd></div>
            <div className="flex justify-between"><dt className="text-white/60">Day-46 legal-ready date</dt><dd className="font-bold text-emerald-300">{fmtDate(legal)}</dd></div>
          </dl>
          {p === 0 && <p className="mt-4 text-sm text-white/60">Enter the stuck amount to see interest owed and your total claim.</p>}
        </div>
      </div>

      <p className="mt-5 rounded-2xl bg-[var(--surface)] p-4 text-xs leading-relaxed text-[var(--dim)] shadow-sm">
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
      setToast(`Backup restored: ${parsed.invoices.length} invoices.`);
    } catch {
      setToast("That file is not a valid Payment Recovery Desk backup.");
    }
  };

  return (
    <div className="rise">
      <h1 className="font-display text-2xl font-extrabold">More</h1>

      <section aria-label="Evidence pack" className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <Landmark size={19} className="text-[var(--emerald)]" /> Evidence pack &amp; ODR filing
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          One pack with invoices, acceptance dates, reminder log, promises and the interest
          sheet — ready for the MSME ODR portal. You file it yourself; nothing is auto-filed.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { void downloadEvidencePDF(data).then(() => setToast("Evidence pack PDF downloaded.")); }}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-white">
            <FileText size={16} /> Download PDF
          </button>
          <button type="button" onClick={exportAllCSV}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface2)] py-3 text-sm font-bold">
            <FileSpreadsheet size={16} /> Download CSV
          </button>
        </div>
        <h3 className="font-display mt-5 font-bold">ODR filing checklist</h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>Keep ready: invoice copies, delivery/acceptance proof, PO or agreement, Udyam certificate.</li>
          <li>Open <a href="https://odr.msme.gov.in" target="_blank" rel="noopener noreferrer" className="font-bold text-[var(--emerald)] underline">odr.msme.gov.in</a> and register/login with your Udyam details.</li>
          <li>File the delayed-payment application against the buyer with invoice + interest details from this pack.</li>
          <li>Upload evidence and track notices on the portal; respond on time.</li>
        </ol>
        <p className="mt-3 text-xs text-[var(--dim)]">{RATE_SOURCE}</p>
      </section>

      {clients.length > 0 && (
        <section aria-label="Clients" className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold">
            <Building2 size={19} className="text-[var(--emerald)]" /> Clients by money owed
          </h2>
          <div className="mt-3 space-y-1">
            {clients.slice(0, 8).map((c) => (
              <button key={c.name} type="button" onClick={() => onClient(c.name)} aria-label={`Open client ${c.name}`}
                className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm hover:bg-[var(--surface2)]">
                <span className="truncate font-semibold">{c.name}</span>
                <span className="tnum flex items-center gap-1 font-display font-extrabold">
                  {inr(c.owed)} <ArrowRight size={14} className="text-[var(--dim)]" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Settings" className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <SettingsIcon size={19} className="text-[var(--emerald)]" /> Business profile
        </h2>
        <div className="mt-3 space-y-3.5">
          <Field label="Business name (signs your reminders)">
            <input aria-label="Business name" value={businessName} onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Your business / your name" className={inputCls} />
          </Field>
          <Field label="Udyam number (optional)">
            <input aria-label="Udyam number" value={udyamNumber} onChange={(e) => setUdyamNumber(e.target.value)}
              placeholder="UDYAM-XX-00-0000000" className={inputCls} />
          </Field>
          <Field label="Reminder tone">
            <select aria-label="Reminder tone" value={data.settings.tone}
              onChange={(e) => setData((d) => ({ ...d, settings: { ...d.settings, tone: e.target.value as DeskData["settings"]["tone"] } }))}
              className={inputCls}>
              <option value="polite">Polite</option>
              <option value="balanced">Balanced (recommended)</option>
              <option value="firm">Firm</option>
            </select>
          </Field>
          <p className="text-xs text-[var(--dim)]">
            Interest rate: <b className="tnum">{data.settings.rate}%/year</b> — change it in the Calculator tab.
          </p>
          <button type="button"
            onClick={() => {
              setData((d) => ({ ...d, settings: { ...d.settings, businessName: businessName.trim(), udyamNumber: udyamNumber.trim() } }));
              setToast("Profile saved.");
            }}
            className="rounded-2xl bg-[var(--accent)] px-5 py-3 font-display text-sm font-bold text-[var(--on-accent)]">
            Save profile
          </button>
        </div>
      </section>

      <section aria-label="Your data" className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <BadgeIndianRupee size={19} className="text-[var(--emerald)]" /> Your data — free &amp; private
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Everything is stored only in this browser. No account, no bank login, no server copy.
          Export a backup before switching devices.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={exportBackup}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-bold">
            <Download size={15} /> Export all (JSON)
          </button>
          <button type="button" onClick={exportAllCSV}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-bold">
            <Download size={15} /> Export all (CSV)
          </button>
          <button type="button" onClick={() => importRef.current?.click()}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-bold">
            <Upload size={15} /> Import backup
          </button>
          <input ref={importRef} type="file" accept=".json,application/json" className="hidden"
            aria-label="Choose backup JSON to import"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ""; }} />
        </div>
        {!confirmDeleteAll ? (
          <button type="button" onClick={() => setConfirmDeleteAll(true)}
            className="mt-4 flex items-center gap-1.5 rounded-xl bg-red-500/10 px-4 py-2.5 text-sm font-bold text-[var(--red)]">
            <Trash2 size={15} /> Delete all my data
          </button>
        ) : (
          <div className="mt-4 rounded-2xl bg-red-500/10 p-4 text-sm">
            <p className="font-bold text-[var(--red)]">
              Permanently delete all {data.invoices.length} invoices, payments, promises and reminders from this browser?
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button"
                onClick={() => { setData(() => emptyData()); setConfirmDeleteAll(false); setToast("All data deleted. Your desk is empty again."); }}
                className="rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white">Yes, delete everything</button>
              <button type="button" onClick={() => setConfirmDeleteAll(false)}
                className="rounded-xl bg-[var(--surface)] px-4 py-2 font-bold">Cancel</button>
            </div>
          </div>
        )}
      </section>

      <p className="mt-5 text-center text-xs text-[var(--dim)]">
        Payment Recovery Desk · 100% free forever · all features unlocked · no paywall
      </p>
    </div>
  );
}

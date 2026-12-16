import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  Circle,
  HandCoins,
  Home,
  Package,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Truck,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bot,
  Download,
  History,
  Lock,
  LockOpen,
  Plus,
  Search,
  Trash2,
  Undo2,
  User,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  AiNote,
  Amount,
  Badge,
  Confirm,
  DataTable,
  Drawer,
  Note,
  PageHeader,
  Panel,
  Problem,
  Tabs,
  Term,
  report,
} from "@/components/nexus/kit";
import {
  ACCOUNT,
  accountName,
  balanceSheet,
  CASHBOOK_CATEGORIES,
  COA,
  profitAndLoss,
  trialBalance,
  validateLines,
  type JournalEntry,
  type JournalLine,
  type PeriodStatus,
} from "@/lib/nexus/ledger";
import { fmt, fromMajor } from "@/lib/nexus/money";
import { CUR, ENTITY, TODAY } from "@/lib/nexus/seed";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/accounting")({
  head: () => ({ meta: [{ title: "Accounting — NEXUS ERP" }] }),
  component: Accounting,
});

type Tab = "statements" | "journal" | "tb" | "periods" | "new" | "cashbook";
const PERIODS = [
  { id: "2026-12", label: "December 2026 (to date)" },
  { id: "2026-11", label: "November 2026" },
  { id: "2026-10", label: "October 2026" },
];
const g = (n: number) => fmt(n, CUR);

function Accounting() {
  const [tab, setTab] = useState<Tab>("statements");
  const [drill, setDrill] = useState<{ account: string; from: string; to: string } | null>(null);
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const { state } = useNexus();
  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="AC"
        eyebrow="Accounting & Finance · system of record"
        title="Accounting"
        description="One posting updates every report. Entries are never edited: corrections are reversals, and closed months are locked."
        actions={
          <button
            onClick={() => {
              const rows = [
                ["Number", "Date", "Memo", "Account", "Debit", "Credit", "Actor", "Rule"],
                ...state.ledger.entries.flatMap((e) =>
                  e.lines.map((l) => [
                    e.number,
                    e.date,
                    e.memo,
                    l.account,
                    (l.debit / 100).toFixed(2),
                    (l.credit / 100).toFixed(2),
                    e.actor.name,
                    e.ruleVersion,
                  ]),
                ),
              ];
              const blob = new Blob(
                [
                  rows
                    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
                    .join("\n"),
                ],
                { type: "text/csv" },
              );
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "jaelux-general-ledger.csv";
              a.click();
            }}
            className="inline-flex h-10 items-center gap-2 border border-border px-3 text-xs hover:border-primary"
          >
            <Download className="h-4 w-4" />
            Export ledger (CSV)
          </button>
        }
      />
      <Tabs
        label="Accounting views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "statements", label: "Statements" },
          { id: "journal", label: "Journal", count: state.ledger.entries.length },
          { id: "tb", label: "Trial balance" },
          { id: "periods", label: "Periods" },
          { id: "new", label: "New journal" },
          { id: "cashbook", label: "Cash book (simple)" },
        ]}
      />
      {tab === "statements" && <Statements onDrill={setDrill} />}
      {tab === "journal" && <Journal onOpen={setEntry} />}
      {tab === "tb" && <TrialBalanceView onDrill={setDrill} />}
      {tab === "periods" && <Periods />}
      {tab === "new" && <NewJournal onPosted={() => setTab("journal")} />}
      {tab === "cashbook" && <CashBook />}
      {drill && <DrillDown {...drill} onClose={() => setDrill(null)} onOpen={(e) => setEntry(e)} />}
      {entry && (
        <EntryDrawer
          entry={state.ledger.entries.find((e) => e.id === entry.id) ?? entry}
          onClose={() => setEntry(null)}
          onOpen={setEntry}
        />
      )}
    </div>
  );
}

function Statements({
  onDrill,
}: {
  onDrill: (d: { account: string; from: string; to: string }) => void;
}) {
  const { state } = useNexus();
  const [period, setPeriod] = useState("2026-12");
  const [knownAt, setKnownAt] = useState("");
  const from = `${period}-01`;
  const to = `${period}-31`;
  const entries = useMemo(
    () =>
      state.ledger.entries.filter(
        (e) => e.entity === ENTITY && (!knownAt || e.postedAt <= `${knownAt}T23:59:59Z`),
      ),
    [state.ledger.entries, knownAt],
  );
  const pl = useMemo(() => profitAndLoss(entries, from, to), [entries, from, to]);
  const prevPeriod = period === "2026-12" ? "2026-11" : period === "2026-11" ? "2026-10" : null;
  const prev = useMemo(
    () => (prevPeriod ? profitAndLoss(entries, `${prevPeriod}-01`, `${prevPeriod}-31`) : null),
    [entries, prevPeriod],
  );
  const bs = useMemo(
    () => balanceSheet(entries, period === "2026-12" ? TODAY : to),
    [entries, period, to],
  );
  const pct = (a: number, b: number) =>
    b ? `${(((a - b) / Math.abs(b)) * 100).toFixed(0)}%` : "—";

  const PLRow = ({
    code,
    name,
    value,
    pv,
  }: {
    code?: string;
    name: string;
    value: number;
    pv?: number | undefined;
  }) => (
    <tr className="border-b border-border/50 hover:bg-secondary/40">
      <td className="py-1.5 pr-2">
        {code ? (
          <button
            onClick={() => onDrill({ account: code, from, to })}
            className="text-left hover:text-primary hover:underline"
          >
            {code} · {name}
          </button>
        ) : (
          name
        )}
      </td>
      <td className="py-1.5 text-right font-mono tabular-nums">{g(value)}</td>
      <td className="hidden py-1.5 text-right font-mono text-xs text-muted-foreground tabular-nums sm:table-cell">
        {pv !== undefined ? g(pv) : ""}
      </td>
    </tr>
  );
  const Total = ({
    name,
    value,
    pv,
    strong,
  }: {
    name: string;
    value: number;
    pv?: number | undefined;
    strong?: boolean;
  }) => (
    <tr className={cn("border-b border-border", strong && "text-primary")}>
      <td className="py-2 font-semibold">{name}</td>
      <td className="py-2 text-right font-mono font-semibold tabular-nums">{g(value)}</td>
      <td className="hidden py-2 text-right font-mono text-xs tabular-nums sm:table-cell">
        {pv !== undefined ? (
          <>
            {g(pv)}{" "}
            <span className={value >= pv ? "text-success" : "text-destructive"}>
              ({pct(value, pv)})
            </span>
          </>
        ) : (
          ""
        )}
      </td>
    </tr>
  );

  const variance = prev
    ? [
        pl.revenue > prev.revenue
          ? `Revenue is ${pct(pl.revenue, prev.revenue)} higher than ${prevPeriod}, driven by festive demand at Osu.`
          : `Revenue is ${pct(pl.revenue, prev.revenue)} versus ${prevPeriod}${period === "2026-12" ? " because December is only half complete" : ""}.`,
        `Gross margin is ${pl.revenue ? ((pl.grossProfit / pl.revenue) * 100).toFixed(1) : 0}% against ${prev.revenue ? ((prev.grossProfit / prev.revenue) * 100).toFixed(1) : 0}% last month.`,
        period === "2026-12"
          ? "December salaries (about GHS 44,000) are not posted yet, so profit will fall when payroll is approved."
          : "",
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          <span className="label-mono">Period</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="mt-1 block h-10 border border-input bg-surface px-2 text-sm"
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label-mono flex items-center gap-1">
            <History className="h-3 w-3" />
            Reproduce as known on
          </span>
          <input
            type="date"
            value={knownAt}
            max={TODAY}
            onChange={(e) => setKnownAt(e.target.value)}
            className="mt-1 block h-10 border border-input bg-surface px-2 text-sm"
          />
        </label>
        {knownAt && (
          <Note>
            Showing the books exactly as they stood at the end of {knownAt}. Anything posted later
            is excluded, so a past report always reproduces (AC acceptance).
          </Note>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Profit and loss"
          subtitle={`${PERIODS.find((p) => p.id === period)?.label} · IFRS presentation · click any line to see its entries`}
          actions={
            variance.length > 0 && (
              <AiNote
                label="Explain"
                reason={
                  <ul className="list-disc space-y-1 pl-4">
                    {variance.map((v) => (
                      <li key={v}>{v}</li>
                    ))}
                  </ul>
                }
                sources={["4000–4199", "5000–5199", "6000–6999"]}
                compact
              />
            )
          }
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="label-mono pb-2">Line</th>
                <th className="label-mono pb-2 text-right">This period</th>
                <th className="label-mono hidden pb-2 text-right sm:table-cell">
                  {prevPeriod ?? ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {pl.income.map((r) => (
                <PLRow
                  key={r.account.code}
                  code={r.account.code}
                  name={r.account.name}
                  value={r.balance}
                  pv={prev?.income.find((x) => x.account.code === r.account.code)?.balance}
                />
              ))}
              <Total name="Revenue" value={pl.revenue} pv={prev?.revenue} />
              {pl.expense
                .filter((r) => r.account.ifrs === "Cost of sales")
                .map((r) => (
                  <PLRow
                    key={r.account.code}
                    code={r.account.code}
                    name={r.account.name}
                    value={r.balance}
                    pv={prev?.expense.find((x) => x.account.code === r.account.code)?.balance}
                  />
                ))}
              <Total name="Gross profit" value={pl.grossProfit} pv={prev?.grossProfit} />
              {pl.expense
                .filter((r) => r.account.ifrs !== "Cost of sales")
                .map((r) => (
                  <PLRow
                    key={r.account.code}
                    code={r.account.code}
                    name={r.account.name}
                    value={r.balance}
                    pv={prev?.expense.find((x) => x.account.code === r.account.code)?.balance}
                  />
                ))}
              <Total name="Operating profit" value={pl.netProfit} pv={prev?.netProfit} strong />
            </tbody>
          </table>
        </Panel>
        <Panel
          title="Balance sheet"
          subtitle={`As at ${period === "2026-12" ? TODAY : to}`}
          actions={
            <Badge tone={bs.balanced ? "success" : "destructive"}>
              {bs.balanced ? "Balances" : "Out of balance"}
            </Badge>
          }
        >
          {(["asset", "liability", "equity"] as const).map((t) => (
            <div key={t} className="mb-3">
              <p className="label-mono mb-1">
                {t === "asset" ? "Assets" : t === "liability" ? "Liabilities" : "Equity"}
              </p>
              <table className="w-full text-sm">
                <tbody>
                  {bs.rows
                    .filter((r) => r.account.type === t && r.balance !== 0)
                    .map((r) => (
                      <PLRow
                        key={r.account.code}
                        code={r.account.code}
                        name={r.account.name}
                        value={r.balance}
                      />
                    ))}
                  {t === "equity" && <PLRow name="Current-year earnings" value={bs.earnings} />}
                  <Total
                    name={`Total ${t === "asset" ? "assets" : t === "liability" ? "liabilities" : "equity"}`}
                    value={
                      t === "asset" ? bs.assets : t === "liability" ? bs.liabilities : bs.equity
                    }
                  />
                </tbody>
              </table>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Assets {g(bs.assets)} = liabilities {g(bs.liabilities)} + equity {g(bs.equity)}.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function Journal({ onOpen }: { onOpen: (e: JournalEntry) => void }) {
  const { state } = useNexus();
  const [q, setQ] = useState("");
  const [who, setWho] = useState<"all" | "agent" | "person" | "system">("all");
  const list = useMemo(
    () =>
      [...state.ledger.entries]
        .reverse()
        .filter(
          (e) =>
            (who === "all" || e.actor.kind === who) &&
            (!q || `${e.number} ${e.memo} ${e.source.ref}`.toLowerCase().includes(q.toLowerCase())),
        )
        .slice(0, 150),
    [state.ledger.entries, q, who],
  );
  return (
    <Panel
      bodyClass="p-0"
      title="Journal entries"
      subtitle="Newest first. Agent-posted entries are labelled and reversible."
    >
      <div className="flex flex-wrap gap-2 border-b border-border p-3">
        <label className="relative min-w-48 flex-1">
          <Search
            className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <span className="sr-only">Search entries</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search number, memo or source"
            className="h-10 w-full border border-input bg-surface pl-8 pr-2 text-sm"
          />
        </label>
        <select
          aria-label="Posted by"
          value={who}
          onChange={(e) => setWho(e.target.value as typeof who)}
          className="h-10 border border-input bg-surface px-2 text-sm"
        >
          <option value="all">Everyone</option>
          <option value="person">People</option>
          <option value="agent">Agents</option>
          <option value="system">System</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Entry", "Date", "Description", "Posted by", "Amount"].map((h, i) => (
                <th key={h} className={cn("label-mono px-3 py-2", i === 4 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((e) => (
              <tr
                key={e.id}
                onClick={() => onOpen(e)}
                className="cursor-pointer border-b border-border/50 hover:bg-secondary/40"
              >
                <td className="px-3 py-2">
                  <button
                    className="font-mono text-xs text-primary hover:underline"
                    onClick={() => onOpen(e)}
                  >
                    {e.number}
                  </button>
                  {e.reversalOf && <Badge tone="warning">reversal</Badge>}
                  {state.ledger.entries.some((x) => x.reversalOf === e.id) && (
                    <Badge tone="muted">reversed</Badge>
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{e.date}</td>
                <td className="max-w-md truncate px-3 py-2">{e.memo}</td>
                <td className="px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1">
                    {e.actor.kind === "agent" ? (
                      <Bot className="h-3 w-3 text-violet" />
                    ) : (
                      <User className="h-3 w-3" />
                    )}
                    {e.actor.name}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <Amount minor={e.lines.reduce((s, l) => s + l.debit, 0)} className="text-xs" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function EntryDrawer({
  entry: e,
  onClose,
  onOpen,
}: {
  entry: JournalEntry;
  onClose: () => void;
  onOpen: (e: JournalEntry) => void;
}) {
  const { state, dispatch } = useNexus();
  const [reason, setReason] = useState("");
  const reversedBy = state.ledger.entries.find((x) => x.reversalOf === e.id);
  const original = e.reversalOf
    ? state.ledger.entries.find((x) => x.id === e.reversalOf)
    : undefined;
  const audit = state.audit.find((a) => a.subject === e.number);
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={`${e.number} · ${e.memo}`}
      description={`Business date ${e.date} · recorded ${new Date(e.postedAt).toLocaleString("en-GH")}`}
      wide
    >
      <div className="space-y-4">
        <DataTable
          columns={["Account", "Memo", "Debit", "Credit"]}
          align={["left", "left", "right", "right"]}
          rows={[
            ...e.lines.map((l) => [
              `${l.account} · ${accountName(l.account)}`,
              <span className="text-xs text-muted-foreground">
                {l.memo ?? ""}
                {l.dims?.costCentre ? ` · ${l.dims.costCentre}` : ""}
              </span>,
              l.debit ? <Amount minor={l.debit} /> : "",
              l.credit ? <Amount minor={l.credit} /> : "",
            ]),
            [
              <b>Total</b>,
              "",
              <b>
                <Amount minor={e.lines.reduce((s, l) => s + l.debit, 0)} />
              </b>,
              <b>
                <Amount minor={e.lines.reduce((s, l) => s + l.credit, 0)} />
              </b>,
            ],
          ]}
        />
        <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Source</dt>
          <dd>
            {e.source.type} · <span className="font-mono">{e.source.ref}</span>
          </dd>
          <dt className="text-muted-foreground">Posted by</dt>
          <dd className="flex items-center gap-1">
            {e.actor.kind === "agent" && <Bot className="h-3.5 w-3.5 text-violet" />}
            {e.actor.name}
            {e.actor.delegatedBy ? ` on behalf of ${e.actor.delegatedBy}` : ""}
          </dd>
          <dt className="text-muted-foreground">Approved by</dt>
          <dd>
            {e.approvedBy
              ? e.approvedBy === "u_ea"
                ? "Emmanuel Asante"
                : e.approvedBy
              : "Within autonomy limit, no approval needed"}
          </dd>
          <dt className="text-muted-foreground">
            <Term explain="The version of the posting rule that turned the business event into these lines. Re-running it on the same event gives the same entry.">
              Rule version
            </Term>
          </dt>
          <dd className="font-mono text-xs">{e.ruleVersion}</dd>
          <dt className="text-muted-foreground">Idempotency key</dt>
          <dd className="break-all font-mono text-xs">{e.idempotencyKey}</dd>
          <dt className="text-muted-foreground">Audit hash</dt>
          <dd className="break-all font-mono text-xs">
            {audit ? `#${audit.seq} · ${audit.hash.slice(0, 32)}…` : "—"}
          </dd>
          <dt className="text-muted-foreground">Period</dt>
          <dd>
            {e.period} · {state.ledger.periods[e.period] ?? "open"}
          </dd>
        </dl>
        {original && (
          <Note>
            This entry reverses{" "}
            <button onClick={() => onOpen(original)} className="text-primary underline">
              {original.number}
            </button>
            . Reason: {e.reason}
          </Note>
        )}
        {reversedBy && (
          <Note tone="warning">
            Reversed by{" "}
            <button onClick={() => onOpen(reversedBy)} className="text-primary underline">
              {reversedBy.number}
            </button>{" "}
            ({reversedBy.reason}).
          </Note>
        )}
        {!reversedBy && !e.reversalOf && (
          <Confirm
            danger
            trigger={
              <button className="inline-flex h-11 items-center gap-2 border border-destructive px-3 font-mono text-xs uppercase tracking-widest text-destructive hover:bg-destructive/10">
                <Undo2 className="h-4 w-4" />
                Reverse entry
              </button>
            }
            title={`Reverse ${e.number}?`}
            summary="NEXUS never edits or deletes an entry. A mirror entry will be posted today, in the open period, that cancels this one exactly."
            consequences={[
              `A new entry debits what this one credited (${g(e.lines.reduce((s, l) => s + l.debit, 0))}).`,
              "The original stays visible in the journal and audit trail.",
              "Reports for the original period do not change if it is locked.",
            ]}
            confirmLabel="Post reversal"
            onConfirm={() => {
              if (!reason.trim()) {
                report({
                  ok: false,
                  error: {
                    code: "R",
                    what: "Add a reason.",
                    why: "Every correction is explained for the auditor.",
                    fix: "Type why this entry is wrong.",
                  },
                });
                return false;
              }
              return report(dispatch({ type: "reverse", entryId: e.id, reason }));
            }}
          >
            <label className="mt-4 block">
              <span className="label-mono">Reason</span>
              <input
                value={reason}
                onChange={(ev) => setReason(ev.target.value)}
                placeholder="e.g. posted to the wrong account"
                className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
              />
            </label>
          </Confirm>
        )}
      </div>
    </Drawer>
  );
}

function DrillDown({
  account,
  from,
  to,
  onClose,
  onOpen,
}: {
  account: string;
  from: string;
  to: string;
  onClose: () => void;
  onOpen: (e: JournalEntry) => void;
}) {
  const { state } = useNexus();
  const rows = state.ledger.entries.filter(
    (e) => e.date >= from && e.date <= to && e.lines.some((l) => l.account === account),
  );
  let running = 0;
  const acc = ACCOUNT.get(account);
  const debitNormal = acc?.type === "asset" || acc?.type === "expense";
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={`${account} · ${accountName(account)}`}
      description={`${from} to ${to} · ${rows.length} entries · IFRS: ${acc?.ifrs ?? ""}`}
      wide
    >
      <DataTable
        columns={["Date", "Entry", "Memo", "Amount", "Running"]}
        align={["left", "left", "left", "right", "right"]}
        rows={rows.map((e) => {
          const amt = e.lines
            .filter((l) => l.account === account)
            .reduce((s, l) => s + (debitNormal ? l.debit - l.credit : l.credit - l.debit), 0);
          running += amt;
          return [
            <span className="font-mono text-xs">{e.date}</span>,
            <button
              onClick={() => onOpen(e)}
              className="font-mono text-xs text-primary hover:underline"
            >
              {e.number}
            </button>,
            <span className="line-clamp-1 text-xs">{e.memo}</span>,
            <Amount minor={amt} signed className="text-xs" />,
            <Amount minor={running} className="text-xs" />,
          ];
        })}
      />
    </Drawer>
  );
}

function TrialBalanceView({
  onDrill,
}: {
  onDrill: (d: { account: string; from: string; to: string }) => void;
}) {
  const { state } = useNexus();
  const tb = useMemo(
    () => trialBalance(state.ledger.entries, { asOf: TODAY, entity: ENTITY }),
    [state.ledger.entries],
  );
  return (
    <Panel
      title="Trial balance"
      subtitle={`As at ${TODAY} · computed from ${state.ledger.entries.length} immutable entries`}
      actions={
        <Badge tone={tb.balanced ? "success" : "destructive"}>
          {tb.balanced ? "Debits = credits" : "Unbalanced"}
        </Badge>
      }
      bodyClass="overflow-x-auto"
    >
      <DataTable
        columns={["Account", "IFRS line", "Debit", "Credit"]}
        align={["left", "left", "right", "right"]}
        rows={[
          ...tb.rows.map((r) => [
            <button
              onClick={() => onDrill({ account: r.account.code, from: "2026-01-01", to: TODAY })}
              className="text-left hover:text-primary hover:underline"
            >
              {r.account.code} · {r.account.name}
            </button>,
            <span className="text-xs text-muted-foreground">{r.account.ifrs}</span>,
            r.debit > r.credit ? <Amount minor={r.debit - r.credit} /> : "",
            r.credit > r.debit ? <Amount minor={r.credit - r.debit} /> : "",
          ]),
          [
            <b>Totals</b>,
            "",
            <b>
              <Amount minor={tb.debit} />
            </b>,
            <b>
              <Amount minor={tb.credit} />
            </b>,
          ],
        ]}
      />
    </Panel>
  );
}

function Periods() {
  const { state, dispatch } = useNexus();
  const [reason, setReason] = useState("");
  const desc: Record<PeriodStatus, string> = {
    open: "Anyone with posting rights can post.",
    "soft-closed": "Only the controller's month-end adjustments.",
    locked: "Final. Nothing can be posted; corrections go to an open month.",
  };
  return (
    <Panel
      title="Accounting periods"
      subtitle="Lock months in order once reviewed. Unlocking needs a reason and is recorded."
    >
      <ul className="divide-y divide-border">
        {PERIODS.map((p) => {
          const st = state.ledger.periods[p.id] ?? "open";
          const count = state.ledger.entries.filter((e) => e.period === p.id).length;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              {st === "locked" ? (
                <Lock className="h-5 w-5 text-success" aria-hidden />
              ) : st === "soft-closed" ? (
                <Lock className="h-5 w-5 text-warning" aria-hidden />
              ) : (
                <LockOpen className="h-5 w-5 text-primary" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.label}</p>
                <p className="text-xs text-muted-foreground">
                  {count} entries · {desc[st]}
                </p>
              </div>
              <Badge
                tone={st === "locked" ? "success" : st === "soft-closed" ? "warning" : "primary"}
              >
                {st}
              </Badge>
              <div className="flex gap-1.5">
                {st === "open" && (
                  <button
                    onClick={() =>
                      report(dispatch({ type: "period", period: p.id, status: "soft-closed" }))
                    }
                    className="h-10 border border-border px-3 text-xs hover:border-warning"
                  >
                    Soft-close
                  </button>
                )}
                {st === "soft-closed" && (
                  <Confirm
                    trigger={
                      <button className="h-10 bg-primary px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-primary-foreground">
                        Lock
                      </button>
                    }
                    title={`Lock ${p.label}?`}
                    summary="Locking makes the month final for reporting and filing."
                    consequences={[
                      "No one, including agents, can post into this month.",
                      "Corrections will post to the next open month as reversals.",
                      "This is recorded and hashed into the audit anchor.",
                    ]}
                    confirmLabel="Lock month"
                    onConfirm={() =>
                      report(dispatch({ type: "period", period: p.id, status: "locked" }))
                    }
                  />
                )}
                {st === "locked" && (
                  <Confirm
                    danger
                    trigger={
                      <button className="h-10 border border-border px-3 text-xs hover:border-destructive">
                        Unlock…
                      </button>
                    }
                    title={`Unlock ${p.label}?`}
                    summary="Only do this if an auditor or the controller asks. The figures may already be filed."
                    consequences={[
                      "The month returns to soft-closed.",
                      "Your reason is recorded permanently.",
                    ]}
                    confirmLabel="Unlock"
                    onConfirm={() => {
                      const r = dispatch({
                        type: "period",
                        period: p.id,
                        status: "soft-closed",
                        reason,
                      });
                      setReason("");
                      return report(r);
                    }}
                  >
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason for unlocking"
                      className="mt-4 h-11 w-full border border-input bg-surface px-2 text-sm"
                    />
                  </Confirm>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const CB_ICONS: Record<string, LucideIcon> = {
  ShoppingBag,
  Wrench,
  HandCoins,
  PiggyBank,
  Package,
  Home,
  Zap,
  Truck,
  Users,
  Receipt,
  Building2,
};

type DraftLine = { account: string; debit: string; credit: string; memo: string };
function NewJournal({ onPosted }: { onPosted: () => void }) {
  const { dispatch } = useNexus();
  const [date, setDate] = useState(TODAY);
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { account: "6300", debit: "", credit: "", memo: "" },
    { account: "1000", debit: "", credit: "", memo: "" },
  ]);
  const toMinor = (s: string) => {
    try {
      return s.trim() ? fromMajor(s, CUR).minor : 0;
    } catch {
      return Number.NaN;
    }
  };
  const parsed: JournalLine[] = lines.map((l) => ({
    account: l.account,
    debit: toMinor(l.debit),
    credit: toMinor(l.credit),
    ...(l.memo ? { memo: l.memo } : {}),
  }));
  const dr = parsed.reduce((s, l) => s + (l.debit || 0), 0);
  const cr = parsed.reduce((s, l) => s + (l.credit || 0), 0);
  const error = dr + cr > 0 ? validateLines(parsed, CUR) : null;
  const up = (i: number, patch: Partial<DraftLine>) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const post = () => {
    const r = dispatch({
      type: "post",
      draft: {
        date,
        memo: memo || "Manual journal",
        lines: parsed,
        source: { type: "ManualJournal", ref: `MJ-${Date.now()}` },
        ruleVersion: "manual@1",
      },
    });
    if (report(r)) onPosted();
  };
  return (
    <Panel
      title="New journal entry"
      subtitle="The entry must balance before it can be posted. Use the cash book if you are not an accountant."
    >
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <label>
          <span className="label-mono">Business date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
          />
        </label>
        <label>
          <span className="label-mono">Description</span>
          <input
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="What happened, in plain words"
            className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
          />
        </label>
      </div>
      <div className="mt-4 space-y-2">
        {lines.map((l, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_auto] gap-2 border border-border p-2 sm:grid-cols-[2fr_1fr_1fr_1.5fr_auto]"
          >
            <select
              aria-label={`Line ${i + 1} account`}
              value={l.account}
              onChange={(e) => up(i, { account: e.target.value })}
              className="col-span-2 h-11 border border-input bg-surface px-2 text-sm sm:col-span-1"
            >
              {COA.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
            <input
              aria-label={`Line ${i + 1} debit`}
              inputMode="decimal"
              placeholder="Debit"
              value={l.debit}
              onChange={(e) =>
                up(i, { debit: e.target.value, credit: e.target.value ? "" : l.credit })
              }
              className="h-11 border border-input bg-surface px-2 text-right font-mono text-sm"
            />
            <input
              aria-label={`Line ${i + 1} credit`}
              inputMode="decimal"
              placeholder="Credit"
              value={l.credit}
              onChange={(e) =>
                up(i, { credit: e.target.value, debit: e.target.value ? "" : l.debit })
              }
              className="h-11 border border-input bg-surface px-2 text-right font-mono text-sm"
            />
            <input
              aria-label={`Line ${i + 1} memo`}
              placeholder="Line note"
              value={l.memo}
              onChange={(e) => up(i, { memo: e.target.value })}
              className="h-11 border border-input bg-surface px-2 text-sm"
            />
            <button
              disabled={lines.length <= 2}
              onClick={() => setLines(lines.filter((_, j) => j !== i))}
              className="grid h-11 w-11 place-items-center border border-border disabled:opacity-30"
              aria-label={`Remove line ${i + 1}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button
          onClick={() => setLines([...lines, { account: "6600", debit: "", credit: "", memo: "" }])}
          className="inline-flex h-10 items-center gap-1 border border-dashed border-border px-3 text-xs hover:border-primary"
        >
          <Plus className="h-4 w-4" />
          Add line
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
        <span>
          Debits <b className="font-mono">{g(dr)}</b> · Credits <b className="font-mono">{g(cr)}</b>{" "}
          {dr === cr && dr > 0 && <Badge tone="success">Balanced</Badge>}
        </span>
        <button
          disabled={!!error || dr === 0}
          onClick={post}
          className="h-11 bg-primary px-5 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-40"
        >
          Post entry
        </button>
      </div>
      {error && dr + cr > 0 && (
        <div className="mt-3">
          <Problem error={error} />
        </div>
      )}
    </Panel>
  );
}

/** Cash-book mode (AC-26): icon-led money in / money out; double entry is created underneath. */
function CashBook() {
  const { state, dispatch } = useNexus();
  const [dir, setDir] = useState<"in" | "out">("out");
  const [cat, setCat] = useState<string>("transport");
  const [amount, setAmount] = useState("");
  const [via, setVia] = useState<"cash" | "momo" | "bank">("cash");
  const [memo, setMemo] = useState("");
  const cats = CASHBOOK_CATEGORIES[dir];
  const chosen = cats.find((c) => c.id === cat) ?? cats[0]!;
  const recent = [...state.ledger.entries]
    .reverse()
    .filter((e) => e.source.type === "CashBook")
    .slice(0, 6);
  const save = () => {
    let minor = 0;
    try {
      minor = fromMajor(amount, CUR).minor;
    } catch {
      /* handled below */
    }
    if (minor <= 0) {
      report({
        ok: false,
        error: {
          code: "AMT",
          what: "Enter how much money.",
          why: "The amount is missing or not a number.",
          fix: "Type an amount like 120 or 120.50.",
        },
      });
      return;
    }
    if (
      report(
        dispatch({
          type: "cashbook",
          direction: dir,
          account: chosen.account,
          label: chosen.label,
          amount: minor,
          via,
          memo,
          date: TODAY,
        }),
      )
    ) {
      setAmount("");
      setMemo("");
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Panel
        title="Record money in or out"
        subtitle="No accounting knowledge needed. NEXUS writes the double entry for you."
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setDir("in");
              setCat("sales");
            }}
            aria-pressed={dir === "in"}
            className={cn(
              "flex min-h-16 items-center justify-center gap-2 border text-base font-semibold",
              dir === "in" ? "border-success bg-success/15 text-success" : "border-border",
            )}
          >
            <ArrowDownLeft className="h-6 w-6" />
            Money in
          </button>
          <button
            onClick={() => {
              setDir("out");
              setCat("transport");
            }}
            aria-pressed={dir === "out"}
            className={cn(
              "flex min-h-16 items-center justify-center gap-2 border text-base font-semibold",
              dir === "out" ? "border-warning bg-warning/15 text-warning" : "border-border",
            )}
          >
            <ArrowUpRight className="h-6 w-6" />
            Money out
          </button>
        </div>
        <p className="label-mono mb-2 mt-4">What was it for?</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {cats.map((c) => {
            const I = CB_ICONS[c.icon] ?? Circle;
            return (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                aria-pressed={chosen.id === c.id}
                className={cn(
                  "flex min-h-20 flex-col items-center justify-center gap-1.5 border p-2 text-center text-xs",
                  chosen.id === c.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border hover:border-primary",
                )}
              >
                <I className="h-6 w-6" aria-hidden />
                {c.label}
              </button>
            );
          })}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label>
            <span className="label-mono">How much (GHS)</span>
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="mt-1 h-14 w-full border border-input bg-surface px-3 font-mono text-2xl"
            />
          </label>
          <fieldset>
            <legend className="label-mono">Paid with</legend>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(["cash", "momo", "bank"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setVia(v)}
                  aria-pressed={via === v}
                  className={cn(
                    "h-14 border text-sm capitalize",
                    via === v ? "border-primary bg-primary/10 text-primary" : "border-border",
                  )}
                >
                  {v === "momo" ? "MoMo" : v}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <label className="mt-3 block">
          <span className="label-mono">Note (optional)</span>
          <input
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
          />
        </label>
        <button
          onClick={save}
          className="mt-4 h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground"
        >
          Save
        </button>
        <p className="mt-2 text-xs text-muted-foreground">
          Behind the scenes:{" "}
          {dir === "in"
            ? `debit ${accountName(via === "momo" ? "1030" : via === "bank" ? "1010" : "1000")}, credit ${accountName(chosen.account)}`
            : `debit ${accountName(chosen.account)}, credit ${accountName(via === "momo" ? "1030" : via === "bank" ? "1010" : "1000")}`}
          .
        </p>
      </Panel>
      <Panel title="Recent cash-book entries">
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet today.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {recent.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 border-b border-border/50 pb-2">
                <span className="min-w-0 truncate">{e.memo}</span>
                <Amount minor={e.lines[0]?.debit ?? 0} className="shrink-0 text-xs" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

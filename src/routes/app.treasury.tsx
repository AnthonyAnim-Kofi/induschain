import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Landmark,
  Link2,
  Smartphone,
  Wallet,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AiNote,
  Amount,
  Badge,
  ChartFrame,
  Note,
  PageHeader,
  Panel,
  Stat,
  Tabs,
  chartColors,
  report,
  tooltipStyle,
} from "@/components/nexus/kit";
import { addDays } from "@/lib/nexus/calendar";
import { fmt, money } from "@/lib/nexus/money";
import { PROVIDERS, STATE_COPY, route, type PayState } from "@/lib/nexus/payments";
import { reconcile } from "@/lib/nexus/reconcile";
import { CUR, TODAY } from "@/lib/nexus/seed";
import {
  cashPosition,
  dailySales,
  payrollEstimate,
  receivables,
  vatForPeriod,
} from "@/lib/nexus/selectors";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/treasury")({
  head: () => ({ meta: [{ title: "Treasury & payments — NEXUS ERP" }] }),
  component: Treasury,
});

const g = (n: number) => fmt(n, CUR);
type Tab = "cash" | "recon" | "payments";

function Treasury() {
  const { state } = useNexus();
  const [tab, setTab] = useState<Tab>("cash");
  const unmatched = state.statement.filter((l) => !state.reconciled[l.id]).length;
  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="TR · PF"
        eyebrow="Treasury, Banking & Mobile-Money Hub · Payment engine"
        title="Treasury & payments"
        description="Bank accounts and mobile-money wallets side by side, a 13-week cash forecast, and every statement line matched to the books."
      />
      <Tabs
        label="Treasury views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "cash", label: "Cash & forecast" },
          { id: "recon", label: "Reconciliation", count: unmatched },
          { id: "payments", label: "Payment routing" },
        ]}
      />
      {tab === "cash" && <CashForecast />}
      {tab === "recon" && <Recon />}
      {tab === "payments" && <Payments />}
    </div>
  );
}

function CashForecast() {
  const { state } = useNexus();
  const cash = useMemo(() => cashPosition(state), [state]);
  const days = useMemo(() => dailySales(state), [state]);
  const pay = payrollEstimate(state);
  const ar = receivables(state);
  const vat = vatForPeriod(state, "2026-11");
  const last28 = days.filter((d) => d.date > addDays(TODAY, -29));
  const weeklyIn = Math.round(last28.reduce((s, d) => s + d.gross, 0) / 4);
  const weeklySupplier = Math.round(
    state.ledger.entries
      .filter((e) => e.source.type === "SupplierPayment" && e.date > addDays(TODAY, -29))
      .reduce((s, e) => s + (e.lines[0]?.debit ?? 0), 0) / 4,
  );

  const weeks = Array.from({ length: 13 }, (_, i) => {
    const start = addDays(TODAY, i * 7);
    const end = addDays(start, 6);
    const within = (d: string) => d >= start && d <= end;
    const season = start <= "2026-12-31" ? 1.15 : start <= "2027-01-31" ? 0.82 : 1;
    const inflow =
      Math.round(weeklyIn * season) +
      ar.filter((r) => within(addDays(r.date, 21))).reduce((s, r) => s + r.amount, 0);
    const drivers: string[] = [];
    let out = Math.round(weeklySupplier * season);
    drivers.push(`Suppliers ${g(out)}`);
    for (const m of ["2026-12", "2027-01", "2027-02", "2027-03"]) {
      if (within(`${m}-23`)) {
        out += pay.net;
        drivers.push(`Salaries ${g(pay.net)}`);
      }
      if (within(`${m}-14`)) {
        out += pay.statutory;
        drivers.push(`PAYE & SSNIT ${g(pay.statutory)}`);
      }
      if (within(`${m}-01`)) {
        out += 850_000;
        drivers.push("Rent GHS 8,500");
      }
    }
    if (within("2026-12-31")) {
      out += Math.max(0, vat.net);
      drivers.push(`VAT return ${g(Math.max(0, vat.net))}`);
    }
    return { label: `W${i + 1}`, start, inflow, outflow: out, drivers };
  });
  let bal = cash.total;
  const series = weeks.map((w) => {
    bal += w.inflow - w.outflow;
    return {
      ...w,
      balance: bal,
      low: Math.round(bal - w.outflow * 0.25),
      high: Math.round(bal + w.inflow * 0.1),
    };
  });
  const minWeek = series.reduce((m, w) => (w.balance < m.balance ? w : m), series[0]!);
  const buffer = pay.net + pay.statutory;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Cash today"
          value={g(cash.total)}
          hint="all accounts and wallets"
          icon={<Wallet className="h-4 w-4" />}
        />
        <Stat
          label="Lowest point · 13 weeks"
          value={g(minWeek.balance)}
          hint={`week of ${minWeek.start}`}
          tone={minWeek.balance < buffer ? "warning" : "default"}
        />
        <Stat
          label="Customers owe"
          value={g(ar.reduce((s, r) => s + r.amount, 0))}
          hint={`${ar.length} invoices`}
        />
        <Stat label="Payroll buffer" value={g(buffer)} hint="net pay + statutory" />
      </div>
      <Panel
        title="Accounts and wallets"
        subtitle="Live ledger balances. Wallets are treated as bank accounts (TR-01)."
      >
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {cash.rows.map((r) => (
            <li key={r.account.code} className="flex items-center gap-3 border border-border p-3">
              {r.account.control === "wallet" ? (
                <Smartphone className="h-5 w-5 text-warning" />
              ) : r.account.control === "bank" ? (
                <Landmark className="h-5 w-5 text-primary" />
              ) : (
                <Building2 className="h-5 w-5 text-success" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{r.account.name}</span>
                <span className="text-xs text-muted-foreground">
                  {r.account.control === "wallet"
                    ? "Operator API · real time"
                    : r.account.control === "bank"
                      ? "Open banking · statement 06:00"
                      : "Counted at cash-up"}
                </span>
              </span>
              <Amount minor={r.balance} className="font-semibold" />
            </li>
          ))}
        </ul>
      </Panel>
      {minWeek.balance < buffer && (
        <Note tone="warning">
          <b>Cash dips in the week of {minWeek.start}.</b> To keep a payroll buffer, chase{" "}
          {ar[0]?.party ?? "open invoices"} ({g(ar[0]?.amount ?? 0)}) and move non-urgent supplier
          payments a week later (TR-05).
        </Note>
      )}
      <ChartFrame
        title="13-week cash forecast"
        summary={`Cash starts at ${g(cash.total)} and is forecast at ${g(series.at(-1)!.balance)} after 13 weeks. The lowest point is ${g(minWeek.balance)} in the week of ${minWeek.start}. January is slower after the festive peak.`}
        table={{
          columns: ["Week", "Starts", "In", "Out", "Closing", "Main payments"],
          rows: series.map((w) => [
            w.label,
            w.start,
            (w.inflow / 100).toFixed(0),
            (w.outflow / 100).toFixed(0),
            (w.balance / 100).toFixed(0),
            w.drivers.join("; "),
          ]),
        }}
        actions={
          <AiNote
            label="Forecast"
            confidence={0.82}
            reason={
              <>
                Built from the last 4 weeks of takings ({g(weeklyIn)}/week), supplier payment
                rhythm, open invoices (assumed paid 21 days after issue), and scheduled salaries,
                statutory remittances, rent and the November VAT return. Festive uplift +15% in
                December, −18% in January from last year's pattern.
              </>
            }
            sources={[
              "Daily takings",
              "Supplier payments",
              "Open invoices",
              "Payroll PR-2026-11",
              "Statutory calendar",
            ]}
            compact
          />
        }
      >
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={series.map((w) => ({
                ...w,
                inflow: w.inflow / 100,
                outflow: -w.outflow / 100,
                balance: w.balance / 100,
              }))}
              margin={{ left: 0, right: 8, top: 8 }}
            >
              <CartesianGrid stroke={chartColors.grid} strokeDasharray="2 4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: chartColors.muted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: chartColors.muted, fontSize: 11 }}
                width={52}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(v: number, n: string) => [
                  `GHS ${Math.abs(v).toLocaleString("en-GH", { maximumFractionDigits: 0 })}`,
                  n === "balance" ? "Closing cash" : n === "inflow" ? "Money in" : "Money out",
                ]}
              />
              <ReferenceLine
                y={buffer / 100}
                stroke={chartColors.warning}
                strokeDasharray="4 4"
                label={{
                  value: "payroll buffer",
                  fill: chartColors.warning,
                  fontSize: 10,
                  position: "insideTopRight",
                }}
              />
              <Bar dataKey="inflow" fill={chartColors.success} opacity={0.6} />
              <Bar dataKey="outflow" fill={chartColors.destructive} opacity={0.5} />
              <Line
                dataKey="balance"
                stroke={chartColors.primary}
                strokeWidth={2.5}
                dot={{ r: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartFrame>
    </div>
  );
}

function Recon() {
  const { state, dispatch } = useNexus();
  const [learn, setLearn] = useState<Record<string, string>>({});
  const items = state.openItems.filter(
    (i) => !Object.values(state.reconciled).some((r) => r.item === i.id),
  );
  const lines = state.statement.filter((l) => !state.reconciled[l.id]);
  const results = useMemo(
    () => reconcile(lines, items, { threshold: 0.85, rules: state.reconRules }),
    [lines, items, state.reconRules],
  );
  const autos = results.filter((r) => r.auto && r.best);
  const done = state.statement.filter((l) => state.reconciled[l.id]);
  const rate = state.statement.length
    ? Math.round(
        (done.filter((l) => state.reconciled[l.id]?.auto).length / state.statement.length) * 100,
      )
    : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Lines to reconcile" value={String(lines.length)} />
        <Stat
          label="Ready to auto-match"
          value={String(autos.length)}
          hint="≥ 85% confidence"
          tone="success"
        />
        <Stat label="Matched automatically" value={`${rate}%`} hint="target ≥ 95% (AC-09)" />
        <Stat
          label="Learned rules"
          value={String(state.reconRules.length)}
          hint="from your corrections"
        />
      </div>
      {autos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-success/50 bg-success/5 p-3 text-sm">
          <span>
            <CheckCircle2 className="mr-1 inline h-4 w-4 text-success" />
            The reconciliation agent is confident about {autos.length} line
            {autos.length > 1 ? "s" : ""}. It acts within its autonomy limit and every match can be
            reversed.
          </span>
          <button
            onClick={() => {
              for (const a of autos)
                report(
                  dispatch({
                    type: "reconcile",
                    lineId: a.line.id,
                    itemId: a.best!.item.id,
                    auto: true,
                  }),
                );
            }}
            disabled={state.killSwitch}
            className="h-10 bg-success px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-background disabled:opacity-40"
          >
            {state.killSwitch ? "Agents stopped" : "Apply auto-matches"}
          </button>
        </div>
      )}
      <Panel
        title="Statement lines · GCB current and MTN MoMo wallet"
        subtitle="Each suggestion shows why it matched"
        bodyClass="p-0"
      >
        <ul className="divide-y divide-border">
          {results.map(({ line, best, candidates, auto }) => (
            <li key={line.id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xs text-muted-foreground">
                    {line.date} · {line.account === "1030" ? "MTN MoMo" : "GCB Bank"} · {line.id}
                  </span>
                  <span className="block text-sm">{line.narrative}</span>
                </span>
                <Amount minor={line.amount} signed className="font-semibold" />
              </div>
              {best ? (
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-2 border p-2 text-sm",
                    auto ? "border-success/50 bg-success/5" : "border-warning/50 bg-warning/5",
                  )}
                >
                  <Link2 className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    {best.item.reference} · {best.item.party} ·{" "}
                    <Amount minor={best.item.amount} className="text-xs" />
                  </span>
                  <AiNote
                    label={auto ? "Auto" : "Suggested"}
                    confidence={best.confidence}
                    reason={
                      <ul className="list-disc space-y-1 pl-4">
                        {best.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    }
                    sources={[line.id, best.item.reference]}
                    compact
                  />
                  {!auto && (
                    <input
                      aria-label="Teach NEXUS a rule for this narrative"
                      placeholder="Remember text, e.g. KUMASI CATERING"
                      value={learn[line.id] ?? ""}
                      onChange={(e) => setLearn({ ...learn, [line.id]: e.target.value })}
                      className="h-9 w-56 border border-input bg-surface px-2 text-xs"
                    />
                  )}
                  <button
                    onClick={() =>
                      report(
                        dispatch({
                          type: "reconcile",
                          lineId: line.id,
                          itemId: best.item.id,
                          auto: false,
                          ...(learn[line.id] ? { learn: learn[line.id] } : {}),
                        }),
                      )
                    }
                    className="h-9 border border-primary px-3 text-xs text-primary hover:bg-primary/10"
                  >
                    Match
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 border border-border p-2 text-sm">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
                  <span className="flex-1 text-muted-foreground">
                    No open item matches.{" "}
                    {line.amount < 0
                      ? "It looks like a bank or wallet charge."
                      : "It may be a new customer payment."}
                  </span>
                  {line.amount < 0 && (
                    <button
                      onClick={() => {
                        const r = dispatch({
                          type: "post",
                          draft: {
                            date: line.date,
                            memo: `Bank charge: ${line.narrative}`,
                            lines: [
                              { account: "6400", debit: -line.amount, credit: 0 },
                              { account: line.account, debit: 0, credit: -line.amount },
                            ],
                            source: { type: "BankCharge", ref: line.id },
                            ruleVersion: "pr.payment@2",
                          },
                        });
                        if (r.ok && r.entryId)
                          report(
                            dispatch({
                              type: "reconcile",
                              lineId: line.id,
                              itemId: `entry:${r.entryId}`,
                              auto: false,
                            }),
                          );
                        else report(r);
                      }}
                      className="h-9 border border-border px-3 text-xs hover:border-primary"
                    >
                      Post as bank charge
                    </button>
                  )}
                </div>
              )}
              {!best && candidates.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Closest:{" "}
                  {candidates
                    .map((c) => `${c.item.reference} (${Math.round(c.confidence * 100)}%)`)
                    .join(", ")}
                </p>
              )}
            </li>
          ))}
          {results.length === 0 && (
            <li className="p-8 text-center text-sm text-muted-foreground">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-success" />
              Every statement line is reconciled.
            </li>
          )}
        </ul>
      </Panel>
      {done.length > 0 && (
        <Panel title="Reconciled today">
          <ul className="space-y-1 text-sm">
            {done.map((l) => (
              <li key={l.id} className="flex justify-between gap-2">
                <span>{l.narrative}</span>
                <span className="text-xs text-muted-foreground">{state.reconciled[l.id]?.by}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function Payments() {
  const [down, setDown] = useState<string[]>([]);
  const [amount, setAmount] = useState(25_000);
  const providers = PROVIDERS.map((p) => ({ ...p, healthy: !down.includes(p.id) }));
  const decision = route(money(amount, CUR), "momo", "GH", providers);
  const states: PayState[] = [
    "created",
    "pending",
    "unknown",
    "captured",
    "settled",
    "failed",
    "reversed",
    "disputed",
  ];
  return (
    <div className="space-y-4">
      <Panel
        title="Routing decision"
        subtitle="Each payment goes to the provider with the lowest expected cost: fee plus the cost of a failed attempt (PF-05, PF-D05)"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className="label-mono">Payment amount (GHS)</span>
            <input
              type="range"
              min={1_000}
              max={500_000}
              step={1_000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="mt-2 block w-64 accent-[var(--color-primary)]"
            />
          </label>
          <span className="font-mono text-xl font-bold">{g(amount)}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border border-primary/40 bg-primary/5 p-3 text-sm">
          <Zap className="h-4 w-4 text-primary" />
          <b>{decision.provider?.name ?? "No provider available"}</b>
          <span className="text-muted-foreground">{decision.reason}</span>
        </div>
      </Panel>
      <Panel
        title="Provider health"
        subtitle="Turn a provider off to see automatic failover (target: under 10 seconds)"
        bodyClass="p-0 overflow-x-auto"
      >
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Provider", "Methods", "Fee", "Success rate", "Status", ""].map((h) => (
                <th key={h} className="label-mono px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {providers
              .filter((p) => p.countries.includes("GH"))
              .map((p) => (
                <tr key={p.id} className="border-b border-border/50">
                  <td className="px-3 py-2 font-medium">
                    {p.name}
                    {decision.provider?.id === p.id && <Badge tone="primary">chosen</Badge>}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {p.methods.join(", ")}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{(p.feePpm / 10_000).toFixed(2)}%</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {(p.successRate * 100).toFixed(1)}%
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={p.healthy ? "success" : "destructive"}>
                      {p.healthy ? "healthy" : "degraded"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() =>
                        setDown(
                          down.includes(p.id) ? down.filter((x) => x !== p.id) : [...down, p.id],
                        )
                      }
                      className="h-9 border border-border px-2 text-xs hover:border-primary"
                    >
                      {p.healthy ? "Simulate outage" : "Restore"}
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Panel>
      <Panel
        title="What each payment state means"
        subtitle="Shown to staff and customers in plain words (PF-21). Unknown states are always checked before any retry, so nobody is charged twice."
      >
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {states.map((s) => (
            <li key={s} className="border border-border p-3 text-sm">
              <Badge tone={STATE_COPY[s].tone === "primary" ? "primary" : STATE_COPY[s].tone}>
                {STATE_COPY[s].label}
              </Badge>
              <p className="mt-2 text-xs text-muted-foreground">{STATE_COPY[s].explain}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

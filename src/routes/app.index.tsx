import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Circle,
  Clock,
  FileScan,
  Landmark,
  MessageCircle,
  Package,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Volume2,
  Wallet,
} from "lucide-react";
import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AiNote, ChartFrame, Panel, Stat, chartColors, tooltipStyle } from "@/components/nexus/kit";
import { speak } from "@/components/nexus/AskBar";
import { verifyChain } from "@/lib/nexus/audit";
import { addDays } from "@/lib/nexus/calendar";
import { fmt } from "@/lib/nexus/money";
import { TODAY } from "@/lib/nexus/seed";
import {
  cashPosition,
  dailySales,
  deadlines,
  ledgerHealth,
  monthPL,
  stockView,
  vatForPeriod,
} from "@/lib/nexus/selectors";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Home — NEXUS ERP" }] }),
  component: Home,
});

const g = (n: number) => fmt(n, "GHS");

function Home() {
  const { state } = useNexus();
  const role = state.settings.role;
  const days = useMemo(() => dailySales(state), [state]);
  const cash = useMemo(() => cashPosition(state), [state]);
  const pl = useMemo(() => monthPL(state), [state]);
  const vat = useMemo(() => vatForPeriod(state, TODAY.slice(0, 7)), [state]);
  const stock = useMemo(() => stockView(state), [state]);
  const dl = useMemo(() => deadlines(state), [state]);
  const health = useMemo(() => ledgerHealth(state), [state]);
  const chain = useMemo(() => verifyChain(state.audit), [state.audit]);

  const last30 = days.filter((d) => d.date > addDays(TODAY, -31));
  const week = days.filter((d) => d.date > addDays(TODAY, -8));
  const prevWeek = days.filter((d) => d.date <= addDays(TODAY, -8) && d.date > addDays(TODAY, -15));
  const sum = (a: typeof days, k: "gross" | "momo" | "cash" | "card" = "gross") =>
    a.reduce((t, d) => t + d[k], 0);
  const weekChange = sum(prevWeek) ? ((sum(week) - sum(prevWeek)) / sum(prevWeek)) * 100 : 0;
  const today = days.find((d) => d.date === TODAY);
  const pending = state.approvals.filter((a) => a.status === "pending");
  const atRisk = stock.filter(
    (s) => s.status === "out" || s.status === "critical" || s.status === "low",
  );
  const dueFilings = dl.filter(
    (d) => d.filing.status !== "acknowledged" && d.filing.status !== "submitted",
  );
  const minutesSaved = state.agents.reduce((t, a) => t + a.minutesSaved, 0);
  const autoActions = state.agents.reduce((t, a) => t + a.actions30d, 0);
  const overrides = state.agents.reduce((t, a) => t + a.overrides30d, 0);
  const margin = pl.revenue ? (pl.grossProfit / pl.revenue) * 100 : 0;

  // Ranked by value × urgency (AD-02)
  const now = [
    ...pending.map((a) => ({
      id: a.id,
      icon: BadgeCheck,
      title: a.title,
      why: a.detail,
      to: "/app/approvals",
      score: (a.risk === "high" ? 3 : a.risk === "medium" ? 2 : 1) * 10 + Math.log10(a.amount + 10),
      tag: a.amount ? g(a.amount) : a.risk.toUpperCase(),
    })),
    ...state.docs
      .filter((d) => d.status === "review" || d.status === "held")
      .map((d) => ({
        id: d.id,
        icon: FileScan,
        title: `${d.type} from ${d.supplier} needs a look`,
        why: d.flags[0]?.text ?? "",
        to: "/app/documents",
        score: d.flags.some((f) => f.kind === "injection" || f.kind === "bank-change") ? 28 : 14,
        tag: d.channel,
      })),
    ...dueFilings
      .filter((d) => d.daysLeft <= 20)
      .map((d) => ({
        id: d.filing.id,
        icon: Landmark,
        title: `${d.obligation.title} (${d.filing.period})`,
        why: `Due ${d.deadline.due}, ${d.daysLeft} days left. Draft is ${d.filing.status}.`,
        to: "/app/compliance",
        score: 30 - d.daysLeft,
        tag: `${d.daysLeft}d`,
      })),
    ...atRisk
      .slice(0, 3)
      .map((s) => ({
        id: s.item.id,
        icon: Package,
        title: `${s.item.emoji} ${s.item.name} running low`,
        why: `${s.onHand} left; about ${s.reorder.daysOfCover.toFixed(1)} days of cover; lead time ${s.item.leadTime} days.`,
        to: "/app/inventory",
        score: 20 - s.reorder.daysOfCover,
        tag: `${s.onHand} left`,
      })),
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 7);

  const briefing = `Good morning Emmanuel. Yesterday's takings were ${g(days.find((d) => d.date === addDays(TODAY, -1))?.gross ?? 0)}. Cash across bank, MoMo and tills is ${g(cash.total)}. ${pending.length} approvals are waiting. ${atRisk.length} items may run out this week, starting with ${atRisk[0]?.item.name ?? "none"}. ${dueFilings[0] ? `Next filing: ${dueFilings[0].obligation.title}, due ${dueFilings[0].deadline.due}.` : ""}`;

  const tender = [
    { name: "MoMo", value: sum(last30, "momo"), color: chartColors.warning },
    { name: "Cash", value: sum(last30, "cash"), color: chartColors.success },
    { name: "Card", value: sum(last30, "card"), color: chartColors.primary },
  ];
  const tenderTotal = tender.reduce((t, x) => t + x.value, 0);

  const kpis = {
    sales7: (
      <Stat
        key="s7"
        label="Sales · last 7 days"
        value={g(sum(week))}
        delta={{
          value: `${Math.abs(weekChange).toFixed(1)}% vs prior week`,
          good: weekChange >= 0,
        }}
        icon={<TrendingUp className="h-4 w-4" />}
      />
    ),
    today: (
      <Stat
        key="td"
        label="Sales today"
        value={g(today?.gross ?? 0)}
        hint={`${state.receipts.length} receipts this shift`}
        icon={<TrendingUp className="h-4 w-4" />}
      />
    ),
    cash: (
      <Stat
        key="c"
        label="Cash · bank, MoMo, tills"
        value={g(cash.total)}
        hint="Live from the ledger"
        icon={<Wallet className="h-4 w-4" />}
      />
    ),
    vat: (
      <Stat
        key="v"
        label="Net VAT payable · Dec"
        value={g(vat.net)}
        hint="VAT + NHIL + GETFund − input"
        icon={<Landmark className="h-4 w-4" />}
      />
    ),
    margin: (
      <Stat
        key="m"
        label="Gross margin · Dec"
        value={`${margin.toFixed(1)}%`}
        hint={`Profit ${g(pl.netProfit)}`}
        tone={margin < 12 ? "warning" : "default"}
      />
    ),
    approvals: (
      <Stat
        key="a"
        label="Waiting for you"
        value={String(pending.length)}
        hint="approvals"
        tone={pending.length ? "warning" : "success"}
        icon={<BadgeCheck className="h-4 w-4" />}
      />
    ),
    stock: (
      <Stat
        key="st"
        label="Items at risk"
        value={String(atRisk.length)}
        hint="below reorder point"
        tone={atRisk.length ? "warning" : "success"}
        icon={<Package className="h-4 w-4" />}
      />
    ),
    payroll: <Stat key="p" label="Headcount" value="8" hint="Ghana · 2 entities" />,
  };
  const order: Record<typeof role, (keyof typeof kpis)[]> = {
    owner: ["sales7", "cash", "margin", "approvals"],
    finance: ["cash", "vat", "margin", "approvals"],
    store: ["today", "sales7", "stock", "approvals"],
    hr: ["payroll", "approvals", "cash", "sales7"],
    operations: ["stock", "sales7", "approvals", "cash"],
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">
            Wednesday 16 December 2026 ·{" "}
            {role === "finance"
              ? "Finance"
              : role === "store"
                ? "Store"
                : role === "hr"
                  ? "HR"
                  : role === "operations"
                    ? "Operations"
                    : "Owner"}{" "}
            view
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Good morning, Emmanuel</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Data quality">
          <span
            className={cn(
              "inline-flex h-8 items-center gap-1.5 border px-2",
              health.balanced
                ? "border-success/50 text-success"
                : "border-destructive text-destructive",
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            {health.balanced ? "Ledger balanced" : "Ledger out of balance"}
          </span>
          <span
            className={cn(
              "inline-flex h-8 items-center gap-1.5 border px-2",
              chain.ok ? "border-success/50 text-success" : "border-destructive text-destructive",
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {chain.ok ? `Audit chain intact · ${state.audit.length}` : "Audit chain broken"}
          </span>
          <span className="inline-flex h-8 items-center gap-1.5 border border-border px-2 text-muted-foreground">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            Figures as of now
          </span>
        </div>
      </div>

      {state.settings.guided && <GuidedSteps />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{order[role].map((k) => kpis[k])}</div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <ChartFrame
            title="Daily takings · last 30 days"
            summary={`Takings totalled ${g(sum(last30))} over 30 days, ${weekChange >= 0 ? "up" : "down"} ${Math.abs(weekChange).toFixed(1)}% week on week. December includes the festive uplift; Farmers' Day (4 Dec) was quieter.`}
            table={{
              columns: ["Date", "Takings (GHS)", "MoMo", "Cash", "Card"],
              rows: last30.map((d) => [
                d.date,
                (d.gross / 100).toFixed(2),
                (d.momo / 100).toFixed(2),
                (d.cash / 100).toFixed(2),
                (d.card / 100).toFixed(2),
              ]),
            }}
          >
            {state.settings.dataSaver ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Chart hidden in data-saver mode. Use “Data table”.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={last30.map((d) => ({
                      date: d.date.slice(5),
                      gross: d.gross / 100,
                      momo: d.momo / 100,
                    }))}
                    margin={{ left: 0, right: 8, top: 8 }}
                  >
                    <defs>
                      <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={chartColors.primary} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={chartColors.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke={chartColors.grid}
                      strokeDasharray="2 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: chartColors.muted, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      interval={4}
                    />
                    <YAxis
                      tick={{ fill: chartColors.muted, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: number, n: string) => [
                        `GHS ${v.toLocaleString("en-GH", { minimumFractionDigits: 2 })}`,
                        n === "gross" ? "Takings" : "MoMo",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="gross"
                      stroke={chartColors.primary}
                      strokeWidth={2}
                      fill="url(#gArea)"
                    />
                    <Area
                      type="monotone"
                      dataKey="momo"
                      stroke={chartColors.warning}
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      fill="none"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartFrame>

          <Panel
            title="Needs you now"
            subtitle="Ranked by money at stake and how soon it matters"
            actions={
              <AiNote
                label="Ranked"
                reason="Items are ordered by expected value and urgency: risk level, amount, days to deadline and days of stock cover. Nothing here was hidden."
                sources={["Approvals", "Document queue", "Statutory calendar", "Stock forecast"]}
                compact
              />
            }
            bodyClass="p-0"
          >
            <ul className="divide-y divide-border">
              {now.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.to}
                    className="flex min-h-14 items-start gap-3 px-4 py-3 hover:bg-secondary/40"
                  >
                    <n.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{n.title}</span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{n.why}</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      {n.tag}
                    </span>
                    <ArrowRight
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel
            title="Today's briefing"
            subtitle="Delivered to WhatsApp at 07:30 (BI-07)"
            actions={
              <button
                onClick={() => speak(briefing)}
                className="grid h-9 w-9 place-items-center border border-border hover:border-primary"
                aria-label="Read briefing aloud"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            }
          >
            <div className="relative border border-success/30 bg-success/5 p-3 text-sm leading-relaxed">
              <MessageCircle
                className="absolute -left-2 -top-2 h-5 w-5 rounded-full bg-background text-success"
                aria-hidden
              />
              {briefing}
              <p className="mt-2 text-right font-mono text-[0.6rem] text-muted-foreground">
                07:30 ✓✓
              </p>
            </div>
          </Panel>

          <ChartFrame
            title="How customers pay · 30 days"
            summary={`MoMo ${((tender[0]!.value / tenderTotal) * 100).toFixed(0)}%, cash ${((tender[1]!.value / tenderTotal) * 100).toFixed(0)}%, card ${((tender[2]!.value / tenderTotal) * 100).toFixed(0)}% of takings.`}
            table={{
              columns: ["Method", "GHS", "Share"],
              rows: tender.map((t) => [
                t.name,
                (t.value / 100).toFixed(2),
                `${((t.value / tenderTotal) * 100).toFixed(1)}%`,
              ]),
            }}
          >
            <div className="flex items-center gap-4">
              <div className="h-36 w-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={tender}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={64}
                      stroke="none"
                    >
                      {tender.map((t) => (
                        <Cell key={t.name} fill={t.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-sm">
                {tender.map((t) => (
                  <li key={t.name} className="flex items-center gap-2">
                    <span className="h-3 w-3" style={{ background: t.color }} aria-hidden />
                    <span className="w-12">{t.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {((t.value / tenderTotal) * 100).toFixed(0)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </ChartFrame>

          <Panel title="Work done for you · 30 days" subtitle="Process Intelligence (PI-02, PI-03)">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="font-mono text-xl font-bold text-primary">
                  {Math.round(minutesSaved / 60)}h
                </p>
                <p className="text-[0.65rem] text-muted-foreground">time saved</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold">{autoActions}</p>
                <p className="text-[0.65rem] text-muted-foreground">automated actions</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold">
                  {(((autoActions - overrides) / autoActions) * 100).toFixed(1)}%
                </p>
                <p className="text-[0.65rem] text-muted-foreground">kept by people</p>
              </div>
            </div>
            <Link
              to="/app/agents"
              className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              <Sparkles className="h-3 w-3" /> See every agent action and reverse any of them
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Guided mode (IN-20): first-run checklist that links into each task. */
function GuidedSteps() {
  const { state } = useNexus();
  const steps = [
    { done: true, label: "Company, entity and country set up", to: "/app/modules" },
    {
      done: true,
      label: "Opening balances and stock imported and reconciled",
      to: "/app/accounting",
    },
    {
      done: state.receipts.length > 0,
      label: "Record your first sale at the till",
      to: "/app/pos",
    },
    {
      done: state.approvals.some((a) => a.status !== "pending"),
      label: "Approve something from your phone",
      to: "/app/approvals",
    },
    {
      done: state.docs.some((d) => d.status === "posted" && d.id !== "DOC-5518"),
      label: "Check a supplier invoice NEXUS read for you",
      to: "/app/documents",
    },
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <Panel
      title={`Getting started · ${done} of ${steps.length} done`}
      subtitle="Guided mode is on. Turn it off any time in Display & access."
    >
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((s, i) => (
          <li key={s.label}>
            <Link
              to={s.to}
              className={cn(
                "flex min-h-14 items-start gap-2 border p-3 text-sm",
                s.done
                  ? "border-success/40 text-muted-foreground"
                  : "border-primary/60 hover:bg-primary/5",
              )}
            >
              {s.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              )}
              <span>
                <span className="sr-only">
                  Step {i + 1}
                  {s.done ? ", done" : ""}:{" "}
                </span>
                {s.label}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

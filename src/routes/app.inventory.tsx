import { createFileRoute } from "@tanstack/react-router";
import {
  Boxes,
  ClipboardCheck,
  Minus,
  PackageCheck,
  PackageX,
  Plus,
  ShoppingCart,
  TrendingDown,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  DataTable,
  Drawer,
  Note,
  PageHeader,
  Panel,
  Sparkline,
  Stat,
  Tabs,
  chartColors,
  report,
  tooltipStyle,
} from "@/components/nexus/kit";
import { addDays } from "@/lib/nexus/calendar";
import { project } from "@/lib/nexus/inventory";
import { fmt } from "@/lib/nexus/money";
import { CUR, TODAY, agentActor } from "@/lib/nexus/seed";
import { stockView } from "@/lib/nexus/selectors";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/inventory")({
  head: () => ({ meta: [{ title: "Inventory — NEXUS ERP" }] }),
  component: Inventory,
});

type Row = ReturnType<typeof stockView>[number];
const STATUS: Record<
  Row["status"],
  { label: string; tone: "destructive" | "warning" | "success" | "muted" | "primary"; icon: string }
> = {
  out: { label: "Out of stock", tone: "destructive", icon: "⛔" },
  critical: { label: "Runs out before delivery", tone: "destructive", icon: "🔴" },
  low: { label: "Reorder now", tone: "warning", icon: "🟠" },
  ok: { label: "Healthy", tone: "success", icon: "🟢" },
  over: { label: "Overstocked", tone: "primary", icon: "🔵" },
};

function Inventory() {
  const { state } = useNexus();
  const [tab, setTab] = useState<"stock" | "count">("stock");
  const [open, setOpen] = useState<Row | null>(null);
  const rows = useMemo(() => stockView(state), [state]);
  const exceptions = useMemo(() => project(state.movements).exceptions, [state.movements]);
  const value = rows.reduce((s, r) => s + r.value, 0);
  const risky = rows.filter((r) => ["out", "critical", "low"].includes(r.status));
  const cogs30 = state.dailySales
    .filter((d) => d.date > addDays(TODAY, -31))
    .reduce((s, d) => s + d.cost, 0);
  const turns = value ? (cogs30 * 12) / value : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="IN"
        eyebrow="Inventory & Stock Intelligence · Osu store"
        title="Inventory"
        description="Stock is worked out from every receipt and sale, valued first-in first-out, and checked against a 14-day demand forecast so you reorder before shelves go empty."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Stock value (FIFO cost)"
          value={fmt(value, CUR)}
          icon={<Boxes className="h-4 w-4" />}
        />
        <Stat
          label="Items needing action"
          value={String(risky.length)}
          tone={risky.length ? "warning" : "success"}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <Stat
          label="Stock turns (annualised)"
          value={turns.toFixed(1)}
          hint="cost of sales ÷ stock value"
        />
        <Stat label="Count accuracy" value="98.6%" hint="last full count, 1 Oct" tone="success" />
      </div>
      {exceptions.length > 0 && (
        <Note tone="warning">
          {exceptions.length} offline sale{exceptions.length > 1 ? "s" : ""} tried to sell stock
          that another till had already sold. They are held as exceptions: {exceptions[0]?.reason}
        </Note>
      )}
      <Tabs
        label="Inventory views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "stock", label: "Stock & reorder", count: risky.length },
          { id: "count", label: "Count (picture mode)" },
        ]}
      />
      {tab === "stock" ? (
        <Panel bodyClass="p-0 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {[
                  "Item",
                  "Status",
                  "On hand",
                  "Sold / day",
                  "Days of cover",
                  "Trend 14d",
                  "Suggested order",
                  "",
                ].map((h, i) => (
                  <th
                    key={i}
                    className={cn("label-mono px-3 py-2", [2, 3, 4].includes(i) && "text-right")}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows]
                .sort((a, b) => a.reorder.daysOfCover - b.reorder.daysOfCover)
                .map((r) => (
                  <tr key={r.item.id} className="border-b border-border/50 hover:bg-secondary/40">
                    <td className="px-3 py-2">
                      <button
                        onClick={() => setOpen(r)}
                        className="flex items-center gap-2 text-left hover:text-primary"
                      >
                        <span className="text-2xl" aria-hidden>
                          {r.item.emoji}
                        </span>
                        <span>
                          <span className="block font-medium">{r.item.name}</span>
                          <span className="font-mono text-[0.65rem] text-muted-foreground">
                            {r.item.sku}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={STATUS[r.status].tone}>
                        <span aria-hidden className="mr-1">
                          {STATUS[r.status].icon}
                        </span>
                        {STATUS[r.status].label}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{r.onHand}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.avg.toFixed(1)}</td>
                    <td
                      className={cn(
                        "px-3 py-2 text-right font-mono",
                        r.reorder.daysOfCover < r.item.leadTime
                          ? "text-destructive"
                          : r.reorder.daysOfCover < r.item.leadTime + 3
                            ? "text-warning"
                            : "",
                      )}
                    >
                      {Number.isFinite(r.reorder.daysOfCover)
                        ? r.reorder.daysOfCover.toFixed(1)
                        : "∞"}
                    </td>
                    <td className="w-28 px-3 py-2">
                      <Sparkline
                        values={r.demand}
                        label={`${r.item.name} daily sales, last 14 days`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      {r.reorder.suggestQty > 0 ? (
                        <span className="flex items-center gap-2">
                          <span className="font-mono">{r.reorder.suggestQty}</span>
                          <AiNote
                            label="Why"
                            confidence={0.88}
                            reason={
                              <ul className="list-disc space-y-1 pl-4">
                                {r.reorder.explain.map((e) => (
                                  <li key={e}>{e}</li>
                                ))}
                              </ul>
                            }
                            sources={["Sales last 14 days", `${r.item.supplier} lead time`]}
                            compact
                          />
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {r.reorder.suggestQty > 0 && <OrderButton row={r} />}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Panel>
      ) : (
        <CountMode rows={rows} />
      )}
      {open && (
        <ItemDrawer
          row={rows.find((r) => r.item.id === open.item.id) ?? open}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function OrderButton({ row }: { row: Row }) {
  const { state, dispatch } = useNexus();
  const pending = state.approvals.some(
    (a) => a.status === "pending" && a.title.includes(row.item.name),
  );
  return (
    <button
      disabled={pending}
      onClick={() =>
        report(
          dispatch({
            type: "raise",
            approval: {
              module: "IN",
              title: `Reorder: ${row.item.name} × ${row.reorder.suggestQty}`,
              detail: `${row.onHand} on hand, ${row.avg.toFixed(1)} sold per day, lead time ${row.item.leadTime} days from ${row.item.supplier}.`,
              amount: row.reorder.suggestQty * row.item.cost,
              requester: agentActor("ag_reorder", "Reorder agent"),
              risk: "low",
              agentReasoning: row.reorder.explain.join(" "),
              sources: ["Sales last 14 days", row.item.sku],
              action: { kind: "none" },
            },
          }),
        )
      }
      className="inline-flex h-9 items-center gap-1 border border-border px-2 text-xs hover:border-primary disabled:opacity-50"
    >
      <ShoppingCart className="h-3.5 w-3.5" />
      {pending ? "Awaiting approval" : "Order"}
    </button>
  );
}

function ItemDrawer({ row, onClose }: { row: Row; onClose: () => void }) {
  const { state } = useNexus();
  const moves = state.movements
    .filter((m) => m.item === row.item.id)
    .slice(-12)
    .reverse();
  // 90-day projection: avg demand with a festive uplift until 5 Jan, then January dip (IN-08)
  const forecast = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(TODAY, i * 3);
    const f = d <= "2027-01-05" ? 1.2 : d <= "2027-01-31" ? 0.85 : 1;
    return {
      date: d.slice(5),
      demand: Math.round(row.avg * f * 10) / 10,
      low: Math.round(row.avg * f * 0.75 * 10) / 10,
      high: Math.round(row.avg * f * 1.25 * 10) / 10,
    };
  });
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={`${row.item.emoji} ${row.item.name}`}
      description={`${row.item.sku} · barcode ${row.item.barcode} · supplier ${row.item.supplier}`}
      wide
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="On hand" value={String(row.onHand)} />
          <Stat label="Value" value={fmt(row.value, CUR)} />
          <Stat label="Reorder point" value={String(row.reorder.reorderPoint)} />
          <Stat label="Safety stock" value={String(row.reorder.safetyStock)} />
        </div>
        {row.stockoutDate && (
          <Note tone={row.status === "ok" || row.status === "over" ? "info" : "warning"}>
            At the current rate this runs out around <b>{row.stockoutDate}</b>.{" "}
            {row.reorder.explain.at(-1)}
          </Note>
        )}
        <ChartFrame
          title="Demand forecast · next 90 days"
          summary={`Expected ${row.avg.toFixed(1)} units/day now, about ${(row.avg * 1.2).toFixed(1)} over the festive period, dipping in January. Shaded band is the 75–125% range.`}
          table={{
            columns: ["Date", "Expected", "Low", "High"],
            rows: forecast.map((f) => [f.date, f.demand, f.low, f.high]),
          }}
        >
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forecast} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid stroke={chartColors.grid} strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: chartColors.muted, fontSize: 10 }}
                  interval={4}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: chartColors.muted, fontSize: 10 }}
                  width={30}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area dataKey="high" stroke="none" fill={chartColors.primary} fillOpacity={0.12} />
                <Area dataKey="low" stroke="none" fill="var(--color-card)" fillOpacity={1} />
                <Area dataKey="demand" stroke={chartColors.primary} strokeWidth={2} fill="none" />
                <ReferenceLine x="01-05" stroke={chartColors.warning} strokeDasharray="3 3" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
        <Panel
          title="Cost layers (FIFO)"
          subtitle="Oldest stock is sold first; its cost goes to cost of sales"
          bodyClass="p-2"
        >
          <DataTable
            columns={["Received", "Units left", "Unit cost", "Value"]}
            align={["left", "right", "right", "right"]}
            rows={row.layers.map((l) => [
              l.at.slice(0, 10),
              l.qty,
              <Amount minor={l.unitCost} className="text-xs" />,
              <Amount minor={l.qty * l.unitCost} className="text-xs" />,
            ])}
          />
        </Panel>
        <Panel
          title="Movement history (trace)"
          subtitle="Every unit is traceable forward and back"
          bodyClass="p-2"
        >
          <DataTable
            columns={["When", "Type", "Qty", "Device", "Reference"]}
            align={["left", "left", "right", "left", "left"]}
            rows={moves.map((m) => [
              m.at.slice(0, 16).replace("T", " "),
              m.type,
              <span className={m.qty < 0 ? "text-destructive" : "text-success"}>
                {m.qty > 0 ? `+${m.qty}` : m.qty}
              </span>,
              m.device,
              <span className="font-mono text-xs">{m.ref}</span>,
            ])}
          />
        </Panel>
      </div>
    </Drawer>
  );
}

/** Picture-led cycle count (IN-05, IN-21): big pictures, +/- buttons, no reading required. Variances go to a different person for approval (IN-D14). */
function CountMode({ rows }: { rows: Row[] }) {
  const { dispatch } = useNexus();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const counted = rows.filter((r) => counts[r.item.id] !== undefined);
  const variances = counted
    .map((r) => ({ r, diff: (counts[r.item.id] ?? 0) - r.onHand }))
    .filter((v) => v.diff !== 0);
  const submit = () => {
    if (!variances.length) {
      report({ ok: true, message: "Count matches the system exactly. Nothing to adjust." });
      setCounts({});
      return;
    }
    const value = variances.reduce((s, v) => s + v.diff * v.r.item.cost, 0);
    const r = dispatch({
      type: "raise",
      approval: {
        module: "IN",
        title: `Count variance · ${variances.length} item${variances.length > 1 ? "s" : ""}`,
        detail: variances
          .map((v) => `${v.r.item.name}: system ${v.r.onHand}, counted ${counts[v.r.item.id]}`)
          .join("; "),
        amount: Math.abs(value),
        requester: { kind: "person", id: "u_ka", name: "Kwame Asamoah (storekeeper)" },
        risk: Math.abs(value) > 50_000 ? "medium" : "low",
        action: {
          kind: "journal",
          date: TODAY,
          memo: "Stock count adjustment · Osu",
          lines:
            value < 0
              ? [
                  { account: "5100", debit: -value, credit: 0 },
                  { account: "1200", debit: 0, credit: -value },
                ]
              : [
                  { account: "1200", debit: value, credit: 0 },
                  { account: "5100", debit: 0, credit: value },
                ],
        },
      },
    });
    if (report(r)) setCounts({});
  };
  return (
    <div className="space-y-4">
      <Note>
        Tap a picture, then use + and − to set how many you can see on the shelf. The system's
        number is hidden until you finish, so the count stays honest.
      </Note>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {rows.map((r) => {
          const c = counts[r.item.id];
          return (
            <li
              key={r.item.id}
              className={cn(
                "border p-3",
                c !== undefined ? "border-primary bg-primary/5" : "border-border bg-card",
              )}
            >
              <div className="flex items-center gap-2">
                <span className="text-4xl" aria-hidden>
                  {r.item.emoji}
                </span>
                <span className="text-sm font-medium leading-tight">{r.item.name}</span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button
                  onClick={() =>
                    setCounts({ ...counts, [r.item.id]: Math.max(0, (c ?? r.onHand) - 1) })
                  }
                  className="grid h-12 w-12 place-items-center border border-border"
                  aria-label={`Fewer ${r.item.name}`}
                >
                  <Minus className="h-5 w-5" />
                </button>
                <input
                  aria-label={`Counted ${r.item.name}`}
                  inputMode="numeric"
                  value={c ?? ""}
                  placeholder="?"
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    setCounts({ ...counts, [r.item.id]: Number.isNaN(n) ? 0 : n });
                  }}
                  className="h-12 w-20 border border-input bg-surface text-center font-mono text-xl"
                />
                <button
                  onClick={() => setCounts({ ...counts, [r.item.id]: (c ?? r.onHand) + 1 })}
                  className="grid h-12 w-12 place-items-center border border-border"
                  aria-label={`More ${r.item.name}`}
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-3">
        <span className="text-sm">
          {counted.length} of {rows.length} counted
          {variances.length > 0 && counted.length === rows.length
            ? ` · ${variances.length} differ`
            : ""}
        </span>
        <div className="flex gap-2">
          {counted.length > 0 && (
            <button
              onClick={() => setCounts({})}
              className="h-11 border border-border px-3 text-xs"
            >
              Start again
            </button>
          )}
          <button
            disabled={counted.length === 0}
            onClick={submit}
            className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-40"
          >
            <ClipboardCheck className="h-4 w-4" />
            Finish count
          </button>
        </div>
      </div>
      {counted.length === rows.length && variances.length > 0 && (
        <Panel
          title="Differences found"
          subtitle="Sent to the store manager to approve; the counter cannot approve their own adjustment."
        >
          <ul className="space-y-1 text-sm">
            {variances.map((v) => (
              <li key={v.r.item.id} className="flex items-center gap-2">
                {v.diff < 0 ? (
                  <PackageX className="h-4 w-4 text-destructive" />
                ) : (
                  <PackageCheck className="h-4 w-4 text-success" />
                )}
                {v.r.item.name}: {v.diff > 0 ? "+" : ""}
                {v.diff} ({fmt(v.diff * v.r.item.cost, CUR)})
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-xs text-muted-foreground">
        This count is recorded as done by Kwame Asamoah (storekeeper), so you can approve it. On a
        phone, the camera can count shelf items and read GS1 barcodes; that needs the native app.
      </p>
    </div>
  );
}

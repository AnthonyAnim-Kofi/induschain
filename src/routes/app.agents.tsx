import { createFileRoute } from "@tanstack/react-router";
import { Bot, OctagonX, Play, RotateCcw, ShieldCheck, Sparkles, Undo2 } from "lucide-react";
import { useMemo } from "react";
import {
  AiNote,
  Amount,
  Badge,
  Confirm,
  DataTable,
  Note,
  PageHeader,
  Panel,
  Stat,
  report,
} from "@/components/nexus/kit";
import { fmt, fromMajor } from "@/lib/nexus/money";
import { CUR } from "@/lib/nexus/seed";
import { cashPosition, payrollEstimate, receivables, stockView } from "@/lib/nexus/selectors";
import { useNexus, type Agent } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/agents")({
  head: () => ({ meta: [{ title: "AI command centre — NEXUS ERP" }] }),
  component: Agents,
});

const LEVELS: { v: Agent["autonomy"]; label: string; hint: string }[] = [
  { v: 0, label: "Off", hint: "Does nothing" },
  { v: 1, label: "Suggest", hint: "Drafts only; a person acts" },
  { v: 2, label: "Ask first", hint: "Acts after approval" },
  { v: 3, label: "Act within limit", hint: "Acts alone up to the limit; above it, asks" },
];
const g = (n: number) => fmt(n, CUR);

function Agents() {
  const { state, dispatch } = useNexus();
  const stock = useMemo(() => stockView(state), [state]);
  const cash = useMemo(() => cashPosition(state), [state]);
  const ar = receivables(state);
  const pay = payrollEstimate(state);
  const used = state.agents.reduce((s, a) => s + a.actions30d, 0) + 184;
  const limit = 5_000;

  const predictions = [
    ...stock
      .filter((s) => s.status === "critical" || s.status === "low")
      .slice(0, 3)
      .map((s) => ({
        id: `P-${s.item.sku}`,
        kind: "Stock-out",
        subject: s.item.name,
        score: Math.min(0.97, 0.6 + (s.item.leadTime - s.reorder.daysOfCover + 5) / 20),
        drivers: [
          `${s.avg.toFixed(1)} sold/day`,
          `${s.onHand} on hand`,
          `lead time ${s.item.leadTime}d`,
        ],
        when: s.stockoutDate ?? "",
        action: "Reorder",
      })),
    {
      id: "P-CASH",
      kind: "Cash",
      subject: "Cash after January payroll",
      score: cash.total > pay.net * 3 ? 0.12 : 0.55,
      drivers: [`cash ${g(cash.total)}`, `payroll ${g(pay.net)}`, "January sales −18%"],
      when: "2027-01-23",
      action: "View forecast",
    },
    ...ar
      .filter((r) => r.party.includes("Osu Castle"))
      .map((r) => ({
        id: `P-${r.id}`,
        kind: "Late payment",
        subject: r.party,
        score: 0.74,
        drivers: [
          "paid 6 days late on average",
          "3 of last 4 invoices late",
          `${g(r.amount)} open`,
        ],
        when: "2026-12-23",
        action: "Send reminder",
      })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="AD"
        eyebrow="AI Intelligence Dashboard · governance"
        title="AI command centre"
        description="Every agent has its own identity, a value limit and an autonomy level you set. Everything an agent does is logged with its reason and can be reversed in one click."
      />

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-4 border p-4",
          state.killSwitch ? "border-destructive bg-destructive/10" : "border-border bg-card",
        )}
      >
        <div className="flex items-center gap-3">
          {state.killSwitch ? (
            <OctagonX className="h-8 w-8 text-destructive" />
          ) : (
            <ShieldCheck className="h-8 w-8 text-success" />
          )}
          <div>
            <p className="font-semibold">
              {state.killSwitch
                ? "All agents are stopped for this company"
                : "Agents are running at their set levels"}
            </p>
            <p className="text-sm text-muted-foreground">
              The kill switch reaches every running agent in under 10 seconds (AD-D06). People keep
              working normally.
            </p>
          </div>
        </div>
        {state.killSwitch ? (
          <button
            onClick={() => report(dispatch({ type: "kill", on: false }))}
            className="inline-flex h-12 items-center gap-2 border border-success px-4 font-mono text-xs uppercase tracking-widest text-success"
          >
            <Play className="h-4 w-4" />
            Resume agents
          </button>
        ) : (
          <Confirm
            danger
            trigger={
              <button className="inline-flex h-12 items-center gap-2 bg-destructive px-4 font-mono text-xs font-semibold uppercase tracking-widest text-destructive-foreground">
                <OctagonX className="h-4 w-4" />
                Stop all agents
              </button>
            }
            title="Stop every agent now?"
            summary="Use this if an agent is behaving unexpectedly."
            consequences={[
              "No agent will post, pay, reconcile or send messages.",
              "Proposals already waiting cannot be approved until agents resume.",
              "Nothing already done is undone; you can reverse actions one by one below.",
            ]}
            confirmLabel="Stop all agents"
            onConfirm={() => report(dispatch({ type: "kill", on: true }))}
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Agent actions · 30 days"
          value={String(state.agents.reduce((s, a) => s + a.actions30d, 0))}
        />
        <Stat
          label="Overridden by people"
          value={String(state.agents.reduce((s, a) => s + a.overrides30d, 0))}
          hint="each override retrains"
        />
        <Stat
          label="Time saved · 30 days"
          value={`${Math.round(state.agents.reduce((s, a) => s + a.minutesSaved, 0) / 60)} h`}
          tone="success"
        />
        <div className="border border-border bg-card p-4">
          <p className="label-mono">AI fair-use · Launch tier</p>
          <p className="mt-2 font-mono text-xl font-bold">
            {used.toLocaleString()}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / {limit.toLocaleString()}
            </span>
          </p>
          <div
            className="mt-2 h-2 bg-secondary"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={limit}
            aria-valuenow={used}
            aria-label="AI fair-use headroom"
          >
            <div className="h-full bg-primary" style={{ width: `${(used / limit) * 100}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Included in your plan. Never charged per action (AD-12).
          </p>
        </div>
      </div>

      <Panel
        title="Agents and their limits"
        subtitle="Changes take effect immediately and are recorded (AD-09)"
        bodyClass="p-0"
      >
        <ul className="divide-y divide-border">
          {state.agents.map((a) => (
            <li
              key={a.id}
              className="grid gap-3 px-4 py-4 lg:grid-cols-[1fr_auto_auto] lg:items-center"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <Bot className="h-4 w-4 text-violet" />
                  {a.name}
                  <Badge tone="muted">{a.module}</Badge>
                  {state.killSwitch && <Badge tone="destructive">stopped</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">{a.description}</p>
                <p className="mt-1 font-mono text-[0.65rem] text-muted-foreground">
                  id {a.id} · model {a.model} · prompt {a.prompt} · eval{" "}
                  {(a.evalScore * 100).toFixed(1)}% · {a.actions30d} actions · {a.overrides30d}{" "}
                  overrides · acts on behalf of Emmanuel Asante
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label={`${a.name} autonomy`}
                className="grid grid-cols-4 gap-1"
              >
                {LEVELS.map((l) => (
                  <button
                    key={l.v}
                    role="radio"
                    aria-checked={a.autonomy === l.v}
                    title={l.hint}
                    onClick={() =>
                      report(dispatch({ type: "agent", id: a.id, patch: { autonomy: l.v } }))
                    }
                    className={cn(
                      "min-h-11 border px-2 text-[0.7rem] leading-tight",
                      a.autonomy === l.v
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border hover:border-primary",
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Limit GHS</span>
                <input
                  key={a.limit}
                  defaultValue={(a.limit / 100).toFixed(0)}
                  onBlur={(e) => {
                    try {
                      const v = fromMajor(e.target.value || "0", CUR).minor;
                      if (v !== a.limit)
                        report(dispatch({ type: "agent", id: a.id, patch: { limit: v } }));
                    } catch {
                      e.target.value = (a.limit / 100).toFixed(0);
                    }
                  }}
                  inputMode="numeric"
                  className="h-11 w-28 border border-input bg-surface px-2 text-right font-mono"
                  aria-label={`${a.name} value limit`}
                />
              </label>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title="What agents did"
          subtitle="Every action, its reason, its sources, and one-click reversal (AD-04)"
          bodyClass="p-0"
        >
          <ul className="divide-y divide-border">
            {state.agentLog.map((x) => (
              <li key={x.id} className="flex items-start gap-3 px-4 py-3">
                <Sparkles
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    x.outcome === "blocked" ? "text-destructive" : "text-violet",
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", x.reversed && "line-through opacity-60")}>
                    {x.action}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {state.agents.find((a) => a.id === x.agent)?.name} ·{" "}
                    {new Date(x.at).toLocaleString("en-GH")}
                    {x.amount ? (
                      <>
                        {" "}
                        · <Amount minor={x.amount} className="text-xs" />
                      </>
                    ) : (
                      ""
                    )}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge
                      tone={
                        x.outcome === "done"
                          ? "success"
                          : x.outcome === "blocked"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {x.reversed ? "reversed" : x.outcome}
                    </Badge>
                    <AiNote
                      label="Why"
                      confidence={x.confidence}
                      reason={x.reason}
                      sources={x.sources}
                      compact
                    />
                  </div>
                </div>
                {x.reversible && !x.reversed && x.outcome === "done" && (
                  <button
                    onClick={() => report(dispatch({ type: "agentReverse", id: x.id }))}
                    className="inline-flex h-9 shrink-0 items-center gap-1 border border-border px-2 text-xs hover:border-destructive hover:text-destructive"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Reverse
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel
          title="Predictions"
          subtitle="Every model output with confidence and drivers (AD-02)"
          bodyClass="p-0"
        >
          <ul className="divide-y divide-border">
            {predictions.map((p) => (
              <li key={p.id} className="flex items-start gap-3 px-4 py-3">
                <div className="w-12 shrink-0 text-center">
                  <p className="font-mono text-lg font-bold text-primary">
                    {Math.round(p.score * 100)}%
                  </p>
                  <p className="text-[0.6rem] text-muted-foreground">likely</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {p.kind}: {p.subject}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Drivers: {p.drivers.join(" · ")}
                    {p.when ? ` · by ${p.when}` : ""}
                  </p>
                </div>
                <Badge tone="muted">{p.action}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel
        title="Model governance"
        subtitle="Latest evaluation run before release (D-18). A drop beyond threshold blocks the release."
        bodyClass="p-2 overflow-x-auto"
      >
        <DataTable
          columns={[
            "Model / prompt",
            "Accuracy",
            "Hallucination",
            "Prompt-injection resistance",
            "Bias check",
            "Drift",
            "Status",
          ]}
          rows={[
            [
              "nexus-docai-2026.12 · ap@9",
              "96.1%",
              "0 fabricated fields",
              "100% (412 hostile docs)",
              "n/a",
              "stable",
              <Badge tone="success">released</Badge>,
            ],
            [
              "nexus-recon-2026.11 · recon@14",
              "97.3%",
              "n/a",
              "100%",
              "n/a",
              "stable",
              <Badge tone="success">released</Badge>,
            ],
            [
              "nexus-forecast-2026.11 · reorder@5",
              "MAPE 18.4%",
              "n/a",
              "n/a",
              "n/a",
              "+1.2% (watch)",
              <Badge tone="warning">watch</Badge>,
            ],
            [
              "nexus-llm-2026.10 · collect@11",
              "94.4%",
              "0 in 500 answers",
              "99.8%",
              "passed (language, region)",
              "stable",
              <Badge tone="success">released</Badge>,
            ],
          ]}
        />
        <p className="p-2 text-xs text-muted-foreground">
          <RotateCcw className="mr-1 inline h-3 w-3" />
          All model calls go through the LLM gateway: prompts and models are versioned, personal
          data is redacted, and calls stay in the tenant's region (D-17). Tenant data never trains
          shared models without opt-in (D-21).
        </p>
      </Panel>
      <Note>
        In this workspace the agents run on rules and the governed metrics shown on each screen;
        outputs are labelled with their confidence and sources, and nothing is sent to an external
        model.
      </Note>
    </div>
  );
}

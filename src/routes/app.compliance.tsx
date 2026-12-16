import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  FileCheck2,
  Inbox,
  Mail,
  Radio,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  AiNote,
  Amount,
  Badge,
  DataTable,
  Drawer,
  Note,
  PageHeader,
  Panel,
  Stat,
  Tabs,
  Term,
  report,
} from "@/components/nexus/kit";
import { canonical, sha256 } from "@/lib/nexus/audit";
import { HOLIDAYS, OBLIGATIONS } from "@/lib/nexus/calendar";
import { fmt, money } from "@/lib/nexus/money";
import {
  ALL_RULES,
  determineVat,
  JURISDICTIONS,
  VAT_RULES,
  type Jurisdiction,
} from "@/lib/nexus/rules";
import { CUR, TODAY } from "@/lib/nexus/seed";
import { dailySales, deadlines, vatForPeriod } from "@/lib/nexus/selectors";
import { useNexus, type Filing } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/compliance")({
  head: () => ({ meta: [{ title: "Compliance hub — NEXUS ERP" }] }),
  component: Compliance,
});

type Tab = "calendar" | "changes" | "einvoice" | "notices" | "coverage";
const g = (n: number) => fmt(n, CUR);
const FLOW: Filing["status"][] = [
  "not-started",
  "draft",
  "review",
  "approved",
  "submitted",
  "acknowledged",
];
const FLOW_LABEL: Record<Filing["status"], string> = {
  "not-started": "Not started",
  draft: "Draft",
  review: "In review",
  approved: "Approved",
  submitted: "Submitted",
  acknowledged: "Acknowledged",
};

function Compliance() {
  const { state } = useNexus();
  const [tab, setTab] = useState<Tab>("calendar");
  const dl = useMemo(() => deadlines(state), [state]);
  const open = dl.filter(
    (d) => d.filing.status !== "acknowledged" && d.filing.status !== "submitted",
  );
  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="CH"
        eyebrow="Compliance & Statutory Filing Hub · JaeLux Ghana Ltd (TIN C0012345678)"
        title="Compliance hub"
        description="Every legal obligation in one place. Returns are drafted from the ledger, checked, approved and filed, with the evidence kept for the auditor."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Filings to do"
          value={String(open.length)}
          tone={open.some((o) => o.daysLeft < 7) ? "warning" : "default"}
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <Stat
          label="Next deadline"
          value={open[0]?.deadline.due ?? "—"}
          hint={open[0]?.obligation.title}
        />
        <Stat label="Missed deadlines (2026)" value="0" tone="success" />
        <Stat label="Rule changes to review" value="1" hint="Ghana VAT reform" tone="warning" />
      </div>
      <Tabs
        label="Compliance views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "calendar", label: "Calendar & filings", count: open.length },
          { id: "changes", label: "Rule changes", count: 1 },
          { id: "einvoice", label: "E-VAT monitor" },
          { id: "notices", label: "Authority inbox", count: 1 },
          { id: "coverage", label: "Coverage" },
        ]}
      />
      {tab === "calendar" && <Calendar />}
      {tab === "changes" && <Changes />}
      {tab === "einvoice" && <EInvoice />}
      {tab === "notices" && <Notices />}
      {tab === "coverage" && <Coverage />}
    </div>
  );
}

function Calendar() {
  const { state, dispatch } = useNexus();
  const dl = useMemo(() => deadlines(state), [state]);
  const [openVat, setOpenVat] = useState(false);
  return (
    <>
      <Panel
        title="Statutory calendar · Ghana"
        subtitle="Built from the entity's registrations (VAT, PAYE, SSNIT, WHT). Deadlines move past weekends and public holidays."
        bodyClass="p-0"
      >
        <ul className="divide-y divide-border">
          {dl.map((d) => {
            const idx = FLOW.indexOf(d.filing.status);
            const late = d.daysLeft < 0 && idx < 4;
            return (
              <li key={d.filing.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div
                  className={cn(
                    "w-16 shrink-0 border p-1 text-center",
                    late
                      ? "border-destructive text-destructive"
                      : d.daysLeft <= 7 && idx < 4
                        ? "border-warning text-warning"
                        : "border-border",
                  )}
                >
                  <p className="font-mono text-[0.6rem] uppercase">
                    {new Date(`${d.deadline.due}T00:00:00Z`).toLocaleString("en-GB", {
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </p>
                  <p className="font-mono text-xl font-bold leading-none">
                    {d.deadline.due.slice(8)}
                  </p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {d.obligation.authority} · {d.obligation.title}{" "}
                    <span className="text-muted-foreground">for {d.filing.period}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {idx >= 4
                      ? `Filed ${d.filing.submittedAt?.slice(0, 10)}${d.filing.ack ? ` · acknowledgement ${d.filing.ack}` : ""}`
                      : `${d.daysLeft} days left`}
                    {d.deadline.moved.length > 0 &&
                      ` · moved from ${d.deadline.nominal} (${d.deadline.moved.join(", ")})`}
                  </p>
                  <ol className="mt-2 flex flex-wrap gap-1" aria-label="Filing progress">
                    {FLOW.slice(1).map((s, i) => (
                      <li
                        key={s}
                        className={cn("h-1.5 w-10", i + 1 <= idx ? "bg-success" : "bg-border")}
                        title={FLOW_LABEL[s]}
                      >
                        <span className="sr-only">
                          {FLOW_LABEL[s]} {i + 1 <= idx ? "done" : "to do"}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <Badge
                  tone={
                    idx >= 5 ? "success" : idx >= 4 ? "primary" : late ? "destructive" : "warning"
                  }
                >
                  {FLOW_LABEL[d.filing.status]}
                </Badge>
                {d.obligation.kind === "vat" && d.filing.status !== "acknowledged" && (
                  <button
                    onClick={() => setOpenVat(true)}
                    className="h-10 bg-primary px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-primary-foreground"
                  >
                    Open return
                  </button>
                )}
                {d.obligation.kind !== "vat" && idx < 4 && idx >= 0 && (
                  <button
                    onClick={() =>
                      report(
                        dispatch({
                          type: "fileReturn",
                          id: d.filing.id,
                          to: FLOW[Math.min(idx + 1, 4)]!,
                        }),
                      )
                    }
                    className="h-10 border border-border px-3 text-xs hover:border-primary"
                  >
                    {idx === 0
                      ? "Draft from payroll"
                      : `Move to ${FLOW_LABEL[FLOW[idx + 1]!].toLowerCase()}`}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="Public holidays applied" subtitle="Local calendars per entity (IN-18)">
        <p className="text-sm text-muted-foreground">
          {Object.entries(HOLIDAYS.GH)
            .filter(([d]) => d >= "2026-12-01")
            .map(([d, n]) => `${d.slice(5)} ${n}`)
            .join(" · ")}
        </p>
      </Panel>
      {openVat && <VatReturn onClose={() => setOpenVat(false)} />}
    </>
  );
}

function VatReturn({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useNexus();
  const filing = state.filings.find((f) => f.obligation === "gh.vat" && f.period === "2026-11")!;
  const v = vatForPeriod(state, "2026-11");
  const rule = VAT_RULES.find((r) => r.id === "gh.vat.standard" && r.version === "2026.1")!;
  const idx = FLOW.indexOf(filing.status);
  const sales = state.ledger.entries
    .filter((e) => e.period === "2026-11" && e.lines.some((l) => l.account === "4000"))
    .reduce(
      (s, e) =>
        s + e.lines.filter((l) => l.account === "4000").reduce((t, l) => t + l.credit - l.debit, 0),
      0,
    );
  const boxes = [
    { box: "1", label: "Standard-rated supplies (net)", amount: sales },
    { box: "2", label: "Output VAT 15%", amount: v.output.VAT },
    { box: "3", label: "NHIL 2.5%", amount: v.output.NHIL },
    { box: "4", label: "GETFund levy 2.5%", amount: v.output.GETF },
    { box: "5", label: "Total output tax", amount: v.totalOutput },
    { box: "6", label: "Input tax recoverable", amount: v.input },
    {
      box: "7",
      label: v.net >= 0 ? "Net tax payable" : "Credit carried forward",
      amount: Math.abs(v.net),
    },
  ];
  const evidence = {
    filing: filing.id,
    obligation: "gh.vat",
    period: "2026-11",
    rule: `${rule.id}@${rule.version}`,
    legalRef: rule.legalRef,
    boxes,
    sourceEntries: state.ledger.entries.filter((e) => e.period === "2026-11").map((e) => e.number),
    approvals: state.audit
      .filter((a) => a.subject === filing.id)
      .map((a) => ({ seq: a.seq, summary: a.summary, hash: a.hash })),
  };
  const evidenceHash = sha256(canonical(evidence));
  const next = (to: Filing["status"]) =>
    report(dispatch({ type: "fileReturn", id: filing.id, to }));
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title="VAT, NHIL & GETFund return · November 2026"
      description={`Due ${deadlines(state).find((d) => d.filing.id === filing.id)?.deadline.due} · GRA · rule ${rule.id} v${rule.version}`}
      wide
    >
      <div className="space-y-4">
        <Note tone="warning">
          Rule pack awaiting sign-off by a Ghanaian tax professional. Review the figures before
          submitting.
        </Note>
        <Panel
          title="Return boxes"
          subtitle={`Drafted from ${v.entries} November ledger entries. Each box drills to its transactions.`}
          actions={
            <AiNote
              label="Traced"
              reason="Every box is summed from November postings to the tax control accounts (2100 VAT, 2110 NHIL, 2120 GETFund, 1300 input tax). Each posting was taxed by the rule version in force on its business date, and the entry numbers are listed in the evidence pack."
              sources={["2100", "2110", "2120", "1300", rule.id]}
              compact
            />
          }
          bodyClass="p-2"
        >
          <DataTable
            columns={["Box", "Description", "GHS"]}
            align={["left", "left", "right"]}
            rows={boxes.map((b) => [
              <span className="font-mono">{b.box}</span>,
              b.label,
              <Amount minor={b.amount} className={b.box === "7" ? "font-bold text-primary" : ""} />,
            ])}
          />
        </Panel>
        <Panel
          title="Workflow"
          subtitle="Draft → review → approve → submit → acknowledgement (CH-02)"
        >
          <ol className="flex flex-wrap gap-2 text-xs">
            {FLOW.slice(1).map((s, i) => (
              <li
                key={s}
                className={cn(
                  "flex items-center gap-1 border px-2 py-1",
                  i + 1 <= idx
                    ? "border-success text-success"
                    : i + 1 === idx + 1
                      ? "border-primary text-primary"
                      : "border-border text-muted-foreground",
                )}
              >
                {i + 1 <= idx && <CheckCircle2 className="h-3 w-3" />}
                {FLOW_LABEL[s]}
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            {filing.status === "draft" && (
              <>
                <button
                  onClick={() => next("review")}
                  className="h-11 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
                >
                  Send for review
                </button>
                <button
                  onClick={() => {
                    report({
                      ok: true,
                      message:
                        "Sent to your accountant (Owusu & Partners) for sign-off with time-limited, read-only access (CH-09).",
                    });
                    next("review");
                  }}
                  className="inline-flex h-11 items-center gap-2 border border-border px-3 text-xs hover:border-primary"
                >
                  <Mail className="h-4 w-4" />
                  Route to external accountant
                </button>
              </>
            )}
            {filing.status === "review" && (
              <button
                onClick={() => next("approved")}
                className="h-11 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
              >
                Approve return
              </button>
            )}
            {filing.status === "approved" && (
              <button
                onClick={() => next("submitted")}
                className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
              >
                <Send className="h-4 w-4" />
                Submit to GRA
              </button>
            )}
            {filing.status === "submitted" && (
              <button
                onClick={() => next("acknowledged")}
                className="h-11 border border-border px-3 text-xs"
              >
                Record acknowledgement
              </button>
            )}
            {filing.status === "acknowledged" && (
              <Badge tone="success">Acknowledged · {filing.ack}</Badge>
            )}
          </div>
        </Panel>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Evidence pack
            </span>
          }
          subtitle="Inputs, rule versions, legal references, approvals and receipt, hashed into the audit anchor (CH-10)"
        >
          <p className="break-all font-mono text-xs text-muted-foreground">
            SHA-256 {evidenceHash}
          </p>
          <button
            onClick={() => {
              const blob = new Blob(
                [JSON.stringify({ ...evidence, sha256: evidenceHash }, null, 2)],
                { type: "application/json" },
              );
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "evidence-gh-vat-2026-11.json";
              a.click();
            }}
            className="mt-3 inline-flex h-10 items-center gap-2 border border-border px-3 text-xs hover:border-primary"
          >
            <Download className="h-4 w-4" />
            Download evidence pack
          </button>
        </Panel>
      </div>
    </Drawer>
  );
}

/** Impact analysis by replaying real transactions under the old and new rule (CH-07, CH-D07). No ledger data changes. */
function Changes() {
  const { state } = useNexus();
  const days = dailySales(state).filter((d) => d.date >= "2026-12-01");
  const oldRule = VAT_RULES.find((r) => r.version === "2023.1")!;
  const newRule = VAT_RULES.find((r) => r.version === "2026.1")!;
  const replay = days.map((d) => {
    const a = determineVat({
      jurisdiction: "GH",
      amount: money(d.gross, CUR),
      date: "2025-12-31",
      inclusive: true,
    });
    const b = determineVat({
      jurisdiction: "GH",
      amount: money(d.gross, CUR),
      date: d.date,
      inclusive: true,
    });
    return { date: d.date, gross: d.gross, oldTax: a.tax.minor, newTax: b.tax.minor };
  });
  const oldT = replay.reduce((s, r) => s + r.oldTax, 0);
  const newT = replay.reduce((s, r) => s + r.newTax, 0);
  return (
    <div className="space-y-4">
      <Panel
        title="Ghana VAT reform · in effect 1 January 2026"
        subtitle={`${oldRule.id} v${oldRule.version} → v${newRule.version} · ${newRule.legalRef}`}
        actions={<Badge tone="warning">review pending</Badge>}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="border border-border p-3 text-sm">
            <p className="label-mono mb-2">Before (v{oldRule.version})</p>
            <ul className="space-y-1">
              {oldRule.components.map((c) => (
                <li key={c.code}>
                  {c.label} {(c.rate / 10_000).toFixed(1)}% on{" "}
                  {c.base === "net" ? "net value" : "net value plus levies"}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted-foreground">Effective rate 21.9% (cascading).</p>
          </div>
          <div className="border border-primary/50 bg-primary/5 p-3 text-sm">
            <p className="label-mono mb-2 text-primary">After (v{newRule.version})</p>
            <ul className="space-y-1">
              {newRule.components.map((c) => (
                <li key={c.code}>
                  {c.label} {(c.rate / 10_000).toFixed(1)}% on net value
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted-foreground">
              COVID-19 levy removed; no cascade. Effective rate 20%.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="border border-border p-3">
            <p className="label-mono">Tax under old rule</p>
            <p className="font-mono text-lg font-bold">{g(oldT)}</p>
          </div>
          <div className="border border-border p-3">
            <p className="label-mono">Tax under new rule</p>
            <p className="font-mono text-lg font-bold">{g(newT)}</p>
          </div>
          <div className="border border-success/50 p-3">
            <p className="label-mono">Difference</p>
            <p className="font-mono text-lg font-bold text-success">{g(oldT - newT)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Replayed {replay.length} days of December sales (golden replay). Shelf prices are
          tax-inclusive, so the saving stays with you as margin unless you lower prices. Affected:
          POS rules bundle, B2B invoice template, VAT return layout. No ledger data was changed by
          this analysis.
        </p>
      </Panel>
      <Panel title="Regulatory change feed" bodyClass="p-0">
        <ul className="divide-y divide-border text-sm">
          {[
            {
              j: "NG",
              t: "Nigeria Tax Act 2025 in force",
              d: "2026-01-01",
              s: "New personal income tax bands; consolidated relief allowance replaced by rent relief. NEXUS payroll updated (ng.pit v2026.1).",
              st: "live",
            },
            {
              j: "GH",
              t: "Ghana VAT reform",
              d: "2026-01-01",
              s: "COVID-19 levy abolished; NHIL and GETFund charged alongside VAT. Impact analysis above.",
              st: "review",
            },
            {
              j: "KE",
              t: "Kenya eTIMS invoice validation",
              d: "2026-07-01",
              s: "Expense deductions require eTIMS-validated invoices. Coverage tier B: monitored, not automated.",
              st: "info",
            },
          ].map((c) => (
            <li key={c.t} className="flex gap-3 px-4 py-3">
              <span className="text-xl" aria-hidden>
                {JURISDICTIONS[c.j as Jurisdiction].flag}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {c.t} <span className="font-mono text-xs text-muted-foreground">from {c.d}</span>
                </span>
                <span className="text-muted-foreground">{c.s}</span>
              </span>
              <Badge tone={c.st === "live" ? "success" : c.st === "review" ? "warning" : "muted"}>
                {c.st}
              </Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function EInvoice() {
  const { state } = useNexus();
  const signed = state.receipts.filter((r) => r.fiscal.status === "signed").length;
  const queued = state.receipts.filter((r) => r.fiscal.status === "queued").length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Signed by GRA E-VAT · today" value={String(1240 + signed)} tone="success" />
        <Stat
          label="Queued offline"
          value={String(queued)}
          hint="upload on reconnection"
          tone={queued ? "warning" : "default"}
        />
        <Stat label="Rejected · 30 days" value="3" hint="all corrected in one click" />
      </div>
      <Panel title="Recent fiscal documents" bodyClass="p-2">
        {state.receipts.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No sales on this register today yet. Each POS receipt is signed by the E-VAT system, or
            queued with its sequence number when offline (PS-D05).
          </p>
        ) : (
          <DataTable
            columns={["Receipt", "Time", "Total", "Fiscal status", "Code"]}
            align={["left", "left", "right", "left", "left"]}
            rows={state.receipts
              .slice(0, 20)
              .map((r) => [
                <span className="font-mono text-xs">{r.number}</span>,
                new Date(r.at).toLocaleTimeString("en-GH"),
                <Amount minor={r.tax.gross.minor} className="text-xs" />,
                <Badge tone={r.fiscal.status === "signed" ? "success" : "warning"}>
                  {r.fiscal.status}
                </Badge>,
                <span className="font-mono text-xs">{r.fiscal.code}</span>,
              ])}
          />
        )}
      </Panel>
      <Panel title="Rejections · guided correction" subtitle="Example from 9 Dec">
        <Note>
          INV-2026-0409 was rejected: buyer TIN “P00l2345678” failed the checksum (letter l instead
          of digit 1). NEXUS proposed the corrected TIN from the customer master record; resubmitted
          and accepted in 40 seconds.
        </Note>
      </Panel>
    </div>
  );
}

function Notices() {
  const [confirmed, setConfirmed] = useState(false);
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Inbox className="h-4 w-4" />
          Authority correspondence
        </span>
      }
      subtitle="Read by NEXUS, summarised and linked to the right filing. Deadlines are set only after a person confirms them (CH-D08)."
    >
      <article className="space-y-3 border border-border p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">Query</Badge>
          <span className="font-medium">
            GRA Large & Medium Taxpayer Office · Ref GRA/LTO/Q/2026/11872
          </span>
          <span className="font-mono text-xs text-muted-foreground">received 12 Dec</span>
        </div>
        <p className="text-sm">
          <b>Summary:</b> GRA asks for supporting invoices for input tax of GHS 4,310.40 claimed in
          the October 2026 return, from two suppliers. Response requested within 14 days of the
          letter date (9 Dec).
        </p>
        <AiNote
          label="Summary"
          confidence={0.93}
          reason="Extracted from the scanned PDF letter. The response deadline is computed as 9 Dec + 14 days = 23 Dec 2026. Supplier names matched to Kasapreko Distributors and Unilever Ghana in your records."
          sources={["Letter PDF p.1 ¶2", "VAT-2026-10 return", "PO-0914", "PO-0921"]}
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Proposed response deadline: <b className="font-mono">2026-12-23</b>
          </span>
          {confirmed ? (
            <Badge tone="success">confirmed · on calendar</Badge>
          ) : (
            <button
              onClick={() => {
                setConfirmed(true);
                report({
                  ok: true,
                  message:
                    "Deadline confirmed and added to the statutory calendar. The evidence pack for October VAT is attached to the reply draft.",
                });
              }}
              className="inline-flex h-10 items-center gap-1 bg-primary px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-primary-foreground"
            >
              <FileCheck2 className="h-4 w-4" />
              Confirm deadline
            </button>
          )}
        </div>
      </article>
    </Panel>
  );
}

function Coverage() {
  const rows: { j: Jurisdiction; vat: string; payroll: string; einv: string }[] = [
    {
      j: "GH",
      vat: "Automated: draft, check, file",
      payroll: "Native: PAYE, SSNIT",
      einv: "GRA E-VAT adapter · sandbox certification",
    },
    {
      j: "NG",
      vat: "Automated: draft, check, file",
      payroll: "Native: PAYE, pension, NHF",
      einv: "NRS e-invoicing · sandbox certification",
    },
    { j: "KE", vat: "Drafted; filed by you", payroll: "Next release", einv: "eTIMS monitored" },
    { j: "ZA", vat: "Drafted; filed by you", payroll: "Next release", einv: "Not required" },
  ];
  return (
    <div className="space-y-4">
      <Panel
        title="Coverage statement"
        subtitle="What NEXUS automates in each country and what stays manual (CH-08)"
        bodyClass="p-2 overflow-x-auto"
      >
        <DataTable
          columns={["Country", "Tier", "Indirect tax", "Payroll", "E-invoicing"]}
          rows={rows.map((r) => [
            `${JURISDICTIONS[r.j].flag} ${JURISDICTIONS[r.j].name}`,
            <Badge tone={JURISDICTIONS[r.j].tier === "A" ? "success" : "warning"}>
              Tier {JURISDICTIONS[r.j].tier}
            </Badge>,
            r.vat,
            r.payroll,
            r.einv,
          ])}
        />
        <p className="p-2 text-xs text-muted-foreground">
          <Term explain="Tier A: rules maintained by NEXUS, changes live within 14 days, filing automated. Tier B: rules maintained, filing prepared for you. Tier C: monitoring only.">
            What do tiers mean?
          </Term>
        </p>
      </Panel>
      <Panel
        title="Rules registry"
        subtitle="Every rule has jurisdiction, effective dates, legal reference, owner and status (D-13)"
        bodyClass="p-2 overflow-x-auto"
      >
        <DataTable
          columns={["Rule", "Version", "From", "To", "Owner", "Status"]}
          rows={ALL_RULES.map((r) => [
            r.title,
            <span className="font-mono text-xs">{r.version}</span>,
            r.effectiveFrom,
            r.effectiveTo ?? "—",
            <span className="text-xs">{r.owner}</span>,
            <Badge tone={r.verified ? "success" : "warning"}>
              {r.verified ? "verified" : "awaiting sign-off"}
            </Badge>,
          ])}
        />
      </Panel>
      <Panel title="Obligations engine">
        <p className="text-sm text-muted-foreground">
          <Radio className="mr-1 inline h-4 w-4" />
          {OBLIGATIONS.length} obligation rules loaded across Ghana and Nigeria. Each produces
          deadlines through the holiday-aware calendar engine.
        </p>
      </Panel>
    </div>
  );
}

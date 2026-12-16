import { createFileRoute } from "@tanstack/react-router";
import {
  Anchor,
  Bot,
  CheckCircle2,
  Download,
  Fingerprint,
  Hash,
  KeyRound,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Badge,
  ChartFrame,
  DataTable,
  Drawer,
  Note,
  PageHeader,
  Panel,
  Stat,
  Tabs,
  chartColors,
  report,
  tooltipStyle,
} from "@/components/nexus/kit";
import {
  anchorBatches,
  merkleProof,
  verifyChain,
  verifyProof,
  type AuditEvent,
} from "@/lib/nexus/audit";
import { fmt } from "@/lib/nexus/money";
import { CUR } from "@/lib/nexus/seed";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/audit")({
  head: () => ({ meta: [{ title: "Audit & trust — NEXUS ERP" }] }),
  component: Audit,
});

type Tab = "trail" | "anchor" | "controls" | "auditor";
const BATCH = 16;

function Audit() {
  const { state } = useNexus();
  const [tab, setTab] = useState<Tab>("trail");
  const check = useMemo(() => verifyChain(state.audit), [state.audit]);
  const batches = useMemo(() => anchorBatches(state.audit, BATCH), [state.audit]);
  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="RA"
        eyebrow="Risk, Audit & Internal Control · audit anchor"
        title="Audit & trust"
        description="Every change is a hashed event linked to the one before it. Batches are reduced to a Merkle root and anchored on a public chain, so anyone can prove the records were not altered. Only hashes leave NEXUS."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Audit events" value={state.audit.length.toLocaleString()} />
        <Stat
          label="Chain integrity"
          value={check.ok ? "Intact" : `Broken at #${check.brokenAt}`}
          tone={check.ok ? "success" : "destructive"}
          icon={
            check.ok ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />
          }
        />
        <Stat
          label="Anchored batches"
          value={`${batches.filter((b) => b.status === "anchored").length} / ${batches.length}`}
          hint={`${BATCH} events per batch`}
        />
        <Stat label="Control tests" value="7" hint="run continuously" />
      </div>
      <Tabs
        label="Audit views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "trail", label: "Audit trail" },
          { id: "anchor", label: "Chain anchors" },
          { id: "controls", label: "Continuous controls" },
          { id: "auditor", label: "Auditor workspace" },
        ]}
      />
      {tab === "trail" && <Trail />}
      {tab === "anchor" && <Anchors />}
      {tab === "controls" && <Controls />}
      {tab === "auditor" && <Auditor />}
    </div>
  );
}

function Trail() {
  const { state } = useNexus();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | "person" | "agent" | "system">("all");
  const [open, setOpen] = useState<AuditEvent | null>(null);
  const [tamper, setTamper] = useState<{
    seq: number;
    result: ReturnType<typeof verifyChain>;
  } | null>(null);
  const rows = useMemo(
    () =>
      [...state.audit]
        .reverse()
        .filter(
          (e) =>
            (kind === "all" || e.actor.kind === kind) &&
            (!q ||
              `${e.type} ${e.summary} ${e.subject} ${e.actor.name}`
                .toLowerCase()
                .includes(q.toLowerCase())),
        )
        .slice(0, 200),
    [state.audit, q, kind],
  );
  const simulate = () => {
    const i = Math.floor(state.audit.length * 0.4);
    const forged = state.audit.map((e, j) =>
      j === i ? { ...e, summary: e.summary.replace(/\d/, "9") + " (edited)" } : e,
    );
    setTamper({ seq: state.audit[i]!.seq, result: verifyChain(forged) });
  };
  return (
    <div className="space-y-4">
      <Panel
        title="Tamper test"
        subtitle="Try to secretly change one past event and see what verification says"
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={simulate}
            className="h-10 border border-border px-3 text-xs hover:border-destructive"
          >
            Edit an event in a copy of the trail
          </button>
          {tamper &&
            (tamper.result.ok ? (
              <Badge tone="destructive">not detected</Badge>
            ) : (
              <span className="flex items-center gap-2 text-sm text-success">
                <CheckCircle2 className="h-4 w-4" />
                Detected: {tamper.result.reason}
              </span>
            ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          The real trail is untouched. Changing any character changes that event's hash, which no
          longer matches the next event's link.
        </p>
      </Panel>
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-border p-3">
          <label className="relative min-w-48 flex-1">
            <Search
              className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <span className="sr-only">Search the audit trail</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search events, people, documents"
              className="h-10 w-full border border-input bg-surface pl-8 pr-2 text-sm"
            />
          </label>
          <select
            aria-label="Actor type"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="h-10 border border-input bg-surface px-2 text-sm"
          >
            <option value="all">All actors</option>
            <option value="person">People</option>
            <option value="agent">Agents</option>
            <option value="system">System</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {["#", "When", "Event", "Actor", "Hash"].map((h) => (
                  <th key={h} className="label-mono px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr
                  key={e.seq}
                  onClick={() => setOpen(e)}
                  className="cursor-pointer border-b border-border/50 hover:bg-secondary/40"
                >
                  <td className="px-3 py-2 font-mono text-xs">{e.seq}</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {e.at.slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="max-w-md px-3 py-2">
                    <Badge tone="muted">{e.type}</Badge>{" "}
                    <span className="line-clamp-1">{e.summary}</span>
                  </td>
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
                  <td className="px-3 py-2 font-mono text-[0.65rem] text-muted-foreground">
                    {e.hash.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {open && <EventDrawer ev={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function EventDrawer({ ev, onClose }: { ev: AuditEvent; onClose: () => void }) {
  const { state } = useNexus();
  const idx = state.audit.findIndex((e) => e.seq === ev.seq);
  const batchStart = Math.floor(idx / BATCH) * BATCH;
  const slice = state.audit.slice(batchStart, batchStart + BATCH);
  const leaves = slice.map((e) => e.hash);
  const batch = anchorBatches(state.audit, BATCH)[Math.floor(idx / BATCH)];
  const proof = merkleProof(leaves, idx - batchStart);
  const ok = batch ? verifyProof(ev.hash, proof, batch.root) : false;
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Event #${ev.seq} · ${ev.type}`}
      description={ev.summary}
      wide
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">When</dt>
          <dd className="font-mono text-xs">{ev.at}</dd>
          <dt className="text-muted-foreground">Actor</dt>
          <dd>
            {ev.actor.name} ({ev.actor.kind})
            {ev.actor.delegatedBy ? ` on behalf of ${ev.actor.delegatedBy}` : ""}
          </dd>
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="font-mono text-xs">{ev.subject}</dd>
          <dt className="text-muted-foreground">Rule version</dt>
          <dd className="font-mono text-xs">{ev.ruleVersion ?? "—"}</dd>
          <dt className="text-muted-foreground">Correlation</dt>
          <dd className="font-mono text-xs">{ev.correlationId}</dd>
          <dt className="text-muted-foreground">Payload hash</dt>
          <dd className="break-all font-mono text-xs">{ev.payloadHash}</dd>
          <dt className="text-muted-foreground">Previous hash</dt>
          <dd className="break-all font-mono text-xs">{ev.prevHash}</dd>
          <dt className="text-muted-foreground">Event hash</dt>
          <dd className="break-all font-mono text-xs text-primary">{ev.hash}</dd>
        </dl>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Anchor className="h-4 w-4" />
              Inclusion proof
            </span>
          }
          subtitle={
            batch ? `Batch ${batch.id} · root ${batch.root.slice(0, 16)}… · ${batch.status}` : ""
          }
        >
          <ol className="space-y-1 font-mono text-[0.65rem]">
            {proof.map((p, i) => (
              <li key={i} className="break-all">
                {i + 1}. hash with {p.left ? "left" : "right"} sibling {p.sibling.slice(0, 24)}…
              </li>
            ))}
          </ol>
          <p
            className={cn(
              "mt-3 flex items-center gap-2 text-sm",
              ok ? "text-success" : "text-destructive",
            )}
          >
            {ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {ok ? "Proof verifies against the anchored Merkle root." : "Proof does not verify."}
          </p>
          {batch?.tx && (
            <p className="mt-1 break-all text-xs text-muted-foreground">
              Anchor transaction {batch.tx} on {batch.chain}
            </p>
          )}
        </Panel>
        <Note>
          The business content (amounts, names) stays in NEXUS under your tenant key. Only the hash
          above is anchored, so the chain holds no personal or financial data (D-28).
        </Note>
      </div>
    </Drawer>
  );
}

function Anchors() {
  const { state } = useNexus();
  const batches = useMemo(() => [...anchorBatches(state.audit, BATCH)].reverse(), [state.audit]);
  return (
    <Panel
      title="Anchored batches"
      subtitle="Merkle roots published to the chain. Anchoring delays never block business; a backlog raises an alert."
      bodyClass="p-2 overflow-x-auto"
    >
      <DataTable
        columns={["Batch", "Events", "Merkle root", "Anchored", "Transaction", "Status"]}
        rows={batches.map((b) => [
          <span className="font-mono text-xs">{b.id}</span>,
          `#${b.from}–${b.to}`,
          <span className="font-mono text-[0.65rem]">{b.root.slice(0, 20)}…</span>,
          <span className="font-mono text-xs">{b.anchoredAt.slice(0, 16).replace("T", " ")}</span>,
          <span className="font-mono text-[0.65rem]">{b.tx ? `${b.tx.slice(0, 14)}…` : "—"}</span>,
          <Badge tone={b.status === "anchored" ? "success" : "warning"}>
            {b.status === "anchored" ? "anchored" : "filling"}
          </Badge>,
        ])}
      />
    </Panel>
  );
}

/** Continuous control monitoring (RA-03, RA-08): tests run over live ledger data. */
function Controls() {
  const { state } = useNexus();
  const entries = state.ledger.entries;
  const results = useMemo(() => {
    const payments = entries.filter((e) => e.source.type === "SupplierPayment");
    const dupKey = new Map<string, string[]>();
    for (const p of payments) {
      const k = `${p.date}|${p.lines[0]?.debit}|${p.memo.replace(/ for .*/, "")}`;
      dupKey.set(k, [...(dupKey.get(k) ?? []), p.number]);
    }
    const dups = [...dupKey.values()].filter((v) => v.length > 1);
    const sod = entries.filter((e) => e.approvedBy && e.approvedBy === e.preparedBy);
    const manualRound = entries.filter(
      (e) =>
        e.actor.kind === "person" &&
        e.source.type === "ManualJournal" &&
        e.lines.some((l) => l.debit > 0 && l.debit % 100_000 === 0),
    );
    const weekend = entries.filter(
      (e) =>
        e.actor.kind === "person" &&
        [0, 6].includes(new Date(`${e.date}T00:00:00Z`).getUTCDay()) &&
        e.source.type === "ManualJournal",
    );
    const lockedPost = entries.filter(
      (e) => state.ledger.periods[e.period] === "locked" && e.postedAt > "2026-11-20T16:00:00Z",
    );
    return [
      {
        id: "C-01",
        name: "Duplicate supplier payments",
        desc: "Same supplier, amount and day",
        hits: dups.length,
        detail: dups.map((d) => d.join(" & ")).join("; "),
      },
      {
        id: "C-02",
        name: "Preparer approved own entry",
        desc: "Segregation of duties",
        hits: sod.length,
        detail: sod.map((e) => e.number).join(", "),
      },
      {
        id: "C-03",
        name: "Postings into locked periods",
        desc: "After the lock date",
        hits: lockedPost.length,
        detail: lockedPost.map((e) => e.number).join(", "),
      },
      {
        id: "C-04",
        name: "Round-amount manual journals",
        desc: "Manual entries in exact thousands",
        hits: manualRound.length,
        detail: manualRound.map((e) => e.number).join(", "),
      },
      {
        id: "C-05",
        name: "Weekend manual journals",
        desc: "By people, not agents",
        hits: weekend.length,
        detail: weekend.map((e) => e.number).join(", "),
      },
      {
        id: "C-06",
        name: "Unverified bank-detail changes",
        desc: "Waiting for callback",
        hits: state.approvals.filter((a) => a.requiresCallback && a.status === "pending").length,
        detail: "Kasapreko Distributors (AP-1042)",
      },
      {
        id: "C-07",
        name: "Documents with hidden instructions",
        desc: "Prompt-injection attempts",
        hits: state.docs.filter(
          (d) => d.flags.some((f) => f.kind === "injection") && d.status === "review",
        ).length,
        detail: "Global Office Supplies (DOC-5520)",
      },
    ];
  }, [entries, state.ledger.periods, state.approvals, state.docs]);

  // Benford's law on first digits of posting amounts
  const benford = useMemo(() => {
    const counts = Array(10).fill(0) as number[];
    let n = 0;
    for (const e of entries)
      for (const l of e.lines) {
        const v = l.debit || l.credit;
        if (v >= 1000) {
          const d = Number(String(v)[0]);
          counts[d] = (counts[d] ?? 0) + 1;
          n++;
        }
      }
    return Array.from({ length: 9 }, (_, i) => ({
      digit: String(i + 1),
      observed: Math.round(((counts[i + 1] ?? 0) / n) * 1000) / 10,
      expected: Math.round(Math.log10(1 + 1 / (i + 1)) * 1000) / 10,
    }));
  }, [entries]);
  const mad = benford.reduce((s, b) => s + Math.abs(b.observed - b.expected), 0) / 9 / 100;

  return (
    <div className="space-y-4">
      <Panel
        title="Control tests · last run just now"
        subtitle={`${results.length} tests over ${entries.length} entries, approvals and documents. Each exception links to the records that raised it.`}
        bodyClass="p-0"
      >
        <ul className="divide-y divide-border">
          {results.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              {r.hits ? (
                <ShieldAlert className="h-5 w-5 text-warning" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-success" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {r.name} <span className="font-mono text-xs text-muted-foreground">{r.id}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.desc}
                  {r.hits ? ` · ${r.detail}` : ""}
                </p>
              </div>
              <Badge tone={r.hits ? "warning" : "success"}>
                {r.hits ? `${r.hits} exception${r.hits > 1 ? "s" : ""}` : "pass"}
              </Badge>
            </li>
          ))}
        </ul>
      </Panel>
      <ChartFrame
        title="Benford's law · first digit of every posting"
        summary={`Mean absolute deviation ${mad.toFixed(4)}: ${mad < 0.012 ? "close conformity, no sign of invented numbers" : mad < 0.015 ? "acceptable conformity" : "nonconformity; review manual entries"}.`}
        table={{
          columns: ["First digit", "Observed %", "Expected %"],
          rows: benford.map((b) => [b.digit, b.observed, b.expected]),
        }}
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={benford}>
              <CartesianGrid stroke={chartColors.grid} strokeDasharray="2 4" vertical={false} />
              <XAxis
                dataKey="digit"
                tick={{ fill: chartColors.muted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: chartColors.muted, fontSize: 11 }}
                width={32}
                unit="%"
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="observed" fill={chartColors.primary} opacity={0.75} name="Observed" />
              <Line
                dataKey="expected"
                stroke={chartColors.warning}
                strokeWidth={2}
                dot={{ r: 3 }}
                name="Benford expected"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartFrame>
    </div>
  );
}

/** Auditor workspace (AC-19, RA-11): time-limited read-only access and reproducible sampling (RA-D05). */
function Auditor() {
  const { state } = useNexus();
  const [seed, setSeed] = useState(20261216);
  const [size, setSize] = useState(25);
  const sample = useMemo(() => {
    let a = seed;
    const rnd = () => {
      a = (a * 1664525 + 1013904223) % 4294967296;
      return a / 4294967296;
    };
    const pool = [...state.ledger.entries];
    const out: typeof pool = [];
    while (out.length < Math.min(size, pool.length))
      out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
    return out.sort((x, y) => (x.number < y.number ? -1 : 1));
  }, [seed, size, state.ledger.entries]);
  return (
    <div className="space-y-4">
      <Panel
        title={
          <span className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            External auditor access
          </span>
        }
        subtitle="Read-only, time-limited, every view logged"
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="border border-border px-3 py-2">
            Owusu & Partners Chartered Accountants · audit FY2026
          </span>
          <button
            onClick={() =>
              report({
                ok: true,
                message: "Invitation sent. Access is read-only and expires on 31 March 2027.",
              })
            }
            className="inline-flex h-10 items-center gap-2 bg-primary px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-primary-foreground"
          >
            <Fingerprint className="h-4 w-4" />
            Grant access until 31 Mar 2027
          </button>
        </div>
      </Panel>
      <Panel
        title="Statistical sample"
        subtitle="Reproducible: the same seed always draws the same entries"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className="label-mono">Seed</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1)}
              className="mt-1 block h-10 w-40 border border-input bg-surface px-2 font-mono text-sm"
            />
          </label>
          <label>
            <span className="label-mono">Sample size</span>
            <input
              type="number"
              min={5}
              max={100}
              value={size}
              onChange={(e) => setSize(Math.max(5, Math.min(100, Number(e.target.value) || 25)))}
              className="mt-1 block h-10 w-24 border border-input bg-surface px-2 font-mono text-sm"
            />
          </label>
          <button
            onClick={() => {
              const pack = sample.map((e) => ({
                number: e.number,
                date: e.date,
                memo: e.memo,
                lines: e.lines,
                actor: e.actor.name,
                approvedBy: e.approvedBy ?? null,
                rule: e.ruleVersion,
                audit: state.audit.find((a) => a.subject === e.number)?.hash ?? null,
              }));
              const blob = new Blob(
                [
                  JSON.stringify(
                    { seed, size, generatedAt: new Date().toISOString(), entries: pack },
                    null,
                    2,
                  ),
                ],
                { type: "application/json" },
              );
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `audit-sample-${seed}.json`;
              a.click();
            }}
            className="inline-flex h-10 items-center gap-2 border border-border px-3 text-xs hover:border-primary"
          >
            <Download className="h-4 w-4" />
            Export evidence pack
          </button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <DataTable
            columns={["Entry", "Date", "Description", "Amount", "Audit hash"]}
            align={["left", "left", "left", "right", "left"]}
            rows={sample.map((e) => [
              <span className="font-mono text-xs">{e.number}</span>,
              <span className="font-mono text-xs">{e.date}</span>,
              <span className="line-clamp-1 text-xs">{e.memo}</span>,
              <span className="font-mono text-xs">
                {fmt(
                  e.lines.reduce((s, l) => s + l.debit, 0),
                  CUR,
                )}
              </span>,
              <span className="font-mono text-[0.65rem] text-muted-foreground">
                <Hash className="mr-0.5 inline h-3 w-3" />
                {state.audit.find((a) => a.subject === e.number)?.hash.slice(0, 12) ?? "—"}
              </span>,
            ])}
          />
        </div>
      </Panel>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import {
  BadgeCheck,
  Bot,
  CheckCheck,
  Fingerprint,
  History,
  Mail,
  MessageCircle,
  MessageSquare,
  Smartphone,
  User,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  AiNote,
  Amount,
  Badge,
  DataTable,
  Drawer,
  Empty,
  Note,
  PageHeader,
  Panel,
  Tabs,
  report,
} from "@/components/nexus/kit";
import { sha256 } from "@/lib/nexus/audit";
import { accountName } from "@/lib/nexus/ledger";
import { MODULE } from "@/lib/nexus/modules";
import { ME } from "@/lib/nexus/seed";
import { useNexus, type Approval } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/approvals")({
  head: () => ({ meta: [{ title: "Approvals — NEXUS ERP" }] }),
  component: Approvals,
});

type Filter = "pending" | "agent" | "high" | "decided";
const CHANNELS = [
  { id: "app", label: "App", icon: Smartphone },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { id: "email", label: "Email", icon: Mail },
  { id: "sms", label: "SMS", icon: MessageSquare },
] as const;

function Approvals() {
  const { state, dispatch } = useNexus();
  const [filter, setFilter] = useState<Filter>("pending");
  const [open, setOpen] = useState<Approval | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const pending = state.approvals.filter((a) => a.status === "pending");
  const list = useMemo(() => {
    const base =
      filter === "decided" ? state.approvals.filter((a) => a.status !== "pending") : pending;
    if (filter === "agent") return base.filter((a) => a.requester.kind === "agent");
    if (filter === "high") return base.filter((a) => a.risk !== "low");
    return base;
  }, [state.approvals, filter, pending]);
  const bulkable = pending.filter(
    (a) =>
      a.risk === "low" &&
      a.requester.id !== ME.id &&
      !a.requiresCallback &&
      a.action?.kind !== "payrun",
  );

  const bulkApprove = () => {
    let n = 0;
    for (const id of selected) {
      const r = dispatch({ type: "decide", id, decision: "approved", channel: "app (bulk)" });
      if (r.ok) n++;
      else report(r);
    }
    if (n)
      report({
        ok: true,
        message: `${n} low-risk item${n > 1 ? "s" : ""} approved. Each decision is recorded separately in the audit trail.`,
      });
    setSelected([]);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="CA"
        eyebrow="Collaboration & Approvals Hub"
        title="Approvals"
        description="Everything waiting for a decision from every module, with the context to decide in seconds. The same controls apply whether you approve here, on WhatsApp, by email or SMS."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Waiting" value={pending.length} />
        <MiniStat
          label="Proposed by agents"
          value={pending.filter((a) => a.requester.kind === "agent").length}
        />
        <MiniStat
          label="High or medium risk"
          value={pending.filter((a) => a.risk !== "low").length}
        />
        <MiniStat label="Median decision time" value="3m 40s" />
      </div>

      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-2">
          <Tabs
            label="Filter approvals"
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setSelected([]);
            }}
            tabs={[
              { id: "pending", label: "Waiting", count: pending.length },
              { id: "agent", label: "From agents" },
              { id: "high", label: "Higher risk" },
              { id: "decided", label: "Decided", count: state.approvals.length - pending.length },
            ]}
          />
          {filter !== "decided" && bulkable.length > 0 && (
            <div className="flex items-center gap-2 py-2">
              <button
                onClick={() => setSelected(selected.length ? [] : bulkable.map((b) => b.id))}
                className="h-9 border border-border px-2 text-xs hover:border-primary"
              >
                {selected.length ? "Clear" : `Select ${bulkable.length} low-risk`}
              </button>
              <button
                disabled={!selected.length}
                onClick={bulkApprove}
                className="inline-flex h-9 items-center gap-1.5 bg-primary px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Approve {selected.length || ""}
              </button>
            </div>
          )}
        </div>
        {list.length === 0 ? (
          <Empty icon={<BadgeCheck className="h-8 w-8" />} title="Nothing waiting">
            You're all caught up. New requests arrive here and on your chosen channel.
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((a) => {
              const mod = MODULE.get(a.module);
              const canBulk = bulkable.some((b) => b.id === a.id) && filter !== "decided";
              return (
                <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                  {canBulk ? (
                    <input
                      type="checkbox"
                      aria-label={`Select ${a.title}`}
                      checked={selected.includes(a.id)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, a.id]
                            : selected.filter((x) => x !== a.id),
                        )
                      }
                      className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-primary)]"
                    />
                  ) : (
                    <span className="w-5 shrink-0" />
                  )}
                  <button onClick={() => setOpen(a)} className="min-w-0 flex-1 text-left">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{a.title}</span>
                      <Badge
                        tone={
                          a.risk === "high"
                            ? "destructive"
                            : a.risk === "medium"
                              ? "warning"
                              : "muted"
                        }
                      >
                        {a.risk} risk
                      </Badge>
                      {a.status !== "pending" && (
                        <Badge tone={a.status === "approved" ? "success" : "destructive"}>
                          {a.status}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">
                      {a.detail}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {a.requester.kind === "agent" ? (
                          <Bot className="h-3 w-3 text-violet" />
                        ) : (
                          <User className="h-3 w-3" />
                        )}
                        {a.requester.name}
                        {a.requester.delegatedBy ? ` (for ${a.requester.delegatedBy})` : ""}
                      </span>
                      {mod && (
                        <span className="font-mono">
                          {mod.id} · {mod.short}
                        </span>
                      )}
                      <span className="font-mono">{a.id}</span>
                      {a.decidedBy && (
                        <span>
                          Decided by {a.decidedBy} via {a.channel}
                        </span>
                      )}
                    </span>
                  </button>
                  <span className="shrink-0 text-right">
                    {a.amount > 0 ? (
                      <Amount minor={a.amount} className="text-sm font-semibold" />
                    ) : (
                      <span className="text-xs text-muted-foreground">no amount</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {open && (
        <Decide
          approval={state.approvals.find((x) => x.id === open.id) ?? open}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-border bg-card p-3">
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-xl font-bold">{value}</p>
    </div>
  );
}

function Decide({ approval: a, onClose }: { approval: Approval; onClose: () => void }) {
  const { state, dispatch } = useNexus();
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]["id"]>("app");
  const [reason, setReason] = useState("");
  const [callback, setCallback] = useState(false);
  const [stepUp, setStepUp] = useState(false);
  const own = a.requester.id === ME.id;
  const highValue = a.amount >= 1_000_000;
  const token = useMemo(
    () => sha256(`${a.id}|${ME.id}|${a.requestedAt}|single-use`).slice(0, 24),
    [a],
  );
  const history = state.audit
    .filter((e) => e.subject === a.id || (a.action?.kind === "payrun" && e.subject === a.action.id))
    .slice(-6);

  const decide = (decision: "approved" | "rejected") => {
    if (decision === "approved" && highValue && !stepUp) {
      report({
        ok: false,
        error: {
          code: "STEPUP",
          what: "Confirm it's you first.",
          why: "Payments of GHS 10,000 or more need a biometric or code step-up (CA-02).",
          fix: "Tap “Confirm with fingerprint”.",
        },
      });
      return;
    }
    if (decision === "rejected" && !reason.trim()) {
      report({
        ok: false,
        error: {
          code: "REASON",
          what: "Add a short reason for rejecting.",
          why: "The requester sees it and it is kept in the audit trail.",
          fix: "Type a reason, then reject.",
        },
      });
      return;
    }
    const r = dispatch({
      type: "decide",
      id: a.id,
      decision,
      channel: CHANNELS.find((c) => c.id === channel)?.label ?? channel,
      ...(reason ? { reason } : {}),
      callbackVerified: callback,
    });
    if (report(r)) onClose();
  };

  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={a.title}
      description={`${a.id} · requested ${new Date(a.requestedAt).toLocaleString("en-GH")}`}
      wide
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            tone={a.risk === "high" ? "destructive" : a.risk === "medium" ? "warning" : "muted"}
          >
            {a.risk} risk
          </Badge>
          <Badge tone="muted">{MODULE.get(a.module)?.name ?? a.module}</Badge>
          {a.amount > 0 && (
            <span className="font-mono text-2xl font-bold text-primary">
              <Amount minor={a.amount} />
            </span>
          )}
        </div>
        <p className="text-sm">{a.detail}</p>
        {a.agentReasoning && (
          <div className="border border-violet/40 bg-violet/5 p-3 text-sm">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="label-mono flex items-center gap-1.5 text-violet">
                <Bot className="h-3.5 w-3.5" />
                {a.requester.name}'s reasoning
              </span>
              <AiNote
                label="Agent proposal"
                reason={a.agentReasoning}
                sources={a.sources}
                compact
              />
            </div>
            {a.agentReasoning}
          </div>
        )}
        {a.action?.kind === "journal" && (
          <Panel
            title="What will be posted"
            subtitle="Balanced entry, written only if you approve"
            bodyClass="p-2"
          >
            <DataTable
              columns={["Account", "Debit", "Credit"]}
              align={["left", "right", "right"]}
              rows={a.action.lines.map((l) => [
                `${l.account} · ${accountName(l.account)}`,
                l.debit ? <Amount minor={l.debit} /> : "",
                l.credit ? <Amount minor={l.credit} /> : "",
              ])}
            />
          </Panel>
        )}
        {own && a.status === "pending" && (
          <Note tone="warning">
            You raised this request, so you cannot approve it (segregation of duties). You can still
            reject or withdraw it.
          </Note>
        )}
        {a.requiresCallback && a.status === "pending" && (
          <div className="space-y-2 border border-destructive/50 bg-destructive/5 p-3 text-sm">
            <p className="font-semibold">Verify by callback before approving</p>
            <p className="text-muted-foreground">
              Call Kasapreko on the number already on file (
              <span className="font-mono">030 2 ••• 410</span>), not a number from the email.
              Bank-detail fraud is the most common supplier scam.
            </p>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={callback}
                onChange={(e) => setCallback(e.target.checked)}
                className="h-5 w-5 accent-[var(--color-primary)]"
              />
              I called the number on file and they confirmed the new account
            </label>
          </div>
        )}

        {a.status === "pending" ? (
          <>
            <fieldset>
              <legend className="label-mono mb-2">Decide from</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {CHANNELS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setChannel(c.id)}
                    aria-pressed={channel === c.id}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-1 border text-xs",
                      channel === c.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border",
                    )}
                  >
                    <c.icon className="h-4 w-4" />
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>
            {channel !== "app" && (
              <div className="max-w-sm border border-success/30 bg-success/5 p-3 text-sm">
                <p className="label-mono mb-1 text-success">
                  Preview · {CHANNELS.find((c) => c.id === channel)?.label}
                </p>
                <p>
                  <b>NEXUS · JaeLux</b>: {a.title}
                  {a.amount
                    ? ` for GHS ${(a.amount / 100).toLocaleString("en-GH", { minimumFractionDigits: 2 })}`
                    : ""}
                  .{" "}
                  {channel === "sms"
                    ? "Reply 1 to approve, 2 to reject."
                    : "Tap to review and approve."}
                </p>
                <p className="mt-1 break-all font-mono text-[0.6rem] text-muted-foreground">
                  nexus.app/a/{token} · single-use, expires in 30 min, bound to you
                </p>
              </div>
            )}
            {highValue && (
              <button
                onClick={() => setStepUp(true)}
                aria-pressed={stepUp}
                className={cn(
                  "inline-flex h-11 items-center gap-2 border px-3 text-sm",
                  stepUp ? "border-success text-success" : "border-border hover:border-primary",
                )}
              >
                <Fingerprint className="h-4 w-4" />
                {stepUp ? "Identity confirmed on this device" : "Confirm with fingerprint"}
              </button>
            )}
            <label className="block">
              <span className="label-mono">
                Comment {a.status === "pending" ? "(needed to reject)" : ""}
              </span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                className="mt-1 w-full border border-input bg-surface p-2 text-sm"
                placeholder="Optional for approval"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => decide("rejected")}
                className="inline-flex h-12 items-center justify-center gap-2 border border-destructive font-mono text-xs uppercase tracking-widest text-destructive hover:bg-destructive/10"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </button>
              <button
                disabled={own}
                onClick={() => decide("approved")}
                className="inline-flex h-12 items-center justify-center gap-2 bg-primary font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-40"
              >
                <BadgeCheck className="h-4 w-4" />
                Approve
              </button>
            </div>
          </>
        ) : (
          <Note tone={a.status === "approved" ? "success" : "warning"}>
            {a.status === "approved" ? "Approved" : "Rejected"} by {a.decidedBy} via {a.channel} on{" "}
            {a.decidedAt ? new Date(a.decidedAt).toLocaleString("en-GH") : ""}.
            {a.reason ? ` Comment: ${a.reason}` : ""}
          </Note>
        )}

        <Panel
          title={
            <span className="flex items-center gap-2">
              <History className="h-4 w-4" />
              Audit trail for this request
            </span>
          }
          bodyClass="p-2"
        >
          {history.length === 0 ? (
            <p className="p-2 text-xs text-muted-foreground">
              Requested {new Date(a.requestedAt).toLocaleString("en-GH")} by {a.requester.name}.
              Every decision will be recorded here, with channel and evidence.
            </p>
          ) : (
            <ul className="space-y-1 text-xs">
              {history.map((e) => (
                <li
                  key={e.seq}
                  className="flex flex-wrap justify-between gap-2 border-b border-border/50 py-1.5 last:border-0"
                >
                  <span>{e.summary}</span>
                  <span className="font-mono text-muted-foreground">
                    #{e.seq} · {e.hash.slice(0, 10)}…
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Drawer>
  );
}

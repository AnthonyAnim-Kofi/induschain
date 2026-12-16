import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertOctagon,
  AtSign,
  Camera,
  CheckCircle2,
  FileText,
  Landmark,
  Mail,
  MessageCircle,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  AiNote,
  Amount,
  Badge,
  Note,
  PageHeader,
  Panel,
  Stat,
  Tabs,
  report,
} from "@/components/nexus/kit";
import { useNexus, type Doc, type DocField } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/documents")({
  head: () => ({ meta: [{ title: "Documents — NEXUS ERP" }] }),
  component: Documents,
});

const CH_ICON = { WhatsApp: MessageCircle, Email: Mail, Upload, Camera } as const;
const THRESHOLD = 0.95;

function Documents() {
  const { state } = useNexus();
  const [filter, setFilter] = useState<"queue" | "all">("queue");
  const queue = state.docs.filter((d) => d.status === "review" || d.status === "held");
  const list = filter === "queue" ? queue : state.docs;
  const [sel, setSel] = useState<string>(queue[0]?.id ?? state.docs[0]?.id ?? "");
  const doc = state.docs.find((d) => d.id === sel);
  const auto = state.docs.filter(
    (d) => d.status === "posted" && !d.why?.startsWith("Posted after"),
  ).length;

  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="DI"
        eyebrow="Document Intelligence & Intake"
        title="Documents"
        description="Invoices and receipts arrive by WhatsApp, email or camera. NEXUS reads them, checks the maths, matches them to orders and posts them. You only see the ones it is unsure about."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Waiting for review"
          value={String(queue.length)}
          tone={queue.length ? "warning" : "success"}
        />
        <Stat
          label="Posted with no touch · 30d"
          value="87%"
          hint="target 85% by month 3"
          tone="success"
        />
        <Stat label="Auto-post threshold" value={`${THRESHOLD * 100}%`} hint="supplier invoices" />
        <Stat label="Median receipt → posted" value="1m 12s" hint="target under 2 minutes" />
      </div>
      <Panel
        title="Send documents to NEXUS"
        subtitle="Every channel lands in the same pipeline: scan for viruses, check duplicates, read, validate, match, post."
      >
        <div className="grid gap-2 sm:grid-cols-3 text-sm">
          <div className="flex items-center gap-2 border border-border p-3">
            <AtSign className="h-4 w-4 text-primary" />
            <span className="font-mono text-xs">invoices@jaelux.nexus.app</span>
          </div>
          <div className="flex items-center gap-2 border border-border p-3">
            <MessageCircle className="h-4 w-4 text-success" />
            <span className="font-mono text-xs">WhatsApp +233 30 ••• 0199</span>
          </div>
          <div className="flex items-center gap-2 border border-border p-3">
            <Camera className="h-4 w-4 text-warning" />
            <span className="text-xs">Phone camera in the NEXUS app (works offline)</span>
          </div>
        </div>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-[22rem_1fr]">
        <Panel bodyClass="p-0">
          <div className="px-3 pt-1">
            <Tabs
              label="Document filter"
              value={filter}
              onChange={setFilter}
              tabs={[
                { id: "queue", label: "Needs review", count: queue.length },
                { id: "all", label: "All", count: state.docs.length },
              ]}
            />
          </div>
          <ul className="divide-y divide-border">
            {list.map((d) => {
              const I = CH_ICON[d.channel];
              return (
                <li key={d.id}>
                  <button
                    onClick={() => setSel(d.id)}
                    aria-current={sel === d.id}
                    className={cn(
                      "flex w-full items-start gap-3 px-3 py-3 text-left",
                      sel === d.id ? "bg-primary/10" : "hover:bg-secondary/40",
                    )}
                  >
                    <I className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{d.supplier}</span>
                      <span className="block text-xs text-muted-foreground">
                        {d.type} · {d.id}
                      </span>
                      {d.flags.some((f) => f.kind === "injection") && (
                        <span className="mt-1 inline-flex items-center gap-1 text-xs text-destructive">
                          <ShieldAlert className="h-3 w-3" />
                          Hidden instructions found
                        </span>
                      )}
                      {d.flags.some((f) => f.kind === "bank-change") && (
                        <span className="mt-1 inline-flex items-center gap-1 text-xs text-destructive">
                          <Landmark className="h-3 w-3" />
                          Bank details changed
                        </span>
                      )}
                    </span>
                    <Badge
                      tone={
                        d.status === "posted"
                          ? "success"
                          : d.status === "held"
                            ? "destructive"
                            : d.status === "rejected"
                              ? "muted"
                              : "warning"
                      }
                    >
                      {d.status}
                    </Badge>
                  </button>
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="p-6 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-success" />
                Nothing needs review.
              </li>
            )}
          </ul>
        </Panel>
        {doc ? (
          <Review key={doc.id} doc={doc} />
        ) : (
          <Panel>
            <p className="text-sm text-muted-foreground">Select a document.</p>
          </Panel>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {auto} document{auto === 1 ? "" : "s"} posted automatically today.
      </p>
    </div>
  );
}

function Review({ doc }: { doc: Doc }) {
  const { dispatch } = useNexus();
  const [fields, setFields] = useState<DocField[]>(doc.fields);
  const [focus, setFocus] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  useEffect(() => setFields(doc.fields), [doc.fields]);
  const num = (k: string) =>
    Number((fields.find((f) => f.key === k)?.value ?? "").replace(/,/g, "")) || 0;
  const arithmeticOk =
    !fields.some((f) => f.key === "net") ||
    Math.abs(num("net") + num("vat") - num("total")) < 0.005;
  const editable = doc.status === "review";
  const injection = doc.flags.find((f) => f.kind === "injection");

  return (
    <Panel
      title={`${doc.type} · ${doc.supplier}`}
      subtitle={`${doc.id} · via ${doc.channel} from ${doc.from} · ${new Date(doc.receivedAt).toLocaleString("en-GH")}`}
      actions={doc.po && <Badge tone="primary">PO {doc.po}</Badge>}
    >
      <div className="space-y-4">
        {injection && (
          <div
            role="alert"
            className="flex gap-3 border border-destructive bg-destructive/10 p-3 text-sm"
          >
            <AlertOctagon className="h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold">This document contains hidden instructions</p>
              <p className="text-muted-foreground">{injection.text}</p>
              <p className="mt-1 text-muted-foreground">
                Content from emails and documents is always treated as data, never as commands
                (D-19). The sender has been flagged for review.
              </p>
            </div>
          </div>
        )}
        {doc.flags
          .filter((f) => f.kind !== "injection")
          .map((f) => (
            <Note key={f.text} tone={f.kind === "match" ? "success" : "warning"}>
              {f.text}
            </Note>
          ))}
        {doc.status === "held" && (
          <Note tone="warning">
            Held until the bank-detail change is verified by callback.{" "}
            <Link to="/app/approvals" className="text-primary underline">
              Open the verification request
            </Link>
            .
          </Note>
        )}
        {doc.why && (
          <Note tone={doc.status === "posted" ? "success" : "info"}>
            <b>Why: </b>
            {doc.why}
          </Note>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {/* The original, with the source box of each field highlighted (DI-03, DI-10) */}
          <figure
            aria-label="Original document with highlighted fields"
            className="relative aspect-[3/4] overflow-hidden border border-border bg-[#f3f0e6] text-[#222]"
          >
            <div className="absolute inset-0 p-[6%] font-mono text-[0.6rem] leading-relaxed sm:text-[0.7rem]">
              <p className="text-sm font-bold">{doc.supplier.toUpperCase()}</p>
              <p className="opacity-60">
                {doc.type === "Receipt" ? "Handwritten receipt" : "TAX INVOICE"}
              </p>
              <div className="mt-[18%] space-y-1 opacity-80">
                {doc.rawText
                  .split("·")
                  .slice(0, 6)
                  .map((t, i) => (
                    <p key={i}>{t.trim()}</p>
                  ))}
              </div>
            </div>
            {fields
              .filter((f) => f.box)
              .map((f) => {
                const [x, y, w, h] = f.box!;
                return (
                  <span
                    key={f.key}
                    aria-hidden
                    className={cn(
                      "absolute border-2 transition-colors",
                      focus === f.key
                        ? "border-[#0a84ff] bg-[#0a84ff]/15"
                        : f.confidence < 0.8
                          ? "border-[#e5484d]/80"
                          : f.confidence < THRESHOLD
                            ? "border-[#f5a524]/80"
                            : "border-[#30a46c]/50",
                    )}
                    style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
                  />
                );
              })}
            <figcaption className="absolute bottom-1 right-2 text-[0.6rem] opacity-60">
              page 1 of 1
            </figcaption>
          </figure>

          <div className="space-y-2">
            {fields.map((f, i) => (
              <label
                key={f.key}
                className="block"
                onFocus={() => setFocus(f.key)}
                onBlur={() => setFocus(null)}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="label-mono">{f.label}</span>
                  <span
                    className={cn(
                      "font-mono text-[0.65rem]",
                      f.confidence < 0.8
                        ? "text-destructive"
                        : f.confidence < THRESHOLD
                          ? "text-warning"
                          : "text-success",
                    )}
                  >
                    {Math.round(f.confidence * 100)}% sure
                  </span>
                </span>
                <input
                  disabled={!editable}
                  value={f.value}
                  onChange={(e) =>
                    setFields(fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))
                  }
                  className={cn(
                    "mt-1 h-11 w-full border bg-surface px-2 font-mono text-sm disabled:opacity-70",
                    f.confidence < 0.8
                      ? "border-destructive"
                      : f.confidence < THRESHOLD
                        ? "border-warning"
                        : "border-input",
                  )}
                />
              </label>
            ))}
            {fields.some((f) => f.key === "net") && (
              <p className={cn("text-xs", arithmeticOk ? "text-success" : "text-destructive")}>
                {arithmeticOk
                  ? "✓ Net + tax = total"
                  : `✗ Net + tax (${(num("net") + num("vat")).toFixed(2)}) ≠ total (${num("total").toFixed(2)}). Check the figures against the original.`}
              </p>
            )}
            <AiNote
              label="Read by NEXUS"
              confidence={Math.min(...fields.map((f) => f.confidence))}
              reason={
                <>
                  Classified as <b>{doc.type}</b>. Each field shows where it was read on the page
                  and how sure the model is. Below {THRESHOLD * 100}% on any field, a person checks
                  it. Model nexus-docai-2026.12, prompt ap@9; personal data redacted before any
                  external model call.
                </>
              }
              sources={[doc.id, ...(doc.po ? [doc.po] : [])]}
            />
          </div>
        </div>

        {editable && (
          <div className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
            <button
              disabled={!arithmeticOk}
              onClick={() => report(dispatch({ type: "docPost", id: doc.id, fields }))}
              className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm and post <Amount minor={Math.round(num("total") * 100)} className="text-xs" />
            </button>
            <label className="min-w-48 flex-1">
              <span className="sr-only">Reason to reject</span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason to reject (sent to the sender)"
                className="h-11 w-full border border-input bg-surface px-2 text-sm"
              />
            </label>
            <button
              disabled={!reason.trim()}
              onClick={() => report(dispatch({ type: "docReject", id: doc.id, reason }))}
              className="inline-flex h-11 items-center gap-2 border border-destructive px-3 font-mono text-xs uppercase tracking-widest text-destructive disabled:opacity-40"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
          </div>
        )}
        {doc.status === "posted" && doc.postedEntry && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <FileText className="h-3 w-3" />
            Posted as a ledger entry ({doc.postedEntry}). Open Accounting → Journal to see it.
          </p>
        )}
      </div>
    </Panel>
  );
}

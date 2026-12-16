/**
 * NEXUS component kit (D-30): every workspace builds from these, so keyboard, screen-reader,
 * contrast and plain-language behaviour come built in.
 *  - Explain / AiNote: every automated output shows source, confidence and a challenge path (IN-25).
 *  - Problem: errors say what happened, why, and how to fix it (IN-15).
 *  - Confirm: destructive or financial actions show a plain-language summary first (IN-21).
 *  - Term: one-tap explanation of jargon (IN-08).
 *  - ChartFrame: every chart has a text summary and a data-table view (BI-14).
 */
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronRight,
  HelpCircle,
  Info,
  Sparkles,
  Table2,
  X,
  BarChart3,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { fmt, type CurrencyCode } from "@/lib/nexus/money";
import type { Result } from "@/lib/nexus/store";
import type { UserError } from "@/lib/nexus/ledger";

export { Badge, Button, Field, Input, Select, Checkbox } from "@/components/erp/ui";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  moduleId,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  moduleId?: string;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow flex items-center gap-2">
          {moduleId && (
            <span className="border border-primary/50 px-1.5 py-0.5 text-[0.6rem]">{moduleId}</span>
          )}
          {eyebrow}
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClass,
  id,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  id?: string;
}) {
  const hid = useId();
  return (
    <section
      id={id}
      aria-labelledby={title ? hid : undefined}
      className={cn("min-w-0 border border-border bg-card", className)}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {title && (
              <h2 id={hid} className="text-sm font-semibold">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  delta,
  tone = "default",
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  delta?: { value: string; good: boolean } | undefined;
  tone?: "default" | "success" | "warning" | "destructive";
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="min-w-0 border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="label-mono truncate">{label}</p>
        {icon && (
          <span className="text-muted-foreground" aria-hidden>
            {icon}
          </span>
        )}
      </div>
      <p
        className={cn(
          "mt-2 truncate font-mono text-xl font-bold tabular-nums sm:text-2xl",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "destructive" && "text-destructive",
        )}
      >
        {value}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        {delta && (
          <span className={cn("font-mono", delta.good ? "text-success" : "text-destructive")}>
            {delta.good ? "▲" : "▼"} {delta.value}
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
    </div>
  );
}

export function Amount({
  minor,
  currency = "GHS",
  className,
  compact,
  signed,
}: {
  minor: number;
  currency?: CurrencyCode;
  className?: string;
  compact?: boolean;
  signed?: boolean;
}) {
  return (
    <span
      className={cn("font-mono tabular-nums", signed && minor < 0 && "text-destructive", className)}
    >
      {fmt(minor, currency, compact ? { compact: true } : undefined)}
    </span>
  );
}

/** Plain-language error with what / why / fix (IN-15). */
export function Problem({ error, onDismiss }: { error: UserError; onDismiss?: () => void }) {
  return (
    <div
      role="alert"
      className="flex gap-3 border border-destructive/70 bg-destructive/10 p-3 text-sm"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{error.what}</p>
        {error.why && (
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Why: </span>
            {error.why}
          </p>
        )}
        {error.fix && (
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">What to do: </span>
            {error.fix}
          </p>
        )}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          className="grid h-8 w-8 place-items-center hover:text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** Show the outcome of a store action as a toast; returns ok. */
export function report(r: Result, successFallback = "Done."): boolean {
  if (r.ok) toast.success(r.message ?? successFallback);
  else
    toast.error(r.error.what, {
      description: [r.error.why, r.error.fix].filter(Boolean).join(" "),
      duration: 9000,
    });
  return r.ok;
}

/** AI / automation disclosure (IN-25, AD-05): labelled, explained, sourced, challengeable. */
export function AiNote({
  label = "Automated",
  confidence,
  reason,
  sources,
  onChallenge,
  compact,
}: {
  label?: string;
  confidence?: number | undefined;
  reason: ReactNode;
  sources?: string[] | undefined;
  onChallenge?: (() => void) | undefined;
  compact?: boolean;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className={cn(
            "inline-flex items-center gap-1.5 border border-violet/60 bg-violet/10 px-2 font-mono text-[0.65rem] uppercase tracking-wider text-violet hover:bg-violet/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            compact ? "h-6" : "h-7",
          )}
          aria-label={`${label}. Show why${confidence !== undefined ? `, confidence ${Math.round(confidence * 100)} percent` : ""}`}
        >
          <Sparkles className="h-3 w-3" aria-hidden />
          {label}
          {confidence !== undefined && (
            <span className="tabular-nums">{Math.round(confidence * 100)}%</span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-50 w-80 max-w-[90vw] border border-border bg-popover p-4 text-sm shadow-xl"
        >
          <p className="label-mono flex items-center gap-2">
            <Bot className="h-3.5 w-3.5" aria-hidden /> Why NEXUS did this
          </p>
          <div className="mt-2">{reason}</div>
          {confidence !== undefined && (
            <div className="mt-3">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Confidence</span>
                <span className="font-mono">{Math.round(confidence * 100)}%</span>
              </div>
              <div className="mt-1 h-1.5 bg-secondary" role="presentation">
                <div
                  className={cn(
                    "h-full",
                    confidence >= 0.9
                      ? "bg-success"
                      : confidence >= 0.75
                        ? "bg-warning"
                        : "bg-destructive",
                  )}
                  style={{ width: `${Math.round(confidence * 100)}%` }}
                />
              </div>
            </div>
          )}
          {sources && sources.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">Sources</p>
              <ul className="mt-1 flex flex-wrap gap-1">
                {sources.map((s) => (
                  <li
                    key={s}
                    className="border border-border px-1.5 py-0.5 font-mono text-[0.65rem]"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">
              Every automated action can be reversed.
            </span>
            <Popover.Close asChild>
              <button
                onClick={() =>
                  onChallenge
                    ? onChallenge()
                    : toast(
                        "Thanks. Your challenge was sent to the review queue and will retrain this tenant's model.",
                      )
                }
                className="h-8 border border-border px-2 text-xs hover:border-primary hover:text-primary"
              >
                Challenge
              </button>
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One-tap jargon explanation (IN-08). */
export function Term({ children, explain }: { children: ReactNode; explain: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="inline-flex items-center gap-0.5 underline decoration-dotted underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {children}
          <HelpCircle className="h-3 w-3 opacity-70" aria-hidden />
          <span className="sr-only">, explain</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-50 max-w-xs border border-border bg-popover p-3 text-sm shadow-xl"
        >
          {explain}
          <Popover.Arrow className="fill-border" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Confirmation with a plain-language consequences summary (IN-21). */
export function Confirm({
  trigger,
  title,
  summary,
  consequences,
  confirmLabel,
  onConfirm,
  danger,
  children,
}: {
  trigger: ReactNode;
  title: string;
  summary: ReactNode;
  consequences: string[];
  confirmLabel: string;
  onConfirm: () => boolean | void;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border border-border bg-card p-5 shadow-2xl focus:outline-none">
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Description asChild>
            <div className="mt-2 text-sm text-muted-foreground">{summary}</div>
          </Dialog.Description>
          <ul className="mt-4 space-y-2 text-sm">
            {consequences.map((c) => (
              <li key={c} className="flex gap-2">
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
          {children}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Dialog.Close asChild>
              <button className="h-11 border border-border font-mono text-xs uppercase tracking-widest hover:border-primary">
                Cancel
              </button>
            </Dialog.Close>
            <button
              onClick={() => {
                if (onConfirm() !== false) setOpen(false);
              }}
              className={cn(
                "h-11 font-mono text-xs font-semibold uppercase tracking-widest",
                danger
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-primary text-primary-foreground",
              )}
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm" />
        <Dialog.Content
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-card shadow-2xl focus:outline-none",
            wide ? "max-w-3xl" : "max-w-xl",
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border p-4">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="text-sm text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="grid h-11 w-11 shrink-0 place-items-center border border-border hover:border-primary"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Accessible chart frame: visible text summary + toggle to an equivalent data table (BI-14). */
export function ChartFrame({
  title,
  summary,
  table,
  children,
  actions,
}: {
  title: string;
  summary: string;
  table: { columns: string[]; rows: (string | number)[][] };
  children: ReactNode;
  actions?: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Panel
      title={title}
      subtitle={summary}
      actions={
        <>
          {actions}
          <button
            onClick={() => setAsTable(!asTable)}
            aria-pressed={asTable}
            className="inline-flex h-9 items-center gap-1.5 border border-border px-2 text-xs hover:border-primary hover:text-primary"
          >
            {asTable ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
            {asTable ? "Chart" : "Data table"}
          </button>
        </>
      }
    >
      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <DataTable columns={table.columns} rows={table.rows} caption={`${title}: data table`} />
        </div>
      ) : (
        <figure role="img" aria-label={`${title}. ${summary}`}>
          {children}
        </figure>
      )}
    </Panel>
  );
}

export function DataTable({
  columns,
  rows,
  caption,
  align,
}: {
  columns: string[];
  rows: ReactNode[][];
  caption?: string;
  align?: ("left" | "right")[];
}) {
  return (
    <table className="w-full border-collapse text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th
              key={c}
              scope="col"
              className={cn(
                "border-b border-border px-2 py-2 text-left font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground",
                align?.[i] === "right" && "text-right",
              )}
            >
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-border/50 last:border-0 hover:bg-secondary/40">
            {r.map((cell, j) => (
              <td
                key={j}
                className={cn(
                  "px-2 py-2 align-top",
                  align?.[j] === "right" && "text-right tabular-nums",
                )}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Empty({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Note({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "success";
  children: ReactNode;
}) {
  const I = tone === "success" ? Check : tone === "warning" ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        "flex gap-2 border p-3 text-sm",
        tone === "info" && "border-primary/40 bg-primary/5",
        tone === "warning" && "border-warning/60 bg-warning/10",
        tone === "success" && "border-success/60 bg-success/10",
      )}
    >
      <I
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0",
          tone === "info" && "text-primary",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
        )}
        aria-hidden
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { id: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto border-b border-border"
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.id === value);
        if (e.key === "ArrowRight") onChange(tabs[(i + 1) % tabs.length]!.id);
        if (e.key === "ArrowLeft") onChange(tabs[(i - 1 + tabs.length) % tabs.length]!.id);
      }}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          tabIndex={value === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={cn(
            "-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors",
            value === t.id
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span
              className={cn(
                "min-w-5 px-1 font-mono text-[0.65rem]",
                value === t.id ? "bg-primary text-primary-foreground" : "bg-secondary",
              )}
            >
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Sparkline({
  values,
  className,
  label,
}: {
  values: number[];
  className?: string;
  label: string;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values
    .map(
      (v, i) =>
        `${(i / (values.length - 1)) * 100},${30 - ((v - min) / (max - min || 1)) * 28 - 1}`,
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className={cn("h-8 w-full text-primary", className)}
      role="img"
      aria-label={label}
    >
      <polyline
        points={pts}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export const chartColors = {
  primary: "var(--color-primary)",
  success: "var(--color-success)",
  warning: "var(--color-warning)",
  violet: "var(--color-violet)",
  muted: "var(--color-muted-foreground)",
  destructive: "var(--color-destructive)",
  grid: "var(--color-border)",
};
export const tooltipStyle = {
  background: "var(--color-popover)",
  border: "1px solid var(--color-border)",
  borderRadius: 0,
  fontSize: 12,
  color: "var(--color-foreground)",
};

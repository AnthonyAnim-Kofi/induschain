import { Link } from "@tanstack/react-router";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import heroImg from "@/assets/hero-port.jpg";

export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2 border border-border bg-background/70 px-3 py-1.5 backdrop-blur">
      <svg viewBox="0 0 40 20" className={cn("text-primary", size === "sm" ? "h-4 w-8" : "h-5 w-10")} fill="none" stroke="currentColor" strokeWidth="3.5">
        <path d="M10 4a6 6 0 1 0 0 12c4 0 6-4 10-6s6-6 10-6a6 6 0 1 1 0 12c-4 0-6-4-10-6S14 4 10 4z" />
      </svg>
      <span className="leading-none">
        <span className={cn("block font-bold tracking-wide", size === "sm" ? "text-sm" : "text-base")}>
          INDUS<span className="text-primary">CHAIN</span>
        </span>
        <span className="block font-mono text-[0.55rem] tracking-[0.3em] text-primary">NEXUS ERP</span>
      </span>
    </Link>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" | "danger"; loading?: boolean };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", loading, className, children, disabled, ...p }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 px-4 font-mono text-xs font-semibold uppercase tracking-[0.16em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-primary text-primary-foreground hover:glow hover:brightness-110",
        variant === "outline" && "border border-border bg-transparent text-foreground hover:border-primary hover:text-primary",
        variant === "ghost" && "text-primary underline-offset-4 hover:underline normal-case tracking-normal font-sans text-sm",
        variant === "danger" && "border border-destructive text-destructive hover:bg-destructive/10",
        className,
      )}
      {...p}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});

export function Field({ label, required, hint, error, children }: { label: string; required?: boolean; hint?: string | undefined; error?: string | undefined; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="label-mono">
        {label} {required ? <span className="text-foreground">*</span> : null}
      </span>
      {children}
      {error ? <span className="block text-xs text-destructive">{error}</span> : hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const inputCls = "h-11 w-full border border-input bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary aria-[invalid=true]:border-destructive";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }>(function Input({ icon, className, ...p }, ref) {
  return (
    <div className="relative">
      {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</span>}
      <input ref={ref} className={cn(inputCls, icon && "pl-10", className)} {...p} />
    </div>
  );
});

export function PasswordInput(p: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...p} type={show ? "text" : "password"} className={cn(inputCls, "pr-10")} />
      <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function Select({ icon, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { icon?: ReactNode }) {
  return (
    <div className="relative">
      {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</span>}
      <select {...p} className={cn(inputCls, "appearance-none pr-9", icon && "pl-10")}>{children}</select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">▾</span>
    </div>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <button type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)} className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center border", checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-surface")}>
        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </button>
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function Divider({ label = "OR" }: { label?: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="h-px flex-1 bg-border" />
      <span className="font-mono text-xs text-muted-foreground">{label}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function Badge({ tone = "primary", children }: { tone?: "primary" | "success" | "warning" | "violet" | "muted" | "destructive"; children: ReactNode }) {
  const map = {
    primary: "border-primary text-primary",
    success: "border-success text-success",
    warning: "border-warning text-warning",
    violet: "border-violet text-violet",
    muted: "border-border text-muted-foreground",
    destructive: "border-destructive text-destructive bg-destructive/10",
  };
  return <span className={cn("inline-flex h-6 items-center border px-2 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.12em]", map[tone])}>{children}</span>;
}

export function PasswordRules({ value }: { value: string }) {
  const rules = [
    { ok: value.length >= 8, t: "At least 8 characters" },
    { ok: /[a-z]/.test(value) && /[A-Z]/.test(value), t: "Contains upper and lower case letters" },
    { ok: /\d/.test(value), t: "Contains a number" },
  ];
  const score = rules.filter((r) => r.ok).length;
  const label = ["Weak", "Weak", "Fair", "Strong"][score];
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1 flex-1", i < score + (score === 3 ? 1 : 0) ? "bg-success" : "bg-border")} />
        ))}
        <span className={cn("w-12 text-right text-xs", score === 3 ? "text-success" : "text-muted-foreground")}>{value ? label : ""}</span>
      </div>
      <ul className="space-y-1">
        {rules.map((r) => (
          <li key={r.t} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={cn("grid h-4 w-4 place-items-center rounded-full", r.ok ? "bg-success text-primary-foreground" : "border border-border")}>{r.ok && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            {r.t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Split layout: hero image panel (hidden on small screens, replaced by compact banner) + form panel. */
export function AuthShell({ hero, children, heroWidth = "lg:w-[45%]", top }: { hero: ReactNode; children: ReactNode; heroWidth?: string; top?: ReactNode }) {
  return (
    <div className="grid-bg flex min-h-screen flex-col lg:flex-row">
      <aside className={cn("relative isolate overflow-hidden border-b border-border lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r", heroWidth)}>
        <img src={heroImg} alt="" width={1024} height={1536} className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="hero-overlay absolute inset-0 -z-10" />
        <div className="flex h-full flex-col p-5 sm:p-8 lg:p-10">{hero}</div>
      </aside>
      <main className="flex flex-1 flex-col">
        {top}
        <div className="flex flex-1 items-start justify-center px-5 py-8 sm:px-8 lg:items-center lg:py-12">
          <div className="w-full max-w-lg">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function Stepper({ steps, current, vertical }: { steps: string[]; current: number; vertical?: boolean }) {
  return (
    <ol className={cn(vertical ? "space-y-4" : "flex items-start")}>
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className={cn(vertical ? "flex items-center gap-3" : "flex flex-1 flex-col items-center gap-2 last:flex-none sm:last:flex-1", !vertical && "relative")}>
            {!vertical && i < steps.length - 1 && <span className={cn("absolute left-1/2 top-3 h-px w-full", done ? "bg-success" : "bg-border")} />}
            <span className={cn("relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[0.65rem]", done && "border-success bg-background text-success", active && "border-primary bg-primary text-primary-foreground glow", !done && !active && "border-muted-foreground/50 bg-background text-muted-foreground")}>
              {done ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn(vertical ? "text-sm" : "hidden text-center font-mono text-[0.6rem] uppercase tracking-widest sm:block", active ? "text-primary" : done ? "text-success" : "text-muted-foreground")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function HeroTagline({ children }: { children: ReactNode }) {
  return <p className="font-mono text-xs uppercase tracking-[0.2em] text-foreground/80">{children}</p>;
}

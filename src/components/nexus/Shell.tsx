import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Accessibility,
  BadgeCheck,
  BookOpen,
  Brain,
  Cloud,
  CloudOff,
  FileScan,
  HandCoins,
  Home,
  Landmark,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { Logo } from "@/components/erp/ui";
import { t, type StringKey } from "@/lib/nexus/i18n";
import { useNexus, type Settings } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";
import { AskBar } from "./AskBar";
import { report } from "./kit";

type NavItem = {
  to: string;
  key: StringKey;
  icon: LucideIcon;
  badge?: (n: ReturnType<typeof useCounts>) => number;
  module: string;
};
const NAV: { section: StringKey; items: NavItem[] }[] = [
  {
    section: "work",
    items: [
      { to: "/app", key: "home", icon: Home, module: "BI" },
      {
        to: "/app/approvals",
        key: "approvals",
        icon: BadgeCheck,
        badge: (c) => c.approvals,
        module: "CA",
      },
      { to: "/app/agents", key: "agents", icon: Brain, module: "AD" },
    ],
  },
  {
    section: "money",
    items: [
      { to: "/app/accounting", key: "accounting", icon: BookOpen, module: "AC" },
      { to: "/app/treasury", key: "treasury", icon: HandCoins, module: "TR · PF" },
      {
        to: "/app/compliance",
        key: "compliance",
        icon: Landmark,
        badge: (c) => c.filings,
        module: "CH",
      },
    ],
  },
  {
    section: "operations",
    items: [
      { to: "/app/pos", key: "pos", icon: Store, module: "PS" },
      {
        to: "/app/inventory",
        key: "inventory",
        icon: Package,
        badge: (c) => c.stock,
        module: "IN",
      },
      { to: "/app/payroll", key: "payroll", icon: Users, module: "HR" },
      {
        to: "/app/documents",
        key: "documents",
        icon: FileScan,
        badge: (c) => c.docs,
        module: "DI",
      },
    ],
  },
  {
    section: "trust",
    items: [
      { to: "/app/audit", key: "audit", icon: ShieldCheck, module: "RA" },
      { to: "/app/modules", key: "modules", icon: LayoutGrid, module: "40" },
    ],
  },
];

function useCounts() {
  const { state } = useNexus();
  return {
    approvals: state.approvals.filter((a) => a.status === "pending").length,
    docs: state.docs.filter((d) => d.status === "review" || d.status === "held").length,
    filings: state.filings.filter((f) => f.status === "draft" || f.status === "review").length,
    stock: 0,
  };
}

/** Apply display settings to <html> (IN-03 contrast, IN-05 text scale, reduced motion). */
function useDisplaySettings(s: Settings) {
  useEffect(() => {
    const el = document.documentElement;
    el.style.fontSize = `${s.textScale}%`;
    el.dataset["contrast"] = s.contrast;
    el.dataset["motion"] = s.reducedMotion ? "reduced" : "full";
    el.dataset["saver"] = s.dataSaver ? "on" : "off";
    el.lang = s.lang;
    return () => {
      el.style.fontSize = "";
    };
  }, [s.textScale, s.contrast, s.reducedMotion, s.dataSaver, s.lang]);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { state } = useNexus();
  const counts = useCounts();
  const path = useRouterState({ select: (r) => r.location.pathname });
  return (
    <nav aria-label="Main" className="space-y-5">
      {NAV.map((g) => (
        <div key={g.section}>
          <p className="label-mono mb-1.5 px-3 text-[0.6rem]">
            {t(state.settings.lang, g.section)}
          </p>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const active =
                it.to === "/app" ? path === "/app" || path === "/app/" : path.startsWith(it.to);
              const n = it.badge?.(counts) ?? 0;
              return (
                <li key={it.to}>
                  <Link
                    to={it.to}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex min-h-11 items-center gap-3 border-l-2 px-3 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                    )}
                  >
                    <it.icon
                      className={cn("h-[1.1rem] w-[1.1rem] shrink-0", active && "text-primary")}
                      aria-hidden
                    />
                    <span className="flex-1 truncate">{t(state.settings.lang, it.key)}</span>
                    {n > 0 && (
                      <span
                        className="min-w-5 bg-primary px-1 text-center font-mono text-[0.65rem] font-bold text-primary-foreground"
                        aria-label={`${n} waiting`}
                      >
                        {n}
                      </span>
                    )}
                    <span className="hidden font-mono text-[0.55rem] text-muted-foreground/60 group-hover:inline">
                      {it.module}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SyncPill() {
  const { state, online, simOffline, setSimOffline, dispatch } = useNexus();
  const n = state.outbox.length;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className={cn(
            "inline-flex h-10 items-center gap-2 border px-2.5 text-xs",
            online ? "border-success/50 text-success" : "border-warning text-warning",
          )}
          aria-label={
            online
              ? n
                ? `Online, ${n} waiting to sync`
                : "Online, all synced"
              : `Offline, ${n} saved on this device`
          }
        >
          {online ? (
            <Cloud className="h-4 w-4" aria-hidden />
          ) : (
            <CloudOff className="h-4 w-4" aria-hidden />
          )}
          <span className="hidden sm:inline">
            {online
              ? n
                ? `${n} ${t(state.settings.lang, "pending")}`
                : t(state.settings.lang, "synced")
              : t(state.settings.lang, "offline")}
          </span>
          {!online && n > 0 && (
            <span className="bg-warning px-1 font-mono text-[0.65rem] text-background sm:hidden">
              {n}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className="z-50 w-80 border border-border bg-popover p-4 text-sm shadow-xl"
        >
          <p className="font-semibold">Offline readiness · this device</p>
          <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs">
            <dt className="text-muted-foreground">Status</dt>
            <dd className={online ? "text-success" : "text-warning"}>
              {online ? "Connected" : "Offline"}
            </dd>
            <dt className="text-muted-foreground">Waiting to sync</dt>
            <dd className="font-mono">{n} events</dd>
            <dt className="text-muted-foreground">Offline capacity</dt>
            <dd>7 days (IN-10)</dd>
            <dt className="text-muted-foreground">Local data</dt>
            <dd>Encrypted device store</dd>
            <dt className="text-muted-foreground">Audit events</dt>
            <dd className="font-mono">{state.audit.length}</dd>
          </dl>
          {n > 0 && (
            <ul className="mt-3 max-h-32 space-y-1 overflow-auto border-t border-border pt-2 text-xs">
              {state.outbox.map((o) => (
                <li key={o.id} className="flex justify-between gap-2">
                  <span className="truncate">{o.summary}</span>
                  <span className="font-mono text-muted-foreground">{o.kind}</span>
                </li>
              ))}
            </ul>
          )}
          <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 border-t border-border pt-3">
            <span>
              <span className="block font-medium">Practise offline</span>
              <span className="text-xs text-muted-foreground">
                Simulates a network cut so you can see work queue and sync.
              </span>
            </span>
            <input
              type="checkbox"
              checked={simOffline}
              onChange={(e) => setSimOffline(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-primary)]"
            />
          </label>
          <button
            disabled={!online || n === 0}
            onClick={() => report(dispatch({ type: "sync" }))}
            className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 border border-border text-xs disabled:opacity-50 hover:enabled:border-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync now
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function AccessMenu() {
  const { state, dispatch } = useNexus();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => dispatch({ type: "settings", patch });
  const Toggle = ({
    label,
    hint,
    on,
    onChange,
  }: {
    label: string;
    hint: string;
    on: boolean;
    onChange: (v: boolean) => void;
  }) => (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1.5">
      <span>
        <span className="block text-sm">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
      <button
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={cn(
          "relative h-6 w-11 shrink-0 border",
          on ? "border-primary bg-primary" : "border-border bg-secondary",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4 w-4 bg-background transition-all",
            on ? "left-6" : "left-0.5",
          )}
        />
      </button>
    </label>
  );
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className="grid h-10 w-10 place-items-center border border-border hover:border-primary hover:text-primary"
          aria-label={t(s.lang, "settings")}
        >
          <Accessibility className="h-4 w-4" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className="z-50 max-h-[80vh] w-80 overflow-y-auto border border-border bg-popover p-4 shadow-xl"
        >
          <p className="font-semibold">{t(s.lang, "settings")}</p>
          <fieldset className="mt-3">
            <legend className="label-mono">Text size</legend>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {([100, 125, 150, 200] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => set({ textScale: v })}
                  aria-pressed={s.textScale === v}
                  className={cn(
                    "h-10 border text-xs",
                    s.textScale === v
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border",
                  )}
                >
                  {v}%
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-3">
            <legend className="label-mono">Language</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              {(
                [
                  ["en", "English"],
                  ["fr", "Français"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => set({ lang: v })}
                  aria-pressed={s.lang === v}
                  className={cn(
                    "h-10 border text-xs",
                    s.lang === v ? "border-primary bg-primary/15 text-primary" : "border-border",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-3">
            <legend className="label-mono">Home view for</legend>
            <select
              value={s.role}
              onChange={(e) => set({ role: e.target.value as Settings["role"] })}
              className="mt-1.5 h-10 w-full border border-input bg-surface px-2 text-sm"
            >
              <option value="owner">Owner</option>
              <option value="finance">Finance</option>
              <option value="store">Store manager</option>
              <option value="hr">HR</option>
              <option value="operations">Operations</option>
            </select>
          </fieldset>
          <div className="mt-2 divide-y divide-border">
            <Toggle
              label="High contrast"
              hint="Stronger colours and borders (WCAG AAA-leaning)."
              on={s.contrast === "high"}
              onChange={(v) => set({ contrast: v ? "high" : "default" })}
            />
            <Toggle
              label="Reduce motion"
              hint="Turns off animation."
              on={s.reducedMotion}
              onChange={(v) => set({ reducedMotion: v })}
            />
            <Toggle
              label="Data saver"
              hint="Hides images and charts until you tap them; keeps screens small."
              on={s.dataSaver}
              onChange={(v) => set({ dataSaver: v })}
            />
            <Toggle
              label="Guided mode"
              hint="Step-by-step help for first-time users."
              on={s.guided}
              onChange={(v) => set({ guided: v })}
            />
          </div>
          <button
            onClick={() => {
              if (
                confirm(
                  "Reset the demo tenant to its starting data? Your changes in this browser will be lost.",
                )
              )
                report(dispatch({ type: "reset" }));
            }}
            className="mt-3 h-10 w-full border border-border text-xs text-muted-foreground hover:border-destructive hover:text-destructive"
          >
            Reset demo data
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Warn before an idle session expires, with an option to extend (IN-14). Drafts live in the device store. */
function IdleGuard() {
  const [warn, setWarn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setWarn(true), 25 * 60_000);
    };
    reset();
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      evs.forEach((e) => window.removeEventListener(e, reset));
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  return (
    <Dialog.Root open={warn} onOpenChange={setWarn}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/80" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border border-border bg-card p-5">
          <Dialog.Title className="text-lg font-bold">Are you still there?</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">
            For security we sign you out after 30 minutes without activity. Your drafts are saved on
            this device either way.
          </Dialog.Description>
          <button
            onClick={() => setWarn(false)}
            className="mt-4 h-11 w-full bg-primary font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
          >
            Keep me signed in
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { state, online } = useNexus();
  const counts = useCounts();
  const [askOpen, setAskOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useDisplaySettings(state.settings);
  const L = (k: StringKey) => t(state.settings.lang, k);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAskOpen(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        {L("skip")}
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card/60 lg:flex">
        <div className="border-b border-border p-4">
          <Logo size="sm" />
        </div>
        <div className="flex-1 overflow-y-auto py-4">
          <NavList />
        </div>
        <div className="border-t border-border p-3 text-xs">
          <p className="truncate font-medium">JaeLux Ghana Ltd</p>
          <p className="truncate text-muted-foreground">Head Office · Osu store · GHS · Tier A</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur sm:px-5">
          <button
            onClick={() => setMenuOpen(true)}
            className="grid h-10 w-10 place-items-center border border-border lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="lg:hidden">
            <Logo size="sm" />
          </div>
          <button
            onClick={() => setAskOpen(true)}
            className="ml-auto flex h-10 min-w-0 items-center gap-2 border border-border bg-surface px-3 text-sm text-muted-foreground hover:border-primary lg:ml-0 lg:w-full lg:max-w-md"
            aria-label={`${L("ask")} (Ctrl K)`}
          >
            <Search className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span className="hidden truncate sm:inline">{L("ask")}…</span>
            <kbd className="ml-auto hidden border border-border px-1.5 font-mono text-[0.6rem] lg:inline">
              Ctrl K
            </kbd>
          </button>
          <div className="flex items-center gap-2 lg:ml-auto">
            <SyncPill />
            <AccessMenu />
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-xs font-semibold"
                  aria-label="Account: Emmanuel Asante"
                >
                  EA
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-64 border border-border bg-popover p-3 text-sm shadow-xl"
                >
                  <p className="font-semibold">Emmanuel Asante</p>
                  <p className="text-xs text-muted-foreground">
                    Finance Manager · JaeLux Ghana Ltd
                  </p>
                  <div className="mt-3 space-y-1 border-t border-border pt-2">
                    <Link
                      to="/workspaces"
                      className="flex min-h-10 items-center gap-2 hover:text-primary"
                    >
                      <LayoutGrid className="h-4 w-4" /> Switch workspace
                    </Link>
                    <Link to="/" className="flex min-h-10 items-center gap-2 hover:text-primary">
                      <LogOut className="h-4 w-4" /> {L("signOut")}
                    </Link>
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </header>

        {!online && (
          <div
            role="status"
            className="border-b border-warning/60 bg-warning/10 px-4 py-2 text-center text-xs text-warning"
          >
            You are offline. Keep working: sales, counts and approvals are saved on this device and
            will sync automatically.
          </div>
        )}

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1500px] px-3 pb-28 pt-5 focus:outline-none sm:px-5 lg:pb-10"
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom bar: icon + label for the top tasks (IN-07), 44px+ targets (IN-04). */}
      <nav
        aria-label="Quick tasks"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card/95 backdrop-blur lg:hidden"
      >
        {(
          [
            ["/app", Home, "home"],
            ["/app/pos", Store, "sell"],
            ["/app/approvals", BadgeCheck, "approve"],
          ] as const
        ).map(([to, I, k]) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === "/app" }}
            className="relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.65rem] text-muted-foreground [&.active]:text-primary"
          >
            <I className="h-5 w-5" aria-hidden />
            {L(k)}
            {k === "approve" && counts.approvals > 0 && (
              <span className="absolute right-[28%] top-2 min-w-4 bg-primary px-1 font-mono text-[0.55rem] text-primary-foreground">
                {counts.approvals}
              </span>
            )}
          </Link>
        ))}
        <button
          onClick={() => setAskOpen(true)}
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.65rem] text-muted-foreground"
        >
          <Search className="h-5 w-5" aria-hidden />
          {L("ask").split(" ")[0]}
        </button>
        <button
          onClick={() => setMenuOpen(true)}
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.65rem] text-muted-foreground"
        >
          <Menu className="h-5 w-5" aria-hidden />
          {L("menu")}
        </button>
      </nav>

      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm lg:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col border-r border-border bg-card lg:hidden">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <div className="flex items-center justify-between border-b border-border p-3">
              <Logo size="sm" />
              <Dialog.Close
                className="grid h-10 w-10 place-items-center border border-border"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="flex-1 overflow-y-auto py-4">
              <NavList onNavigate={() => setMenuOpen(false)} />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AskBar open={askOpen} onOpenChange={setAskOpen} />
      <IdleGuard />
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}

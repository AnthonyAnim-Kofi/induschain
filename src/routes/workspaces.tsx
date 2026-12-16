import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Building2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthShell, Badge, Button, Checkbox, HeroTagline, Logo } from "@/components/erp/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/workspaces")({
  head: () => ({
    meta: [
      { title: "Select workspace — Induschain NEXUS ERP" },
      { name: "description", content: "Choose which company workspace to enter in Induschain NEXUS ERP." },
      { property: "og:title", content: "Select workspace — Induschain NEXUS ERP" },
      { property: "og:description", content: "Switch between the companies you belong to." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Workspaces,
});

type Ws = { id: string; initials: string; name: string; entities: number; plan: string; role: string; extra?: number; tone: string; lastUsed?: boolean; suspended?: boolean };
const DATA: Ws[] = [
  { id: "ja", initials: "JA", name: "Jaelux Ghana Ltd", entities: 3, plan: "Launch", role: "Finance Manager", extra: 2, tone: "bg-brand-blue", lastUsed: true },
  { id: "dr", initials: "DR", name: "DrainAlert Technologies", entities: 2, plan: "Scale", role: "Owner", tone: "bg-warning" },
  { id: "us", initials: "US", name: "Ushr Events", entities: 4, plan: "Apex", role: "Admin", extra: 1, tone: "bg-violet" },
  { id: "ap", initials: "AP", name: "Apotiti Media", entities: 1, plan: "Launch", role: "Editor", tone: "bg-success", suspended: true },
];
const planTone = { Launch: "primary", Scale: "warning", Apex: "violet" } as const;
const roleTone = (r: string) => (r === "Finance Manager" ? "success" : r === "Owner" ? "warning" : r === "Admin" ? "violet" : "muted");

function Workspaces() {
  const nav = useNavigate();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [list, setList] = useState<Ws[]>([]);
  const [entering, setEntering] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);

  const load = (fail = false) => {
    setState("loading");
    setTimeout(() => {
      if (fail) return setState("error");
      setList(DATA);
      setState("ready");
    }, 900);
  };
  useEffect(() => load(), []);

  const enter = (id: string) => {
    setEntering(id);
    setTimeout(() => nav({ to: "/app" }), 1400);
  };

  const top = (
    <div className="flex items-center justify-end gap-3 border-b border-border px-5 py-3 sm:px-8">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold">EA</span>
      <span className="hidden truncate text-sm text-muted-foreground sm:inline">emmanuel@company.com</span>
      <span className="h-5 w-px bg-border" />
      <Link to="/" className="text-sm text-primary underline underline-offset-4">Sign out</Link>
    </div>
  );

  return (
    <AuthShell top={top} heroWidth="lg:w-[40%]" hero={
      <div className="flex h-full flex-col gap-6">
        <Logo />
        <div className="lg:mt-auto">
          <HeroTagline>Build · Verify · Scale</HeroTagline>
          <h2 className="mt-3 text-3xl font-bold uppercase leading-none sm:text-4xl lg:text-5xl">Africa<br />businesses<br /><span className="text-primary">stronger.</span></h2>
          <p className="mt-4 font-mono text-xs uppercase tracking-widest text-foreground/80">AI-native ERP. Blockchain-verified.<br className="hidden sm:block" /> Built for Africa and emerging markets.</p>
        </div>
      </div>
    }>
      <div className="space-y-5">
        <div>
          <p className="eyebrow">Select workspace</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Which workspace?</h1>
          <p className="mt-1 text-muted-foreground">You belong to multiple companies.</p>
        </div>

        {state === "error" && (
          <div role="alert" className="flex items-center gap-3 border border-destructive bg-destructive/15 p-3 text-sm">
            <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
            <span className="flex-1">Could not load workspaces. Try again.</span>
            <Button variant="danger" className="h-9" onClick={() => load()}>Retry</Button>
          </div>
        )}

        {(state === "loading" || state === "error") && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-4 border border-border bg-card p-4">
                <div className="h-12 w-12 bg-secondary" />
                <div className="flex-1 space-y-2"><div className="h-3 w-1/2 bg-secondary" /><div className="h-3 w-1/3 bg-secondary" /></div>
                <div className="hidden h-8 w-24 bg-secondary sm:block" />
              </div>
            ))}
          </div>
        )}

        {state === "ready" && list.length === 0 && (
          <div className="space-y-4 border border-border bg-card p-6 text-center">
            <Building2 className="mx-auto h-12 w-12 text-primary" strokeWidth={1.3} />
            <h2 className="text-xl font-bold">No workspaces yet</h2>
            <p className="text-sm text-muted-foreground">You're not a member of any company. Get started by registering a new company or ask your administrator to invite you.</p>
            <Link to="/register"><Button className="w-full">Register a company</Button></Link>
            <Link to="/"><Button variant="outline" className="mt-3 w-full">Sign out</Button></Link>
          </div>
        )}

        {state === "ready" && list.length > 0 && (
          <ul className="space-y-3">
            {list.map((w) => (
              <li key={w.id} className={cn("border border-border bg-card p-4 transition-colors", !w.suspended && "hover:border-primary/60", w.suspended && "opacity-90")}>
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                  <span className={cn("grid h-12 w-12 shrink-0 place-items-center text-lg font-bold text-foreground", w.tone)}>{w.initials}</span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{w.name}</p>
                    <p className="label-mono mt-0.5">{w.entities} {w.entities === 1 ? "entity" : "entities"}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={roleTone(w.role)}>{w.role}</Badge>
                      {w.extra ? <Badge tone="muted">+{w.extra}</Badge> : null}
                    </div>
                  </div>
                  <div className="col-span-2 flex flex-col gap-2 sm:col-span-1 sm:items-end">
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      {w.suspended ? <Badge tone="destructive">Suspended</Badge> : <Badge tone={planTone[w.plan as keyof typeof planTone]}>{w.plan}</Badge>}
                      {w.lastUsed && <Badge tone="muted">Last used</Badge>}
                    </div>
                    {w.suspended ? (
                      <p className="text-xs text-muted-foreground sm:text-right">This workspace is suspended.<br />Contact your administrator.</p>
                    ) : (
                      <Button className="w-full sm:w-44" disabled={!!entering && entering !== w.id} loading={entering === w.id} onClick={() => enter(w.id)}>
                        {entering === w.id ? "Entering..." : "Enter workspace"}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <Checkbox checked={remember} onChange={setRemember}>
          Remember my last choice
          <span className="block text-xs text-muted-foreground">We'll take you to your last used workspace next time.</span>
        </Checkbox>

        <div className="flex flex-wrap gap-3 border-t border-border pt-4 font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground">
          Demo states:
          <button className="text-primary" onClick={() => load()}>Populated</button>
          <button className="text-primary" onClick={() => { setList([]); setState("ready"); }}>Empty</button>
          <button className="text-primary" onClick={() => load(true)}>Error</button>
          {entering && <Loader2 className="h-3 w-3 animate-spin" />}
        </div>
      </div>
    </AuthShell>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, Briefcase, Building, Check, CheckCircle2, FolderKanban, Package, ShoppingCart, Tag, Users, UsersRound, Wallet } from "lucide-react";
import { useState } from "react";
import { AuthShell, Button, Checkbox, Field, HeroTagline, Input, Logo, PasswordInput, PasswordRules, Select, Stepper } from "@/components/erp/ui";
import { CheckInbox } from "@/components/erp/CheckInbox";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register your company — Induschain NEXUS ERP" },
      { name: "description", content: "Create your company on Induschain NEXUS ERP: account, entity, plan and modules in six steps." },
      { property: "og:title", content: "Register your company — Induschain NEXUS ERP" },
      { property: "og:description", content: "The ERP built for Africa and emerging markets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Register,
});

const STEPS = ["Account", "Verify email", "Company", "First entity", "Plan", "Modules"];
const TAGLINES = ["The ERP built for Africa and emerging markets.", "The ERP built for Africa and emerging markets.", "A stronger Africa through smarter businesses.", "One platform for every stage of your growth.", "Flexible plans for African businesses.", "Everything you need to run and grow in one platform.", "Build today. A stronger Africa tomorrow."];
const PLANS = [
  { id: "launch", name: "Launch", desc: "For small businesses", price: 29, feats: ["Up to 2 entities", "Core modules", "Email support"], tone: "text-primary" },
  { id: "scale", name: "Scale", desc: "For growing businesses", price: 79, feats: ["Up to 10 entities", "Advanced modules", "Priority support"], tone: "text-warning" },
  { id: "apex", name: "Apex", desc: "For large businesses", price: 199, feats: ["Unlimited entities", "All modules", "Dedicated support"], tone: "text-violet" },
];
const MODULES = [
  { id: "acc", name: "Accounting", core: true, I: BookOpen },
  { id: "sales", name: "Sales", core: true, I: Tag },
  { id: "inv", name: "Inventory", I: Package },
  { id: "pur", name: "Purchases", I: ShoppingCart },
  { id: "hr", name: "HR", I: Users },
  { id: "pay", name: "Payroll", I: Wallet },
  { id: "proj", name: "Projects", I: FolderKanban },
  { id: "crm", name: "CRM", I: UsersRound },
];

function Register() {
  const nav = useNavigate();
  // -1 = start, 0..5 steps, 6 = complete
  const [step, setStep] = useState(-1);
  const [mode, setMode] = useState<"new" | "join">("new");
  const [acc, setAcc] = useState({ name: "", email: "", phone: "", pw: "", pw2: "", agree: false });
  const [co, setCo] = useState({ name: "", industry: "Retail & E-commerce", size: "11 - 50 employees", country: "Ghana", website: "" });
  const [ent, setEnt] = useState({ name: "", type: "Head Office", reg: "", address: "" });
  const [plan, setPlan] = useState("launch");
  const [mods, setMods] = useState<string[]>(["acc", "sales"]);

  const pwOk = acc.pw.length >= 8 && /[a-z]/.test(acc.pw) && /[A-Z]/.test(acc.pw) && /\d/.test(acc.pw);
  const accOk = acc.name && /^\S+@\S+\.\S+$/.test(acc.email) && pwOk && acc.pw === acc.pw2 && acc.agree;
  const next = () => setStep((s) => s + 1);
  const back = () => setStep((s) => s - 1);
  const Nav = ({ ok = true }: { ok?: boolean }) => (
    <div className="grid grid-cols-2 gap-3 pt-2"><Button variant="outline" onClick={back}>Back</Button><Button disabled={!ok} onClick={next}>Continue</Button></div>
  );
  const Head = ({ t, s }: { t: string; s?: string }) => (
    <div><p className="eyebrow">Step {step + 1} of 6 · {STEPS[step]}</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">{t}</h1>{s && <p className="mt-1 text-sm text-muted-foreground">{s}</p>}</div>
  );

  return (
    <AuthShell heroWidth="lg:w-[34%]" hero={
      <div className="flex h-full flex-col gap-5">
        <Logo />
        <div className="hidden lg:mt-10 lg:block"><Stepper vertical steps={STEPS} current={Math.max(0, step)} /></div>
        <div className="lg:mt-auto">
          <HeroTagline>Build · Verify · Scale</HeroTagline>
          <p className="mt-3 text-xl font-semibold sm:text-2xl">{TAGLINES[Math.max(0, step)]}</p>
          <p className="mt-2 font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground">AI-native. Blockchain-verified. Multi-tenant. Secure.</p>
        </div>
      </div>
    }>
      <div className="space-y-6">
        {step >= 0 && step < 6 && <div className="lg:hidden"><Stepper steps={STEPS} current={step} /></div>}

        {step === -1 && (
          <div className="space-y-5">
            <div><h1 className="text-3xl font-bold sm:text-4xl">Get started</h1><p className="mt-1 text-muted-foreground">Create your company or join an existing one.</p></div>
            {([["new", "Register a new company", "Set up your company, create your first entity and start using NEXUS ERP.", Building], ["join", "Join an existing company", "You'll need an invitation link from your administrator.", Users]] as const).map(([k, t, d, I]) => (
              <button key={k} onClick={() => setMode(k)} className={cn("flex w-full items-start gap-4 border p-4 text-left transition-colors", mode === k ? "border-primary bg-primary/10 glow" : "border-border bg-card hover:border-primary/50")}>
                <span className="grid h-12 w-12 shrink-0 place-items-center border border-border bg-secondary text-primary"><I className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{t}</span><span className="mt-1 block text-sm text-muted-foreground">{d}</span></span>
                <span className={cn("mt-1 h-5 w-5 shrink-0 rounded-full border-2", mode === k ? "border-primary bg-primary shadow-[inset_0_0_0_3px_var(--card)]" : "border-muted-foreground")} />
              </button>
            ))}
            <Button className="w-full" onClick={() => (mode === "join" ? nav({ to: "/invite" }) : next())}>Continue</Button>
            <p className="text-center text-sm text-muted-foreground">Already have an account? <Link to="/" className="text-primary underline underline-offset-4">Sign in</Link></p>
          </div>
        )}

        {step === 0 && (
          <div className="space-y-4">
            <Head t="Set up your account" s="Create your administrator account." />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-4">
                <Field label="Full name" required><Input value={acc.name} onChange={(e) => setAcc({ ...acc, name: e.target.value })} placeholder="Emmanuel Acquah" /></Field>
                <Field label="Work email" required><Input type="email" value={acc.email} onChange={(e) => setAcc({ ...acc, email: e.target.value })} placeholder="you@company.com" /></Field>
                <Field label="Phone (optional)" hint="Used as an MFA fallback."><Input icon={<span>🇬🇭</span>} value={acc.phone} onChange={(e) => setAcc({ ...acc, phone: e.target.value })} placeholder="+233 24 123 4567" /></Field>
              </div>
              <div className="space-y-4">
                <Field label="Password" required><PasswordInput value={acc.pw} onChange={(e) => setAcc({ ...acc, pw: e.target.value })} /></Field>
                <PasswordRules value={acc.pw} />
                <Field label="Confirm password" required error={acc.pw2 && acc.pw !== acc.pw2 ? "Passwords do not match." : undefined}><PasswordInput value={acc.pw2} onChange={(e) => setAcc({ ...acc, pw2: e.target.value })} /></Field>
              </div>
            </div>
            <Checkbox checked={acc.agree} onChange={(v) => setAcc({ ...acc, agree: v })}>I agree to the <a href="#" className="text-primary underline">Terms of Service</a> and <a href="#" className="text-primary underline">Privacy Policy</a>.</Checkbox>
            <Nav ok={!!accOk} />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="eyebrow">Step 2 of 6 · Verify email</p>
            <CheckInbox email={acc.email} primaryLabel="I've clicked the link" onPrimary={next} onBack={back} />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Head t="Tell us about your company" s="This information helps us set up your workspace." />
            <Field label="Company name" required><Input value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} placeholder="JaeLux Ghana Ltd" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Industry" required><Select value={co.industry} onChange={(e) => setCo({ ...co, industry: e.target.value })}>{["Retail & E-commerce", "Manufacturing", "Agriculture", "Logistics", "Services", "Technology"].map((o) => <option key={o}>{o}</option>)}</Select></Field>
              <Field label="Company size" required><Select value={co.size} onChange={(e) => setCo({ ...co, size: e.target.value })}>{["1 - 10 employees", "11 - 50 employees", "51 - 200 employees", "200+ employees"].map((o) => <option key={o}>{o}</option>)}</Select></Field>
            </div>
            <Field label="Country" required><Select value={co.country} onChange={(e) => setCo({ ...co, country: e.target.value })}>{["Ghana", "Nigeria", "Kenya", "South Africa", "Côte d'Ivoire", "Rwanda"].map((o) => <option key={o}>{o}</option>)}</Select></Field>
            <Field label="Website (optional)"><Input value={co.website} onChange={(e) => setCo({ ...co, website: e.target.value })} placeholder="https://www.jaelux.com" /></Field>
            <Nav ok={!!co.name.trim()} />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <Head t="Create your first entity" s="An entity is a legal business unit (e.g. a branch or subsidiary)." />
            <Field label="Entity name" required><Input value={ent.name} onChange={(e) => setEnt({ ...ent, name: e.target.value })} placeholder="JaeLux Accra" /></Field>
            <Field label="Entity type" required><Select value={ent.type} onChange={(e) => setEnt({ ...ent, type: e.target.value })}>{["Head Office", "Branch", "Subsidiary", "Warehouse"].map((o) => <option key={o}>{o}</option>)}</Select></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration number (optional)"><Input value={ent.reg} onChange={(e) => setEnt({ ...ent, reg: e.target.value })} placeholder="CS123456789" /></Field>
              <Field label="Address (optional)"><Input value={ent.address} onChange={(e) => setEnt({ ...ent, address: e.target.value })} placeholder="Accra, Ghana" /></Field>
            </div>
            <Nav ok={!!ent.name.trim()} />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <Head t="Choose a plan" s="Start with a plan that fits your business needs. You can change or upgrade later." />
            <div className="grid gap-3 sm:grid-cols-3">
              {PLANS.map((p) => (
                <button key={p.id} onClick={() => setPlan(p.id)} className={cn("relative flex flex-col border p-4 text-left transition-colors", plan === p.id ? "border-primary bg-primary/10 glow" : "border-border bg-card hover:border-primary/50")}>
                  <span className={cn("font-mono text-sm font-bold uppercase tracking-widest", p.tone)}>{p.name}</span>
                  <span className="mt-1 text-xs text-muted-foreground">{p.desc}</span>
                  <span className="mt-3 text-3xl font-bold">${p.price}<span className="text-xs font-normal text-muted-foreground">/month</span></span>
                  <ul className="mt-3 space-y-1.5">{p.feats.map((f) => <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground"><Check className={cn("h-3.5 w-3.5", p.tone)} />{f}</li>)}</ul>
                  <span className={cn("absolute right-3 top-3 h-4 w-4 rounded-full border-2", plan === p.id ? "border-primary bg-primary" : "border-muted-foreground")} />
                </button>
              ))}
            </div>
            <Nav />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <Head t="Choose your modules" s="Select the modules you want to enable now. You can add more later." />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MODULES.map((m) => {
                const on = mods.includes(m.id);
                return (
                  <button key={m.id} onClick={() => !m.core && setMods(on ? mods.filter((x) => x !== m.id) : [...mods, m.id])} className={cn("flex flex-col items-start gap-3 border p-4 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/50")}>
                    <span className={cn("grid h-8 w-8 place-items-center", on ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground")}>{on ? <Check className="h-4 w-4" /> : <m.I className="h-4 w-4" />}</span>
                    <span><span className="block text-sm font-semibold">{m.name}</span>{m.core && <span className="label-mono">Core</span>}</span>
                  </button>
                );
              })}
            </div>
            <Nav ok={mods.length > 0} />
          </div>
        )}

        {step === 6 && (
          <div className="space-y-5 py-8 text-center">
            <CheckCircle2 className="mx-auto h-20 w-20 text-primary" strokeWidth={1.2} />
            <h1 className="text-3xl font-bold">Company created successfully!</h1>
            <p className="text-muted-foreground">Welcome to {co.name || "your company"}.<br />Your workspace is ready.</p>
            <Button className="w-full" onClick={() => nav({ to: "/workspaces" })}><Briefcase className="h-4 w-4" />Enter workspace</Button>
            <Button variant="outline" className="w-full" onClick={() => nav({ to: "/workspaces" })}>Go to dashboard</Button>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BarChart3, Check, Clock, Globe, HelpCircle, Rows3, Rows4 } from "lucide-react";
import { useState } from "react";
import { AuthShell, Badge, Button, Checkbox, Field, HeroTagline, Input, Logo, PasswordInput, PasswordRules, Select, Stepper } from "@/components/erp/ui";
import { CheckInbox } from "@/components/erp/CheckInbox";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/invite")({
  head: () => ({
    meta: [
      { title: "Accept invitation — Induschain NEXUS ERP" },
      { name: "description", content: "You've been invited to join a company on Induschain NEXUS ERP. Set up your account in four steps." },
      { property: "og:title", content: "Accept invitation — Induschain NEXUS ERP" },
      { property: "og:description", content: "Join your team on Induschain NEXUS ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Invite,
});

const STEPS = ["Welcome", "Account", "Verify", "Preferences"];
const CAPS = ["View General Ledger", "Create Invoices", "Manage Expenses", "Run Financial Reports", "Manage Budgets", "Track Payments", "Reconcile Accounts"];

function Invite() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [agree, setAgree] = useState(false);
  const [view, setView] = useState<"comfortable" | "compact">("comfortable");
  const [notif, setNotif] = useState({ product: true, security: true, tips: false });
  const pwOk = pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
  const accountOk = name.trim() && pwOk && pw === pw2 && agree;

  return (
    <AuthShell heroWidth="lg:w-[38%]" hero={
      <div className="flex h-full flex-col gap-5">
        <Logo />
        <div className="lg:mt-auto">
          <p className="label-mono">You've been invited to</p>
          <h2 className="mt-2 text-3xl font-bold leading-tight sm:text-5xl">JaeLux Ghana Ltd</h2>
          <div className="mt-3"><Badge tone="warning">Finance Manager</Badge></div>
          <p className="mt-5 text-xs text-muted-foreground">Invited by</p>
          <div className="mt-2 flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold">KA</span>
            <div className="min-w-0"><p className="text-sm font-semibold">Kofi Asante</p><p className="truncate text-xs text-muted-foreground">kofi@jaelux.com</p></div>
          </div>
        </div>
        <div className="hidden lg:block"><HeroTagline>Build · Verify · Scale</HeroTagline><p className="mt-2 font-mono text-xs uppercase tracking-widest">African businesses stronger together.</p></div>
      </div>
    }>
      <div className="space-y-6">
        <Stepper steps={STEPS} current={step} />
        <p className="eyebrow">Step {step + 1} of 4 · {STEPS[step]}</p>

        {step === 0 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-3xl font-bold">Welcome to<br />JaeLux Ghana Ltd</h1>
              <p className="mt-2 text-muted-foreground">You've been invited to join as a Finance Manager.</p>
            </div>
            <div className="space-y-4 border border-border bg-card p-4">
              <div className="flex gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center bg-warning text-primary-foreground"><BarChart3 className="h-5 w-5" /></span>
                <div><p className="font-semibold">Finance Manager</p><p className="text-sm text-muted-foreground">JaeLux Ghana Ltd</p></div>
              </div>
              <p className="text-sm text-muted-foreground">Manage financial operations, track transactions, create invoices and generate financial reports.</p>
              <p className="eyebrow">What you'll be able to do</p>
              <div className="flex flex-wrap gap-2">
                {CAPS.slice(0, 7).map((c) => <span key={c} className="border border-border px-2.5 py-1.5 text-xs">{c}</span>)}
                <span className="border border-border px-2.5 py-1.5 text-xs text-muted-foreground">+2 more</span>
              </div>
            </div>
            <Button className="w-full" onClick={() => setStep(1)}>Continue</Button>
            <button className="block w-full text-center text-sm text-primary underline underline-offset-4" onClick={() => nav({ to: "/" })}>Decline invitation</button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div><h1 className="text-3xl font-bold">Set up your account</h1><p className="mt-1 text-muted-foreground">Create your account to get started.</p></div>
            <Field label="Full name" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Emmanuel Acquah" /></Field>
            <Field label="Phone (optional)" hint="Used as an MFA fallback."><Input icon={<span>🇬🇭</span>} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+233 24 123 4567" /></Field>
            <Field label="Password" required><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <PasswordRules value={pw} />
            <Field label="Confirm password" required error={pw2 && pw !== pw2 ? "Passwords do not match." : undefined}><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
            <Checkbox checked={agree} onChange={setAgree}>I agree to the <a href="#" className="text-primary underline">Terms of Service</a> and <a href="#" className="text-primary underline">Privacy Policy</a>.</Checkbox>
            <div className="grid grid-cols-2 gap-3"><Button variant="outline" onClick={() => setStep(0)}>Back</Button><Button disabled={!accountOk} onClick={() => setStep(2)}>Continue</Button></div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <CheckInbox email="emmanuel@company.com" primaryLabel="I've clicked the link" onPrimary={() => setStep(3)} onBack={() => setStep(1)} />
            <div className="flex gap-3 border border-border bg-card p-4 text-sm">
              <HelpCircle className="h-5 w-5 shrink-0 text-primary" />
              <div><p className="font-semibold">Can't find the email?</p><p className="text-muted-foreground">Check your spam folder or search for "Induschain" in your inbox.</p></div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div><h1 className="text-3xl font-bold">Set your preferences</h1><p className="mt-1 text-muted-foreground">Customise your experience (optional).</p></div>
            <Field label="Language"><Select icon={<Globe className="h-4 w-4" />}><option>English (US)</option><option>English (UK)</option><option>Français</option><option>Kiswahili</option></Select></Field>
            <Field label="Timezone"><Select icon={<Clock className="h-4 w-4" />}><option>(GMT+00:00) Accra</option><option>(GMT+01:00) Lagos</option><option>(GMT+03:00) Nairobi</option><option>(GMT+02:00) Johannesburg</option></Select></Field>
            <div className="space-y-2">
              <p className="label-mono">View style</p>
              <div className="grid grid-cols-2 gap-3">
                {([["comfortable", "Comfortable", "More spacing", Rows3], ["compact", "Compact", "More content", Rows4]] as const).map(([k, t, d, I]) => (
                  <button key={k} type="button" onClick={() => setView(k)} className={cn("relative border p-3 text-left", view === k ? "border-primary bg-primary/10" : "border-border bg-card")}>
                    {view === k ? <Check className="h-4 w-4 text-primary" /> : <I className="h-4 w-4 text-muted-foreground" />}
                    <p className="mt-2 text-sm font-semibold">{t}</p><p className={cn("text-xs", view === k ? "text-primary" : "text-muted-foreground")}>{d}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <p className="label-mono">Notifications</p>
              <Checkbox checked={notif.product} onChange={(v) => setNotif({ ...notif, product: v })}>Product updates and new features</Checkbox>
              <Checkbox checked={notif.security} onChange={(v) => setNotif({ ...notif, security: v })}>Security alerts</Checkbox>
              <Checkbox checked={notif.tips} onChange={(v) => setNotif({ ...notif, tips: v })}>Tips and best practices</Checkbox>
            </div>
            <div className="grid grid-cols-2 gap-3"><Button variant="outline" onClick={() => setStep(2)}>Back</Button><Button onClick={() => nav({ to: "/workspaces" })}>Enter workspace</Button></div>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

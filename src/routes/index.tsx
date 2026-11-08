import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, BarChart3, Boxes, Building2, Check, Infinity as InfIcon, Mail, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell, Button, Divider, Field, Input, Logo } from "@/components/erp/ui";
import { CheckInbox } from "@/components/erp/CheckInbox";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in — Induschain NEXUS ERP" },
      { name: "description", content: "Sign in to your Induschain NEXUS ERP account — the AI-native, blockchain-verified ERP for African businesses." },
      { property: "og:title", content: "Sign in — Induschain NEXUS ERP" },
      { property: "og:description", content: "AI-native, blockchain-verified ERP for African and emerging-market businesses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SignIn,
});

type Stage = "form" | "sent" | "verifying" | "verified";

function SignIn() {
  const nav = useNavigate();
  const [stage, setStage] = useState<Stage>("form");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (stage === "verifying") {
      const t = setTimeout(() => setStage("verified"), 1800);
      return () => clearTimeout(t);
    }
    if (stage === "verified") {
      const t = setTimeout(() => nav({ to: "/workspaces" }), 1600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [stage, nav]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      const n = attempts + 1;
      setAttempts(n);
      setError("Please enter a valid email address.");
      if (n >= 3) setBanner("Too many attempts. Try again later.");
      return;
    }
    setError("");
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStage("sent");
    }, 1200);
  };

  return (
    <AuthShell heroWidth="lg:w-[55%]" hero={<Hero />}>
      {stage === "form" && (
        <form onSubmit={submit} noValidate className="space-y-6">
          <div>
            <p className="eyebrow">Sign in</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Welcome back</h1>
            <p className="mt-2 text-muted-foreground">Sign in to your NEXUS ERP account to continue.</p>
          </div>
          {banner && (
            <div role="alert" className="flex items-center gap-3 border border-destructive bg-destructive/15 px-3 py-2.5 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
              <span className="flex-1">{banner}</span>
              <button type="button" aria-label="Dismiss" onClick={() => { setBanner(""); setAttempts(0); }}><X className="h-4 w-4" /></button>
            </div>
          )}
          <Field label="Email" required error={error}>
            <Input type="email" icon={<Mail className="h-4 w-4" />} placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} disabled={loading} autoComplete="email" />
          </Field>
          <Button type="submit" className="w-full" loading={loading}>
            {loading ? "Sending link..." : <>Continue with email <ArrowRight className="h-4 w-4" /></>}
          </Button>
          <Divider />
          <Button type="button" variant="outline" className="w-full normal-case tracking-normal font-sans text-sm" onClick={() => setStage("verifying")}>
            <Building2 className="h-4 w-4" /> Continue with SSO
          </Button>
          <p className="text-center text-sm">
            Don't have an account? <Link to="/register" className="text-primary underline underline-offset-4">Register</Link>
          </p>
          <p className="text-center text-xs text-muted-foreground">
            By continuing, you agree to our <a className="text-primary underline" href="#">Terms of Service</a> and <a className="text-primary underline" href="#">Privacy Policy</a>.
          </p>
          <p className="text-center text-xs text-muted-foreground">
            Have an invite? <Link to="/invite" className="text-primary underline">Accept invitation</Link>
          </p>
        </form>
      )}
      {stage === "sent" && (
        <div className="space-y-4">
          <p className="eyebrow">Sign in</p>
          <CheckInbox email={email} intro="We've sent a secure sign-in link to" primaryLabel="Open link (demo)" onPrimary={() => setStage("verifying")} onBack={() => setStage("form")} />
        </div>
      )}
      {(stage === "verifying" || stage === "verified") && (
        <div className="space-y-6 py-10 text-center">
          <p className="eyebrow">Sign in</p>
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-full border-2 border-primary/40 glow">
            <Check className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-3xl font-bold">{stage === "verifying" ? "Verifying your link" : "You're in."}</h2>
          <p className="text-muted-foreground">{stage === "verifying" ? "Please wait while we securely verify your sign-in link." : "Setting up your workspace and redirecting..."}</p>
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )}
    </AuthShell>
  );
}

function Hero() {
  return (
    <div className="flex h-full flex-col gap-6">
      <Logo />
      <div className="relative mt-4 lg:mt-auto">
        <div className="absolute right-0 top-0 hidden gap-3 sm:flex sm:flex-col">
          {[BarChart3, Boxes, ShieldCheck].map((I, i) => (
            <span key={i} className="grid h-11 w-11 place-items-center border border-primary/50 bg-background/60 text-primary backdrop-blur"><I className="h-5 w-5" /></span>
          ))}
        </div>
        <h2 className="text-4xl font-bold leading-[0.95] sm:text-5xl lg:text-7xl">
          Run your<br />business.<br /><span className="text-primary">Verified.</span>
        </h2>
        <p className="mt-4 max-w-md text-sm text-foreground/85 sm:text-base">An AI-native, blockchain-verified ERP for African and emerging-market businesses.</p>
      </div>
      <dl className="hidden grid-cols-3 divide-x divide-border/60 border-t border-border/60 pt-6 sm:grid">
        <div className="px-2"><dt className="text-2xl font-bold">22</dt><dd className="label-mono">Modules</dd></div>
        <div className="px-4"><dt className="text-2xl font-bold">21</dt><dd className="label-mono">Roles</dd></div>
        <div className="px-4"><dt><InfIcon className="h-7 w-7 text-primary" /></dt><dd className="label-mono">On-chain verified</dd></div>
      </dl>
    </div>
  );
}

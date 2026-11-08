import { ArrowLeft, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./ui";

export function CheckInbox({ email, onBack, primaryLabel, onPrimary, intro = "We've sent a verification link to" }: { email: string; onBack: () => void; primaryLabel?: string; onPrimary?: () => void; intro?: string }) {
  const [secs, setSecs] = useState(55);
  useEffect(() => {
    if (secs <= 0) return;
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secs]);
  return (
    <div className="space-y-5 text-center">
      <Mail className="mx-auto h-12 w-12 text-primary" strokeWidth={1.4} />
      <div>
        <h2 className="text-2xl font-bold sm:text-3xl">Check your inbox</h2>
        <p className="mt-2 text-sm text-muted-foreground">{intro}</p>
      </div>
      <div className="break-all bg-secondary px-4 py-2.5 font-mono text-sm text-primary">{email || "you@company.com"}</div>
      <p className="text-sm text-muted-foreground">Click the link in your email to continue. The link will expire in 10 minutes.</p>
      {primaryLabel && <Button className="w-full" onClick={onPrimary}>{primaryLabel}</Button>}
      <Button variant="outline" className="w-full" disabled={secs > 0} onClick={() => setSecs(55)}>
        Resend link {secs > 0 ? `(${secs}s)` : ""}
      </Button>
      <button onClick={onBack} className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Use a different email
      </button>
    </div>
  );
}

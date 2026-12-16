import * as Dialog from "@radix-ui/react-dialog";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BookMarked, Mic, MicOff, Search, Sparkles, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ask, SUGGESTIONS, type Answer } from "@/lib/nexus/ask";
import { MODULES } from "@/lib/nexus/modules";
import { fmt } from "@/lib/nexus/money";
import { useNexus } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-GH";
  window.speechSynthesis.speak(u);
}

/** Ask-anything command bar (BI-03) with voice input and read-aloud (IN-06). */
export function AskBar({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { state } = useNexus();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const [voiceOk, setVoiceOk] = useState(false);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    setVoiceOk(!!(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);
  useEffect(() => {
    if (!open) {
      setAnswer(null);
      setQ("");
      recRef.current?.stop();
    }
  }, [open]);

  const run = (text: string) => {
    setQ(text);
    setAnswer(ask(text, state));
  };

  const toggleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = state.settings.lang === "fr" ? "fr-FR" : "en-GB";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      if (text) run(text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const modMatches =
    q.length >= 2 && !answer
      ? MODULES.filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(q.toLowerCase())).slice(
          0,
          5,
        )
      : [];
  const max =
    answer?.ok && answer.chart ? Math.max(...answer.chart.map((c) => Math.abs(c.value)), 1) : 1;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-[8vh] z-50 flex max-h-[84vh] w-[min(44rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col border border-border bg-card shadow-2xl focus:outline-none">
          <Dialog.Title className="sr-only">Ask anything</Dialog.Title>
          <Dialog.Description className="sr-only">
            Ask a question about your business in plain words. Answers come from your own data, with
            sources.
          </Dialog.Description>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) run(q);
            }}
            className="flex items-center gap-2 border-b border-border p-3"
          >
            <Search className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setAnswer(null);
              }}
              placeholder="Ask about cash, sales, VAT, stock… or jump to a module"
              aria-label="Question"
              className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            {voiceOk && (
              <button
                type="button"
                onClick={toggleVoice}
                aria-pressed={listening}
                aria-label={listening ? "Stop listening" : "Ask by voice"}
                className={cn(
                  "grid h-11 w-11 shrink-0 place-items-center border",
                  listening
                    ? "animate-pulse border-destructive text-destructive"
                    : "border-border hover:border-primary hover:text-primary",
                )}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <Dialog.Close
              className="grid h-11 w-11 shrink-0 place-items-center border border-border hover:border-primary"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </form>
          <div className="overflow-y-auto p-4" aria-live="polite">
            {!answer && modMatches.length === 0 && (
              <div>
                <p className="label-mono mb-2">Try asking</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => run(s)}
                      className="flex min-h-11 items-center gap-2 border border-border px-3 py-2 text-left text-sm hover:border-primary hover:text-primary"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet" aria-hidden />
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {modMatches.length > 0 && (
              <ul className="space-y-1">
                {modMatches.map((m) => (
                  <li key={m.id}>
                    <button
                      onClick={() => {
                        onOpenChange(false);
                        void nav({
                          to: m.screen ?? "/app/m/$moduleId",
                          params: { moduleId: m.id } as never,
                        });
                      }}
                      className="flex min-h-11 w-full items-center gap-3 border border-transparent px-2 text-left hover:border-border hover:bg-secondary/50"
                    >
                      <m.icon className="h-4 w-4 text-primary" aria-hidden />
                      <span className="flex-1 text-sm">{m.name}</span>
                      <span className="font-mono text-[0.65rem] text-muted-foreground">
                        {m.id} · W{m.wave}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
                <li>
                  <button onClick={() => run(q)} className="mt-2 text-sm text-primary underline">
                    Ask “{q}” instead
                  </button>
                </li>
              </ul>
            )}
            {answer && !answer.ok && (
              <div className="space-y-3">
                <p className="font-semibold">I can’t answer that reliably.</p>
                <p className="text-sm text-muted-foreground">{answer.reason}</p>
                <div className="flex flex-wrap gap-2">
                  {answer.suggestions.slice(0, 4).map((s) => (
                    <button
                      key={s}
                      onClick={() => run(s)}
                      className="border border-border px-2 py-1.5 text-xs hover:border-primary"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {answer?.ok && (
              <article className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="label-mono">{answer.headline}</p>
                    {answer.figure && (
                      <p className="mt-1 break-words font-mono text-2xl font-bold text-primary sm:text-3xl">
                        {answer.figure}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      speak(
                        `${answer.headline}. ${answer.figure ?? ""}. ${answer.detail.join(" ")}`,
                      )
                    }
                    className="grid h-11 w-11 shrink-0 place-items-center border border-border hover:border-primary"
                    aria-label="Read answer aloud"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
                <ul className="space-y-1.5 text-sm">
                  {answer.detail.map((d) => (
                    <li key={d} className="flex gap-2">
                      <span className="mt-2 h-1 w-1 shrink-0 bg-primary" aria-hidden />
                      {d}
                    </li>
                  ))}
                </ul>
                {answer.chart && (
                  <ul className="space-y-1.5" aria-label="Chart of the answer">
                    {answer.chart.map((c) => (
                      <li
                        key={c.label}
                        className="grid grid-cols-[6rem_1fr_auto] items-center gap-2 text-xs"
                      >
                        <span className="truncate text-muted-foreground">{c.label}</span>
                        <span className="h-3 bg-secondary">
                          <span
                            className={cn(
                              "block h-full",
                              c.value < 0 ? "bg-warning" : "bg-primary",
                            )}
                            style={{ width: `${(Math.abs(c.value) / max) * 100}%` }}
                          />
                        </span>
                        <span className="font-mono tabular-nums">
                          {c.value > 1000 || c.value < -1000
                            ? fmt(c.value, "GHS", { compact: true })
                            : c.value}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="space-y-2 border-t border-border pt-3 text-xs">
                  <p className="flex gap-2 text-muted-foreground">
                    <BookMarked className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>
                      <span className="text-foreground">Definition: </span>
                      {answer.definition}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    <span className="text-foreground">Sources: </span>
                    {answer.sources.slice(0, 8).join(" · ")}
                    {answer.sources.length > 8 ? ` · +${answer.sources.length - 8} more` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Computed from your ledger with governed metrics; no AI model was called and
                    nothing left your device.
                  </p>
                </div>
                {answer.link && (
                  <Link
                    to={answer.link.to}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
                  >
                    {answer.link.label}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </article>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import {
  Banknote,
  Check,
  CreditCard,
  GraduationCap,
  Loader2,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  ShieldAlert,
  Smartphone,
  Tag,
  Trash2,
  WifiOff,
  X,
  MessageCircle,
  Lock,
  RotateCcw,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AiNote, Amount, Badge, Drawer, Note, Panel, report } from "@/components/nexus/kit";
import { project, type Movement } from "@/lib/nexus/inventory";
import { allocate, fmt, fromMajor, money } from "@/lib/nexus/money";
import { STATE_COPY, fraudCheck, route, type PayState } from "@/lib/nexus/payments";
import { applyPromos } from "@/lib/nexus/promotions";
import { determineVat, findVatRule } from "@/lib/nexus/rules";
import { CUR, ITEMS, TODAY, type Item } from "@/lib/nexus/seed";
import { useNexus, type Receipt } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/pos")({
  head: () => ({ meta: [{ title: "Point of sale — NEXUS ERP" }] }),
  component: Pos,
});

type Line = { item: Item; qty: number };
type TenderMethod = "cash" | "momo" | "card";
const g = (n: number) => fmt(n, CUR);
const CATS = ["All", ...Array.from(new Set(ITEMS.map((i) => i.category)))];

function Pos() {
  const { state, dispatch, online } = useNexus();
  const [lines, setLines] = useState<Line[]>([]);
  const [cat, setCat] = useState("All");
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const [ageCheck, setAgeCheck] = useState<Item | null>(null);
  const [pay, setPay] = useState<TenderMethod | null>(null);
  const [tenders, setTenders] = useState<{ method: TenderMethod; amount: number; ref?: string }[]>(
    [],
  );
  const [done, setDone] = useState<Receipt | null>(null);
  const [training, setTraining] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  const shift = state.shifts.find((s) => s.status === "open");
  const onHand = useMemo(() => {
    const p = project(state.movements);
    return new Map(ITEMS.map((i) => [i.id, p.positions.get(`${i.id}@OSU`)?.onHand ?? 0]));
  }, [state.movements]);
  const inBasket = (id: string) => lines.find((l) => l.item.id === id)?.qty ?? 0;

  const hour = new Date().getHours();
  const promo = useMemo(
    () =>
      applyPromos(
        lines.map((l) => ({ item: l.item.id, qty: l.qty, unit: l.item.price })),
        {
          date: TODAY,
          hour,
          categoryOf: (id) => ITEMS.find((i) => i.id === id)?.category ?? "",
          currency: CUR,
        },
      ),
    [lines, hour],
  );
  const subtotal = lines.reduce((s, l) => s + l.qty * l.item.price, 0);
  const total = subtotal - promo.discount;
  const tax = useMemo(
    () =>
      total > 0
        ? determineVat({
            jurisdiction: "GH",
            amount: money(total, CUR),
            date: TODAY,
            inclusive: true,
          })
        : null,
    [total],
  );
  const rule = findVatRule("GH", TODAY);
  const paid = tenders.reduce((s, t) => s + t.amount, 0);
  const due = total - paid;

  const add = (it: Item) => {
    const left = (onHand.get(it.id) ?? 0) - inBasket(it.id);
    if (left <= 0) {
      setScanMsg(`${it.name} is out of stock at Osu. Check other stores in Inventory.`);
      return;
    }
    if (it.ageRestricted && inBasket(it.id) === 0) {
      setAgeCheck(it);
      return;
    }
    setLines((ls) =>
      ls.some((l) => l.item.id === it.id)
        ? ls.map((l) => (l.item.id === it.id ? { ...l, qty: l.qty + 1 } : l))
        : [...ls, { item: it, qty: 1 }],
    );
    setScanMsg("");
  };
  const setQty = (id: string, q: number) =>
    setLines((ls) =>
      q <= 0
        ? ls.filter((l) => l.item.id !== id)
        : ls.map((l) => (l.item.id === id ? { ...l, qty: Math.min(q, onHand.get(id) ?? q) } : l)),
    );
  const clear = () => {
    setLines([]);
    setTenders([]);
    setPay(null);
  };

  const onScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scan.replace(/\D/g, "");
    const it = ITEMS.find(
      (i) =>
        i.barcode === code ||
        i.sku.toLowerCase() === scan.trim().toLowerCase() ||
        i.name.toLowerCase().includes(scan.trim().toLowerCase()),
    );
    if (it && scan.trim()) add(it);
    else setScanMsg(`No item matches “${scan}”. Try the picture keys or check the barcode.`);
    setScan("");
  };

  const complete = (finalTenders: { method: TenderMethod; amount: number; ref?: string }[]) => {
    if (!tax || !shift) return;
    if (training) {
      setDone(buildReceipt(finalTenders, 0, []));
      return;
    }
    const seq = state.receiptSeq + 1;
    const ids = lines.map((_, i) => `pos-${seq}-${i}`);
    const mvs: Movement[] = lines.map((l, i) => ({
      id: ids[i]!,
      item: l.item.id,
      location: "OSU",
      type: "issue",
      qty: -l.qty,
      at: new Date().toISOString(),
      device: "T01",
      deviceSeq: seq * 100 + i,
      ref: `ACC-T01-${String(seq).padStart(6, "0")}`,
    }));
    const proj = project([...state.movements, ...mvs]);
    const cost = ids.reduce((s, id) => s + (proj.costs.get(id) ?? 0), 0);
    const rec = buildReceipt(finalTenders, cost, mvs);
    const r = dispatch({ type: "sale", receipt: rec, movements: mvs });
    if (report(r)) setDone(rec);
  };

  function buildReceipt(
    ts: { method: TenderMethod; amount: number; ref?: string }[],
    cost: number,
    _m: Movement[],
  ): Receipt {
    const seq = state.receiptSeq + 1;
    const discounts =
      promo.discount > 0
        ? allocate(
            money(promo.discount, CUR),
            lines.map((l) => l.qty * l.item.price),
          )
        : [];
    const change = Math.max(0, ts.reduce((s, t) => s + t.amount, 0) - total);
    const tenderOut = ts.map((t) =>
      t.method === "cash" && change > 0 ? { ...t, amount: t.amount - change } : t,
    );
    return {
      id: `rc-${seq}`,
      number: `ACC-T01-${String(seq).padStart(6, "0")}`,
      at: new Date().toISOString(),
      lines: lines.map((l, i) => ({
        item: l.item.id,
        name: l.item.name,
        qty: l.qty,
        unit: l.item.price,
        discount: discounts[i]?.minor ?? 0,
      })),
      tax: {
        net: tax!.net,
        tax: tax!.tax,
        gross: tax!.gross,
        lines: tax!.lines,
        ruleVersion: tax!.ruleVersion,
      },
      tenders: tenderOut,
      cashier: "Abena Badu",
      shift: shift!.id,
      synced: online,
      cost,
      channel: "print",
      fiscal: {
        status: online ? "signed" : "queued",
        code: online
          ? `EVAT-${String(seq).slice(-6)}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : "pending",
      },
    };
  }

  useEffect(() => {
    if (done) {
      const t = setTimeout(() => scanRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [done]);

  const visible = ITEMS.filter((i) => cat === "All" || i.category === cat);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <span className="border border-primary/50 px-1.5 py-0.5 text-[0.6rem]">PS</span>Register
            T01 · Osu store
          </p>
          <h1 className="mt-1 text-2xl font-bold">Point of sale</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!online && (
            <Badge tone="warning">
              <WifiOff className="mr-1 h-3 w-3" />
              Offline: selling normally
            </Badge>
          )}
          <button
            onClick={() => setTraining(!training)}
            aria-pressed={training}
            className={cn(
              "inline-flex h-10 items-center gap-2 border px-3 text-xs",
              training ? "border-warning bg-warning/15 text-warning" : "border-border",
            )}
          >
            <GraduationCap className="h-4 w-4" />
            {training ? "Training mode on: nothing is saved" : "Training mode"}
          </button>
          <ShiftControl />
        </div>
      </div>

      {!shift ? (
        <OpenShift />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
          <div className="min-w-0 space-y-3">
            <form onSubmit={onScan} className="flex gap-2">
              <label className="relative flex-1">
                <span className="sr-only">Scan a barcode or search</span>
                <ScanBarcode
                  className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary"
                  aria-hidden
                />
                <input
                  ref={scanRef}
                  autoFocus
                  value={scan}
                  onChange={(e) => setScan(e.target.value)}
                  placeholder="Scan barcode, or type an item name"
                  className="h-12 w-full border border-input bg-surface pl-11 pr-3 text-base focus:border-primary focus:outline-none"
                />
              </label>
              <button className="h-12 border border-border px-4 font-mono text-xs uppercase tracking-widest hover:border-primary">
                Add
              </button>
            </form>
            {scanMsg && (
              <p role="alert" className="text-sm text-warning">
                {scanMsg}
              </p>
            )}
            <div role="tablist" aria-label="Categories" className="flex gap-1 overflow-x-auto">
              {CATS.map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={cat === c}
                  onClick={() => setCat(c)}
                  className={cn(
                    "h-10 shrink-0 border px-3 text-sm",
                    cat === c
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-primary",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            {/* Picture quick-keys (PS-01, PS-21, IN-21): big targets, icon + name + price + stock */}
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {visible.map((it) => {
                const left = (onHand.get(it.id) ?? 0) - inBasket(it.id);
                return (
                  <li key={it.id}>
                    <button
                      onClick={() => add(it)}
                      disabled={left <= 0}
                      className="group relative flex h-full min-h-32 w-full flex-col items-start gap-1 border border-border bg-card p-3 text-left transition-colors hover:border-primary disabled:opacity-40"
                      aria-label={`${it.name}, ${g(it.price)}, ${left} in stock${it.ageRestricted ? ", age restricted" : ""}`}
                    >
                      <span className="text-4xl leading-none" aria-hidden>
                        {it.emoji}
                      </span>
                      <span className="line-clamp-2 text-sm font-medium leading-tight">
                        {it.name}
                      </span>
                      <span className="mt-auto flex w-full items-end justify-between gap-1">
                        <span className="font-mono text-sm font-bold text-primary">
                          {g(it.price)}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-[0.65rem]",
                            left <= it.base ? "text-warning" : "text-muted-foreground",
                          )}
                        >
                          {left} left
                        </span>
                      </span>
                      {it.ageRestricted && (
                        <span className="absolute right-2 top-2 border border-warning px-1 font-mono text-[0.55rem] text-warning">
                          18+
                        </span>
                      )}
                      {inBasket(it.id) > 0 && (
                        <span className="absolute left-2 top-2 grid h-6 min-w-6 place-items-center bg-primary px-1 font-mono text-xs font-bold text-primary-foreground">
                          {inBasket(it.id)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <Panel
            title={`Basket · ${lines.reduce((s, l) => s + l.qty, 0)} items`}
            actions={
              lines.length > 0 && (
                <button
                  onClick={clear}
                  className="inline-flex h-9 items-center gap-1 border border-border px-2 text-xs hover:border-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Void
                </button>
              )
            }
            className="lg:sticky lg:top-20 lg:self-start"
            bodyClass="p-0"
          >
            {lines.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                Tap a picture or scan a barcode to start a sale.
              </p>
            ) : (
              <ul className="max-h-[38vh] divide-y divide-border overflow-y-auto">
                {lines.map((l) => (
                  <li key={l.item.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="text-2xl" aria-hidden>
                      {l.item.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{l.item.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {g(l.item.price)}
                      </span>
                    </span>
                    <span className="flex items-center">
                      <button
                        onClick={() => setQty(l.item.id, l.qty - 1)}
                        className="grid h-10 w-10 place-items-center border border-border"
                        aria-label={`One less ${l.item.name}`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center font-mono text-sm" aria-live="polite">
                        {l.qty}
                      </span>
                      <button
                        onClick={() => add(l.item)}
                        className="grid h-10 w-10 place-items-center border border-border"
                        aria-label={`One more ${l.item.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </span>
                    <span className="w-24 text-right font-mono text-sm">
                      {g(l.qty * l.item.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-1.5 border-t border-border p-3 text-sm">
              <Row k="Subtotal" v={g(subtotal)} />
              {promo.applied.map((a) => (
                <Row
                  key={a.promo + a.detail}
                  k={
                    <span className="flex items-center gap-1 text-success">
                      <Tag className="h-3 w-3" />
                      {a.label}
                    </span>
                  }
                  v={<span className="text-success">−{g(a.amount)}</span>}
                />
              ))}
              {tax?.lines.map((l) => (
                <Row
                  key={l.code}
                  k={
                    <span className="text-muted-foreground">
                      incl. {l.label} {(l.rate / 10_000).toFixed(1)}%
                    </span>
                  }
                  v={<span className="text-muted-foreground">{g(l.amount.minor)}</span>}
                />
              ))}
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <span className="font-semibold">Total</span>
                <span className="font-mono text-2xl font-bold text-primary">{g(total)}</span>
              </div>
              {tenders.length > 0 && (
                <>
                  {tenders.map((t, i) => (
                    <Row key={i} k={`Paid · ${t.method}`} v={g(t.amount)} />
                  ))}
                  <Row k={<b>Still to pay</b>} v={<b>{g(Math.max(0, due))}</b>} />
                </>
              )}
              <p className="flex flex-wrap items-center gap-1 pt-1 text-[0.65rem] text-muted-foreground">
                <Lock className="h-3 w-3" />
                Tax from signed on-device rules bundle {rule.id} v{rule.version}; same engine as the
                server.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 border-t border-border p-3">
              {(
                [
                  ["cash", Banknote, "Cash"],
                  ["momo", Smartphone, "MoMo"],
                  ["card", CreditCard, "Card"],
                ] as const
              ).map(([m, I, label]) => (
                <button
                  key={m}
                  disabled={total <= 0 || due <= 0}
                  onClick={() => setPay(m)}
                  className="flex min-h-16 flex-col items-center justify-center gap-1 border border-border font-mono text-xs uppercase tracking-wider hover:border-primary hover:text-primary disabled:opacity-40"
                >
                  <I className="h-5 w-5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {pay && tax && (
        <TenderDrawer
          method={pay}
          due={due}
          online={online}
          onClose={() => setPay(null)}
          onPaid={(t) => {
            const next = [...tenders, t];
            setPay(null);
            if (next.reduce((s, x) => s + x.amount, 0) >= total) {
              complete(next);
            } else setTenders(next);
          }}
        />
      )}

      {ageCheck && (
        <Drawer
          open
          onOpenChange={(v) => !v && setAgeCheck(null)}
          title="Age check required"
          description={`${ageCheck.name} can only be sold to people aged 18 or over (PS-22).`}
        >
          <div className="space-y-4">
            <Note tone="warning">
              Ask to see a Ghana Card, passport or driving licence if the customer looks under 25.
            </Note>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setAgeCheck(null)}
                className="h-12 border border-border font-mono text-xs uppercase tracking-widest"
              >
                Refuse sale
              </button>
              <button
                onClick={() => {
                  const it = ageCheck;
                  setAgeCheck(null);
                  setLines((ls) => [...ls, { item: it, qty: 1 }]);
                }}
                className="h-12 bg-primary font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
              >
                Customer is 18+
              </button>
            </div>
          </div>
        </Drawer>
      )}

      {done && (
        <ReceiptView
          receipt={done}
          training={training}
          onNext={() => {
            setDone(null);
            clear();
          }}
        />
      )}
    </div>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate">{k}</span>
      <span className="shrink-0 font-mono">{v}</span>
    </div>
  );
}

/** Tender capture. MoMo shows the explicit payment state machine, routing reason and fraud decision. */
function TenderDrawer({
  method,
  due,
  online,
  onClose,
  onPaid,
}: {
  method: TenderMethod;
  due: number;
  online: boolean;
  onClose: () => void;
  onPaid: (t: { method: TenderMethod; amount: number; ref?: string }) => void;
}) {
  const [amount, setAmount] = useState((due / 100).toFixed(2));
  const [phone, setPhone] = useState("024 ");
  const [st, setSt] = useState<PayState | "offline-intent" | null>(null);
  const minor = (() => {
    try {
      return fromMajor(amount || "0", CUR).minor;
    } catch {
      return 0;
    }
  })();
  const decision = useMemo(
    () => route(money(Math.min(minor, due) || due, CUR), method === "momo" ? "momo" : "card", "GH"),
    [minor, due, method],
  );
  const fraud = useMemo(
    () =>
      fraudCheck({
        amount: money(minor || due, CUR),
        payerHistory: 4,
        velocity1h: 0,
        newDevice: false,
        avgTicket: 9_000,
        nightTime: false,
      }),
    [minor, due],
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));

  const quick = [
    due,
    Math.ceil(due / 1000) * 1000,
    Math.ceil(due / 5000) * 5000,
    Math.ceil(due / 10000) * 10000,
  ]
    .filter((v, i, a) => a.indexOf(v) === i && v >= due)
    .slice(0, 4);
  const startMomo = (dropNetwork = false) => {
    if (!online) {
      setSt("offline-intent");
      return;
    }
    setSt("pending");
    if (dropNetwork) {
      later(1400, () => setSt("unknown"));
      later(3400, () => setSt("captured"));
    } else later(2200, () => setSt("captured"));
  };
  const payAmount = method === "cash" ? minor : Math.min(minor, due);

  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={method === "cash" ? "Cash" : method === "momo" ? "Mobile money" : "Card"}
      description={`To pay: ${g(due)}`}
    >
      <div className="space-y-4">
        <label className="block">
          <span className="label-mono">
            Amount {method === "cash" ? "received" : "to charge"} (GHS)
          </span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 h-14 w-full border border-input bg-surface px-3 font-mono text-2xl focus:border-primary focus:outline-none"
          />
        </label>
        {method === "cash" && (
          <>
            <div className="grid grid-cols-4 gap-1.5">
              {quick.map((v) => (
                <button
                  key={v}
                  onClick={() => setAmount((v / 100).toFixed(2))}
                  className="h-12 border border-border font-mono text-sm hover:border-primary"
                >
                  {(v / 100).toFixed(0)}
                </button>
              ))}
            </div>
            {minor >= due && (
              <p className="text-lg">
                Change to give: <b className="font-mono text-success">{g(minor - due)}</b>
              </p>
            )}
            <button
              disabled={minor <= 0}
              onClick={() => onPaid({ method: "cash", amount: minor })}
              className="h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-50"
            >
              {minor >= due ? "Complete sale" : "Take part payment"}
            </button>
          </>
        )}
        {method === "momo" && (
          <>
            <label className="block">
              <span className="label-mono">Customer's MoMo number</span>
              <input
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 h-12 w-full border border-input bg-surface px-3 font-mono text-lg focus:border-primary focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Route:</span>
              <b>{decision.provider?.name ?? "none"}</b>
              <AiNote
                label="Routed"
                reason={decision.reason}
                sources={decision.candidates.map(
                  (c) => `${c.provider.name} · fee ${(c.fee / 100).toFixed(2)}`,
                )}
                compact
              />
              <AiNote
                label={`Fraud: ${fraud.decision}`}
                confidence={1 - fraud.score / 100}
                reason={
                  <>
                    {fraud.reasons.join("; ")}. Decided in {fraud.ms.toFixed(2)} ms (target 200 ms).
                  </>
                }
                compact
              />
            </div>
            {!st && (
              <div className="space-y-2">
                <button
                  disabled={phone.replace(/\D/g, "").length < 10}
                  onClick={() => startMomo()}
                  className="h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground disabled:opacity-50"
                >
                  Send payment prompt
                </button>
                <button
                  disabled={phone.replace(/\D/g, "").length < 10}
                  onClick={() => startMomo(true)}
                  className="h-10 w-full border border-dashed border-border text-xs text-muted-foreground hover:border-warning hover:text-warning disabled:opacity-40"
                >
                  Practise: network drops during payment
                </button>
                <p className="text-xs text-muted-foreground">
                  Or show the store's MoMo QR code. Customers on feature phones can approve by USSD
                  *170#.
                </p>
              </div>
            )}
            {st && st !== "offline-intent" && (
              <div
                role="status"
                className={cn(
                  "space-y-2 border p-4",
                  st === "captured"
                    ? "border-success bg-success/10"
                    : st === "unknown"
                      ? "border-warning bg-warning/10"
                      : "border-primary/50",
                )}
              >
                <p className="flex items-center gap-2 font-semibold">
                  {st === "captured" ? (
                    <Check className="h-5 w-5 text-success" />
                  ) : (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  )}
                  {STATE_COPY[st].label}
                </p>
                <p className="text-sm text-muted-foreground">{STATE_COPY[st].explain}</p>
                {st === "captured" && (
                  <button
                    onClick={() =>
                      onPaid({
                        method: "momo",
                        amount: payAmount,
                        ref: `MTN-${Date.now().toString().slice(-8)}`,
                      })
                    }
                    className="h-12 w-full bg-success font-mono text-xs font-semibold uppercase tracking-widest text-background"
                  >
                    Continue
                  </button>
                )}
              </div>
            )}
            {st === "offline-intent" && (
              <div className="space-y-2 border border-warning bg-warning/10 p-4">
                <p className="flex items-center gap-2 font-semibold">
                  <WifiOff className="h-5 w-5" />
                  Saved as an offline payment
                </p>
                <p className="text-sm text-muted-foreground">
                  Ask the customer to approve the prompt when it arrives, or pay by QR. The payment
                  carries a unique key, so when the till reconnects it settles once and is never
                  charged twice (PF-D13).
                </p>
                <button
                  onClick={() =>
                    onPaid({ method: "momo", amount: payAmount, ref: "offline-intent" })
                  }
                  className="h-12 w-full bg-warning font-mono text-xs font-semibold uppercase tracking-widest text-background"
                >
                  Complete sale
                </button>
              </div>
            )}
          </>
        )}
        {method === "card" && (
          <>
            <Note>
              Tap, insert or swipe on the paired terminal. Card data goes straight to the certified
              terminal (point-to-point encryption) and never touches NEXUS (PF-D06).
            </Note>
            <button
              onClick={() =>
                onPaid({
                  method: "card",
                  amount: payAmount,
                  ref: `PSK-${Date.now().toString().slice(-6)}`,
                })
              }
              className="h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground"
            >
              Card approved · continue
            </button>
          </>
        )}
      </div>
    </Drawer>
  );
}

function ReceiptView({
  receipt,
  training,
  onNext,
}: {
  receipt: Receipt;
  training: boolean;
  onNext: () => void;
}) {
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onNext()}
      title={training ? "Practice receipt (not saved)" : "Sale complete"}
      description={receipt.number}
    >
      <div className="space-y-4">
        <div className="mx-auto max-w-xs bg-[#f6f3ea] p-4 font-mono text-[0.72rem] leading-relaxed text-[#1b1b1b] shadow-inner">
          <p className="text-center font-bold">JAELUX GHANA LTD</p>
          <p className="text-center">Osu, Oxford St · TIN C0012345678</p>
          <p className="text-center">VAT INVOICE / RECEIPT</p>
          <p className="mt-2 border-t border-dashed border-[#999] pt-1">
            {receipt.number} {new Date(receipt.at).toLocaleString("en-GH")}
          </p>
          <p>Cashier: {receipt.cashier}</p>
          <div className="mt-1 border-t border-dashed border-[#999] pt-1">
            {receipt.lines.map((l) => (
              <div key={l.item}>
                <div className="flex justify-between">
                  <span className="truncate pr-2">{l.name}</span>
                  <span>{((l.qty * l.unit) / 100).toFixed(2)}</span>
                </div>
                <div className="pl-2 text-[#555]">
                  {l.qty} × {(l.unit / 100).toFixed(2)}
                  {l.discount ? `  promo −${(l.discount / 100).toFixed(2)}` : ""}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1 border-t border-dashed border-[#999] pt-1">
            <div className="flex justify-between">
              <span>Net</span>
              <span>{(receipt.tax.net.minor / 100).toFixed(2)}</span>
            </div>
            {receipt.tax.lines.map((l) => (
              <div key={l.code} className="flex justify-between">
                <span>
                  {l.label} {(l.rate / 10_000).toFixed(1)}%
                </span>
                <span>{(l.amount.minor / 100).toFixed(2)}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold">
              <span>TOTAL GHS</span>
              <span>{(receipt.tax.gross.minor / 100).toFixed(2)}</span>
            </div>
            {receipt.tenders.map((t, i) => (
              <div key={i} className="flex justify-between">
                <span>
                  {t.method.toUpperCase()}
                  {t.ref ? ` ${t.ref}` : ""}
                </span>
                <span>{(t.amount / 100).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 border-t border-dashed border-[#999] pt-1 text-center">
            {receipt.fiscal.status === "signed"
              ? `GRA E-VAT: ${receipt.fiscal.code}`
              : "E-VAT: queued offline · will sign on sync"}
          </p>
          <p className="text-center text-[#555]">Rules {receipt.tax.ruleVersion} · Thank you!</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => window.print()}
            className="flex min-h-14 flex-col items-center justify-center gap-1 border border-border text-xs hover:border-primary"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
          <button
            onClick={() => report({ ok: true, message: "Receipt link sent by SMS." })}
            className="flex min-h-14 flex-col items-center justify-center gap-1 border border-border text-xs hover:border-primary"
          >
            <Smartphone className="h-4 w-4" />
            SMS
          </button>
          <button
            onClick={() => report({ ok: true, message: "Receipt sent on WhatsApp." })}
            className="flex min-h-14 flex-col items-center justify-center gap-1 border border-border text-xs hover:border-primary"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </button>
        </div>
        <button
          autoFocus
          onClick={onNext}
          className="h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground"
        >
          Next customer
        </button>
      </div>
    </Drawer>
  );
}

function OpenShift() {
  const { dispatch } = useNexus();
  const [float, setFloat] = useState("500.00");
  return (
    <Panel title="Open a shift" subtitle="Count the float in the drawer before the first sale.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          report(dispatch({ type: "openShift", float: fromMajor(float, CUR).minor }));
        }}
        className="flex max-w-md flex-wrap items-end gap-2"
      >
        <label className="flex-1">
          <span className="label-mono">Float (GHS)</span>
          <input
            value={float}
            onChange={(e) => setFloat(e.target.value)}
            inputMode="decimal"
            className="mt-1 h-12 w-full border border-input bg-surface px-3 font-mono"
          />
        </label>
        <button className="h-12 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground">
          Open shift
        </button>
      </form>
    </Panel>
  );
}

/** Shift summary and blind cash-up (PS-09), then end-of-shift ledger posting (PS-20). */
function ShiftControl() {
  const { state, dispatch } = useNexus();
  const [open, setOpen] = useState(false);
  const [counted, setCounted] = useState("");
  const [revealed, setRevealed] = useState(false);
  const shift = state.shifts.find((s) => s.status === "open");
  if (!shift) return null;
  const recs = state.receipts.filter((r) => r.shift === shift.id);
  const cash = recs.reduce(
    (t, r) => t + r.tenders.filter((x) => x.method === "cash").reduce((u, x) => u + x.amount, 0),
    0,
  );
  const expected = shift.float + cash;
  const countedMinor = (() => {
    try {
      return fromMajor(counted || "0", CUR).minor;
    } catch {
      return 0;
    }
  })();
  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
          setRevealed(false);
          setCounted("");
        }}
        className="inline-flex h-10 items-center gap-2 border border-border px-3 text-xs hover:border-primary"
      >
        <RotateCcw className="h-4 w-4" />
        {shift.id} · {recs.length} sales · Close shift
      </button>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        title={`Close shift ${shift.id}`}
        description="Blind count: count the drawer before NEXUS shows what it expects."
      >
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Receipts</dt>
            <dd className="font-mono">{recs.length}</dd>
            <dt className="text-muted-foreground">Takings</dt>
            <dd>
              <Amount minor={recs.reduce((t, r) => t + r.tax.gross.minor, 0)} />
            </dd>
            <dt className="text-muted-foreground">Not yet synced</dt>
            <dd className="font-mono">{recs.filter((r) => !r.synced).length}</dd>
          </dl>
          <label className="block">
            <span className="label-mono">Cash counted in drawer (GHS)</span>
            <input
              autoFocus
              inputMode="decimal"
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
              className="mt-1 h-14 w-full border border-input bg-surface px-3 font-mono text-2xl"
            />
          </label>
          {!revealed ? (
            <button
              disabled={!counted}
              onClick={() => setRevealed(true)}
              className="h-12 w-full border border-primary font-mono text-xs uppercase tracking-widest text-primary disabled:opacity-40"
            >
              Check my count
            </button>
          ) : (
            <div className="space-y-3">
              <div
                className={cn(
                  "border p-3 text-sm",
                  countedMinor === expected
                    ? "border-success bg-success/10"
                    : "border-warning bg-warning/10",
                )}
              >
                <p>
                  Expected <b className="font-mono">{g(expected)}</b> (float {g(shift.float)} + cash
                  sales {g(cash)}).
                </p>
                <p>
                  {countedMinor === expected
                    ? "The drawer balances exactly."
                    : `Variance ${g(countedMinor - expected)}. It will post to cash over/short and be visible to the store manager.`}
                </p>
              </div>
              <button
                onClick={() => {
                  if (
                    report(
                      dispatch({ type: "closeShift", shiftId: shift.id, counted: countedMinor }),
                    )
                  )
                    setOpen(false);
                }}
                className="h-14 w-full bg-primary font-mono text-sm font-semibold uppercase tracking-widest text-primary-foreground"
              >
                Close shift and post to ledger
              </button>
            </div>
          )}
          <p className="flex gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            The posting is summarised by tender, tax and category and links back to each receipt.
          </p>
          <button
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground"
          >
            <X className="h-3 w-3" />
            Keep selling
          </button>
        </div>
      </Drawer>
    </>
  );
}

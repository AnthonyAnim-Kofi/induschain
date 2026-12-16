/**
 * Promotion engine (PS-03, PS-D04): deterministic, with defined stacking and a trace of every
 * applied rule. Runs identically on the device and the server (PS-D03), so offline totals equal
 * online totals. Rules apply in priority order; an exclusive rule stops lower ones on the same line.
 */
import { applyRate, money, type CurrencyCode } from "./money";

export type BasketLine = { item: string; qty: number; unit: number };
export type Promo =
  | {
      id: string;
      label: string;
      priority: number;
      kind: "multibuy-pct";
      item: string;
      minQty: number;
      pct: number;
      exclusive?: boolean;
      validFrom: string;
      validTo: string;
    }
  | {
      id: string;
      label: string;
      priority: number;
      kind: "bundle-amount";
      items: string[];
      amount: number;
      exclusive?: boolean;
      validFrom: string;
      validTo: string;
    }
  | {
      id: string;
      label: string;
      priority: number;
      kind: "happy-hour-pct";
      category: string;
      pct: number;
      fromHour: number;
      toHour: number;
      exclusive?: boolean;
      validFrom: string;
      validTo: string;
    };

export const PROMOS: Promo[] = [
  {
    id: "P-MALTA6",
    label: "Malta Guinness: 6 or more, 10% off",
    priority: 10,
    kind: "multibuy-pct",
    item: "malt",
    minQty: 6,
    pct: 100_000,
    exclusive: true,
    validFrom: "2026-12-01",
    validTo: "2026-12-31",
  },
  {
    id: "P-JOLLOF",
    label: "Jollof bundle: rice + oil + tomato paste, save GHS 10",
    priority: 20,
    kind: "bundle-amount",
    items: ["rice5", "oil1", "tomato"],
    amount: 1_000,
    validFrom: "2026-12-01",
    validTo: "2027-01-05",
  },
  {
    id: "P-BREAD",
    label: "Bakery after 18:00, 25% off",
    priority: 30,
    kind: "happy-hour-pct",
    category: "Bakery",
    pct: 250_000,
    fromHour: 18,
    toHour: 22,
    validFrom: "2026-11-01",
    validTo: "2026-12-31",
  },
];

export type PromoResult = {
  discount: number;
  applied: { promo: string; label: string; amount: number; detail: string }[];
};

export function applyPromos(
  lines: BasketLine[],
  ctx: { date: string; hour: number; categoryOf: (item: string) => string; currency: CurrencyCode },
  promos: Promo[] = PROMOS,
): PromoResult {
  const applied: PromoResult["applied"] = [];
  const locked = new Set<string>();
  const qty = (id: string) => lines.filter((l) => l.item === id).reduce((s, l) => s + l.qty, 0);
  const unit = (id: string) => lines.find((l) => l.item === id)?.unit ?? 0;
  for (const p of [...promos].sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : 1))) {
    if (ctx.date < p.validFrom || ctx.date > p.validTo) continue;
    if (p.kind === "multibuy-pct") {
      const q = qty(p.item);
      if (q >= p.minQty && !locked.has(p.item)) {
        const amt = applyRate(money(q * unit(p.item), ctx.currency), p.pct).minor;
        applied.push({
          promo: p.id,
          label: p.label,
          amount: amt,
          detail: `${q} × ${(unit(p.item) / 100).toFixed(2)} at ${p.pct / 10_000}% off`,
        });
        if (p.exclusive) locked.add(p.item);
      }
    } else if (p.kind === "bundle-amount") {
      const sets = Math.min(...p.items.map((i) => (locked.has(i) ? 0 : qty(i))));
      if (sets > 0) {
        applied.push({
          promo: p.id,
          label: p.label,
          amount: sets * p.amount,
          detail: `${sets} bundle${sets > 1 ? "s" : ""} × ${(p.amount / 100).toFixed(2)}`,
        });
        if (p.exclusive) p.items.forEach((i) => locked.add(i));
      }
    } else if (ctx.hour >= p.fromHour && ctx.hour < p.toHour) {
      for (const l of lines) {
        if (ctx.categoryOf(l.item) !== p.category || locked.has(l.item)) continue;
        const amt = applyRate(money(l.qty * l.unit, ctx.currency), p.pct).minor;
        applied.push({
          promo: p.id,
          label: p.label,
          amount: amt,
          detail: `${l.qty} × ${(l.unit / 100).toFixed(2)}`,
        });
      }
    }
  }
  return { discount: applied.reduce((s, a) => s + a.amount, 0), applied };
}

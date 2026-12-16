/**
 * Inventory core (IN-D02, IN-D03, IN-D05, IN-D07).
 *  - Stock is a projection of immutable movement events.
 *  - FIFO valuation layers; issues consume oldest layers first and return exact cost.
 *  - Offline conflicts on the last unit: deterministic ordering decides, the loser is an exception.
 *  - Reorder quantity from lead time, demand variability and service level, with an explanation.
 */

export type MovementType =
  "receipt" | "issue" | "transfer-in" | "transfer-out" | "adjustment" | "return";
export type Movement = {
  id: string;
  item: string;
  location: string;
  type: MovementType;
  qty: number;
  unitCost?: number;
  at: string;
  device: string;
  deviceSeq: number;
  ref: string;
  lot?: string;
  expiry?: string;
};
export type Layer = { qty: number; unitCost: number; at: string; lot?: string };

export type StockPosition = {
  item: string;
  location: string;
  onHand: number;
  value: number;
  layers: Layer[];
};

export class StockError extends Error {}

/** Deterministic order for merging offline device logs: business time, then device, then device sequence. */
export const movementOrder = (a: Movement, b: Movement) =>
  a.at < b.at
    ? -1
    : a.at > b.at
      ? 1
      : a.device < b.device
        ? -1
        : a.device > b.device
          ? 1
          : a.deviceSeq - b.deviceSeq;

export type ProjectResult = {
  positions: Map<string, StockPosition>;
  costs: Map<string, number>;
  exceptions: { movement: Movement; reason: string }[];
};

export function project(
  movements: Movement[],
  opts: { allowNegative?: boolean } = {},
): ProjectResult {
  const positions = new Map<string, StockPosition>();
  const costs = new Map<string, number>();
  const exceptions: ProjectResult["exceptions"] = [];
  const sorted = [...movements].sort(movementOrder);
  for (const m of sorted) {
    const key = `${m.item}@${m.location}`;
    const pos = positions.get(key) ?? {
      item: m.item,
      location: m.location,
      onHand: 0,
      value: 0,
      layers: [],
    };
    if (m.qty > 0) {
      if (m.unitCost === undefined) {
        exceptions.push({
          movement: m,
          reason: "Incoming stock has no cost; it cannot be valued.",
        });
        continue;
      }
      pos.layers = [
        ...pos.layers,
        { qty: m.qty, unitCost: m.unitCost, at: m.at, ...(m.lot ? { lot: m.lot } : {}) },
      ];
      pos.onHand += m.qty;
      pos.value += m.qty * m.unitCost;
    } else if (m.qty < 0) {
      const need = -m.qty;
      if (need > pos.onHand && !opts.allowNegative) {
        exceptions.push({
          movement: m,
          reason: `Only ${pos.onHand} left at ${m.location} when device ${m.device} tried to issue ${need}. Another sale got the last unit first. Approve a backorder or a stock adjustment.`,
        });
        continue;
      }
      let left = need;
      let cost = 0;
      const layers = pos.layers.map((l) => ({ ...l }));
      for (const l of layers) {
        if (left === 0) break;
        const take = Math.min(l.qty, left);
        l.qty -= take;
        left -= take;
        cost += take * l.unitCost;
      }
      pos.layers = layers.filter((l) => l.qty > 0);
      pos.onHand -= need;
      pos.value -= cost;
      costs.set(m.id, cost);
    }
    positions.set(key, pos);
  }
  return { positions, costs, exceptions };
}

/** Normal-distribution z for common service levels. */
const Z: Record<string, number> = {
  "0.9": 1.2816,
  "0.95": 1.6449,
  "0.975": 1.96,
  "0.98": 2.0537,
  "0.99": 2.3263,
};

export type ReorderInput = {
  dailyDemand: number[];
  leadTimeDays: number;
  leadTimeSdDays: number;
  serviceLevel: 0.9 | 0.95 | 0.975 | 0.98 | 0.99;
  onHand: number;
  onOrder: number;
  moq: number;
  packSize: number;
};
export type ReorderResult = {
  reorderPoint: number;
  safetyStock: number;
  suggestQty: number;
  daysOfCover: number;
  explain: string[];
};

export function reorder(r: ReorderInput): ReorderResult {
  const n = r.dailyDemand.length || 1;
  const mean = r.dailyDemand.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(r.dailyDemand.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  const z = Z[String(r.serviceLevel)] ?? 1.6449;
  const safetyStock = Math.ceil(
    z * Math.sqrt(r.leadTimeDays * sd ** 2 + mean ** 2 * r.leadTimeSdDays ** 2),
  );
  const reorderPoint = Math.ceil(mean * r.leadTimeDays + safetyStock);
  const position = r.onHand + r.onOrder;
  const daysOfCover = mean > 0 ? r.onHand / mean : Infinity;
  const explain = [
    `Average demand ${mean.toFixed(1)}/day (variation ±${sd.toFixed(1)}) over ${n} days.`,
    `Supplier lead time ${r.leadTimeDays} days (±${r.leadTimeSdDays}).`,
    `Safety stock ${safetyStock} units covers a ${(r.serviceLevel * 100).toFixed(1)}% service level.`,
    `Reorder point ${reorderPoint}; stock position ${position} (on hand ${r.onHand} + on order ${r.onOrder}).`,
  ];
  if (position > reorderPoint)
    return {
      reorderPoint,
      safetyStock,
      suggestQty: 0,
      daysOfCover,
      explain: [...explain, "No order needed yet."],
    };
  const target = reorderPoint + Math.ceil(mean * 14); // order up to two weeks beyond the reorder point
  let qty = Math.max(r.moq, target - position);
  qty = Math.ceil(qty / r.packSize) * r.packSize;
  return {
    reorderPoint,
    safetyStock,
    suggestQty: qty,
    daysOfCover,
    explain: [
      ...explain,
      `Order ${qty} (minimum ${r.moq}, packs of ${r.packSize}) to cover the next 14 days.`,
    ],
  };
}

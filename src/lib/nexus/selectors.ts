/**
 * Governed metric definitions (BI-D01, BI-02): every dashboard, report and ask-anything answer
 * reads its numbers from these functions, so a metric means the same thing everywhere and
 * always reconciles to the ledger (BI-D12).
 */
import { balances, profitAndLoss, trialBalance } from "./ledger";
import { project, reorder, type Movement } from "./inventory";
import { deadlineFor, daysBetween, OBLIGATIONS, addDays } from "./calendar";
import { ITEMS, TODAY, ENTITY } from "./seed";
import type { State } from "./store";

export const METRICS = {
  revenue: {
    name: "Revenue",
    definition:
      "Net sales after discounts and excluding VAT, NHIL and GETFund (accounts 4000–4199), by business date.",
  },
  grossMargin: {
    name: "Gross margin",
    definition: "(Revenue − cost of goods sold) ÷ revenue. COGS is FIFO cost of the units sold.",
  },
  cash: {
    name: "Cash position",
    definition:
      "Ledger balance of cash on hand, bank and mobile-money wallet accounts (control = cash, bank, wallet).",
  },
  vatPayable: {
    name: "Net VAT payable",
    definition:
      "Output VAT, NHIL and GETFund (2100–2120) minus recoverable input tax (1300) for the period.",
  },
  dso: {
    name: "Days sales outstanding",
    definition: "Trade receivables ÷ average daily credit sales over the last 30 days.",
  },
  daysCover: {
    name: "Days of cover",
    definition: "Units on hand ÷ average units sold per day over the last 14 days.",
  },
} as const;

const ent = (s: State) => s.ledger.entries.filter((e) => e.entity === ENTITY);

export function cashPosition(s: State, asOf = TODAY) {
  const rows = balances(ent(s), { asOf }).filter(
    (r) =>
      r.account.control === "cash" ||
      r.account.control === "bank" ||
      r.account.control === "wallet",
  );
  return { rows, total: rows.reduce((t, r) => t + r.balance, 0) };
}

export function monthPL(s: State, month = TODAY.slice(0, 7)) {
  return profitAndLoss(ent(s), `${month}-01`, `${month}-31`);
}

export function vatForPeriod(s: State, period: string) {
  const es = ent(s).filter((e) => e.period === period);
  const acct = (code: string) =>
    es.reduce(
      (t, e) =>
        t + e.lines.filter((l) => l.account === code).reduce((u, l) => u + l.credit - l.debit, 0),
      0,
    );
  const output = { VAT: acct("2100"), NHIL: acct("2110"), GETF: acct("2120") };
  const totalOutput = output.VAT + output.NHIL + output.GETF;
  const input = -acct("1300");
  const sales = es.filter((e) => e.lines.some((l) => l.account === "4000" || l.account === "4010"));
  return {
    output,
    totalOutput,
    input,
    net: totalOutput - input,
    entries: es.length,
    salesEntries: sales.map((e) => e.number),
  };
}

/** Daily sales combining the seeded history with live POS receipts. */
export function dailySales(s: State) {
  const map = new Map(s.dailySales.map((d) => [d.date, { ...d }]));
  for (const r of s.receipts) {
    const date = r.at.slice(0, 10);
    const d = map.get(date) ?? {
      date,
      gross: 0,
      net: 0,
      tax: 0,
      cost: 0,
      receipts: 0,
      cash: 0,
      momo: 0,
      card: 0,
    };
    d.gross += r.tax.gross.minor;
    d.net += r.tax.net.minor;
    d.tax += r.tax.tax.minor;
    d.cost += r.cost;
    d.receipts += 1;
    for (const t of r.tenders) {
      if (t.method === "cash") d.cash += t.amount;
      else if (t.method === "momo") d.momo += t.amount;
      else d.card += t.amount;
    }
    map.set(date, d);
  }
  return [...map.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function stockView(s: State) {
  const proj = project(s.movements);
  const since = addDays(TODAY, -14);
  const sold = new Map<string, number[]>();
  for (const it of ITEMS)
    sold.set(
      it.id,
      Array.from({ length: 14 }, () => 0),
    );
  for (const m of s.movements as Movement[]) {
    if (m.qty >= 0) continue;
    const d = m.at.slice(0, 10);
    if (d < since || d >= TODAY) continue;
    const arr = sold.get(m.item);
    if (arr) {
      const i = daysBetween(since, d);
      if (i >= 0 && i < 14) arr[i] = (arr[i] ?? 0) - m.qty;
    }
  }
  return ITEMS.map((it) => {
    const pos = proj.positions.get(`${it.id}@OSU`);
    const onHand = pos?.onHand ?? 0;
    const demand = sold.get(it.id) ?? [];
    const r = reorder({
      dailyDemand: demand,
      leadTimeDays: it.leadTime,
      leadTimeSdDays: it.leadSd,
      serviceLevel: 0.95,
      onHand,
      onOrder: 0,
      moq: it.moq,
      packSize: it.pack,
    });
    const avg = demand.reduce((a, b) => a + b, 0) / Math.max(1, demand.length);
    const status: "out" | "critical" | "low" | "ok" | "over" =
      onHand === 0
        ? "out"
        : r.daysOfCover < it.leadTime
          ? "critical"
          : onHand <= r.reorderPoint
            ? "low"
            : r.daysOfCover > 45
              ? "over"
              : "ok";
    return {
      item: it,
      onHand,
      value: pos?.value ?? 0,
      layers: pos?.layers ?? [],
      demand,
      avg,
      reorder: r,
      status,
      stockoutDate: avg > 0 ? addDays(TODAY, Math.floor(onHand / avg)) : null,
    };
  });
}

export function receivables(s: State) {
  const open = s.openItems.filter(
    (i) => i.kind === "invoice" && !Object.values(s.reconciled).some((r) => r.item === i.id),
  );
  return open.map((i) => ({ ...i, age: daysBetween(i.date, TODAY) }));
}

export function deadlines(s: State) {
  return s.filings
    .map((f) => {
      const o = OBLIGATIONS.find((x) => x.id === f.obligation)!;
      const d = deadlineFor(o, f.period);
      return { filing: f, obligation: o, deadline: d, daysLeft: daysBetween(TODAY, d.due) };
    })
    .sort((a, b) => (a.deadline.due < b.deadline.due ? -1 : 1));
}

export function payrollEstimate(s: State) {
  const last = [...s.payRuns].sort((a, b) => (a.period < b.period ? 1 : -1))[0];
  const net = last ? last.results.reduce((t, r) => t + r.net.minor, 0) : 0;
  const statutory = last
    ? last.results.reduce(
        (t, r) =>
          t +
          r.deductions.filter((d) => d.code !== "PAYE").reduce((u, d) => u + d.amount.minor, 0) +
          r.employer.reduce((u, d) => u + d.amount.minor, 0) +
          (r.deductions.find((d) => d.code === "PAYE")?.amount.minor ?? 0),
        0,
      )
    : 0;
  return { period: last?.period ?? "", net, statutory, headcount: last?.results.length ?? 0 };
}

export function ledgerHealth(s: State) {
  const tb = trialBalance(ent(s));
  return {
    balanced: tb.balanced,
    debit: tb.debit,
    credit: tb.credit,
    entries: s.ledger.entries.length,
  };
}

/**
 * Ask-anything (BI-03, BI-D03, BI-D04). Questions are mapped to governed metric queries, never
 * to raw table reads, and every answer carries its metric definition and source records. When
 * a question cannot be grounded in the tenant's own data the engine refuses and says why,
 * instead of guessing. This in-browser version is deterministic and calls no AI model; in
 * production the LLM gateway maps phrasing to the same governed queries.
 */
import { fmt } from "./money";
import {
  cashPosition,
  dailySales,
  deadlines,
  METRICS,
  monthPL,
  payrollEstimate,
  receivables,
  stockView,
  vatForPeriod,
} from "./selectors";
import { TODAY } from "./seed";
import type { State } from "./store";
import { addDays } from "./calendar";

export type Answer =
  | {
      ok: true;
      headline: string;
      figure?: string;
      detail: string[];
      definition: string;
      sources: string[];
      chart?: { label: string; value: number }[];
      link?: { to: string; label: string };
      confidence: number;
    }
  | { ok: false; reason: string; suggestions: string[] };

const g = (n: number) => fmt(n, "GHS");
const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

export const SUGGESTIONS = [
  "What is our VAT payable this month?",
  "How much cash do we have?",
  "Can we pay salaries on Friday?",
  "What will run out next week?",
  "Who has not paid us?",
  "How were sales this week?",
  "What is due this month?",
  "What is our profit this month?",
];

export function ask(question: string, s: State): Answer {
  const q = question.toLowerCase().trim();
  if (q.length < 3)
    return {
      ok: false,
      reason: "Ask a full question, for example “How much cash do we have?”.",
      suggestions: SUGGESTIONS.slice(0, 4),
    };

  if (has(q, "vat", "tax payable", "nhil", "getfund")) {
    const v = vatForPeriod(s, TODAY.slice(0, 7));
    return {
      ok: true,
      headline:
        v.net >= 0
          ? "Net VAT payable for December so far"
          : "Net VAT refundable for December so far",
      figure: g(Math.abs(v.net)),
      confidence: 1,
      detail: [
        `Output: VAT ${g(v.output.VAT)}, NHIL ${g(v.output.NHIL)}, GETFund ${g(v.output.GETF)}.`,
        `Less recoverable input tax ${g(v.input)}.`,
        "The November return is due 31 Dec 2026 (last working day).",
      ],
      definition: METRICS.vatPayable.definition,
      sources: ["2100", "2110", "2120", "1300", `${v.entries} journal entries`],
      chart: [
        { label: "VAT", value: v.output.VAT },
        { label: "NHIL", value: v.output.NHIL },
        { label: "GETFund", value: v.output.GETF },
        { label: "Input", value: -v.input },
      ],
      link: { to: "/app/compliance", label: "Open filing workspace" },
    };
  }
  if (
    has(q, "salar", "payroll", "pay staff", "wages") &&
    has(q, "can we", "afford", "enough", "friday", "pay")
  ) {
    const c = cashPosition(s);
    const p = payrollEstimate(s);
    const ok = c.total >= p.net + p.statutory;
    return {
      ok: true,
      headline: ok ? "Yes, salaries are covered" : "Not fully covered yet",
      figure: `${g(c.total)} vs ${g(p.net)}`,
      confidence: 0.92,
      detail: [
        `Cash across bank, MoMo and tills today: ${g(c.total)}.`,
        `Net salaries (based on ${p.period}, ${p.headcount} people): ${g(p.net)}; PAYE and pension due by mid-January: ${g(p.statutory)}.`,
        ok
          ? `After payroll and remittances you keep ${g(c.total - p.net - p.statutory)}.`
          : `Shortfall ${g(p.net + p.statutory - c.total)}. Chase open invoices first.`,
      ],
      definition: `${METRICS.cash.definition} Payroll estimate uses the last finalised pay run.`,
      sources: [...c.rows.map((r) => r.account.code), `PR-${p.period}`],
      link: { to: "/app/treasury", label: "Open cash forecast" },
    };
  }
  if (has(q, "cash", "bank", "money do we have", "balance", "momo")) {
    const c = cashPosition(s);
    return {
      ok: true,
      headline: "Cash position today",
      figure: g(c.total),
      confidence: 1,
      detail: c.rows.map((r) => `${r.account.name}: ${g(r.balance)}`),
      definition: METRICS.cash.definition,
      sources: c.rows.map((r) => r.account.code),
      chart: c.rows.map((r) => ({
        label: r.account.name.split(" ")[0] ?? r.account.code,
        value: r.balance,
      })),
      link: { to: "/app/treasury", label: "Open treasury" },
    };
  }
  if (has(q, "run out", "stock out", "stockout", "out of stock", "reorder", "low stock")) {
    const risky = stockView(s)
      .filter((x) => x.status === "out" || x.status === "critical" || x.status === "low")
      .sort((a, b) => a.reorder.daysOfCover - b.reorder.daysOfCover);
    if (!risky.length)
      return {
        ok: true,
        headline: "Nothing is expected to run out in the next 7 days",
        detail: ["Every item is above its reorder point."],
        definition: METRICS.daysCover.definition,
        sources: ["Stock movements", "Reorder policies"],
        confidence: 0.9,
      };
    return {
      ok: true,
      headline: `${risky.length} item${risky.length > 1 ? "s" : ""} at risk`,
      figure: risky[0]!.item.name,
      confidence: 0.88,
      detail: risky
        .slice(0, 5)
        .map(
          (x) =>
            `${x.item.emoji} ${x.item.name}: ${x.onHand} left, about ${Number.isFinite(x.reorder.daysOfCover) ? x.reorder.daysOfCover.toFixed(1) : "∞"} days; suggest ordering ${x.reorder.suggestQty}.`,
        ),
      definition: METRICS.daysCover.definition,
      sources: ["Stock movements (last 14 days)", ...risky.slice(0, 3).map((x) => x.item.sku)],
      chart: risky
        .slice(0, 6)
        .map((x) => ({ label: x.item.sku, value: Math.round(x.reorder.daysOfCover * 10) / 10 })),
      link: { to: "/app/inventory", label: "Open stock" },
    };
  }
  if (has(q, "not paid", "owe", "receivable", "debtor", "unpaid", "overdue")) {
    const r = receivables(s);
    const total = r.reduce((t, i) => t + i.amount, 0);
    return {
      ok: true,
      headline: `${r.length} customers owe you`,
      figure: g(total),
      confidence: 1,
      detail: r.map((i) => `${i.party}: ${g(i.amount)} (${i.reference}, ${i.age} days)`),
      definition: "Open trade receivables not yet matched to a bank or wallet receipt.",
      sources: r.map((i) => i.reference),
      chart: r.map((i) => ({ label: i.party.split(" ")[0] ?? i.party, value: i.amount })),
      link: { to: "/app/treasury", label: "Reconcile receipts" },
    };
  }
  if (has(q, "profit", "margin", "earn", "p&l", "income statement")) {
    const p = monthPL(s);
    return {
      ok: true,
      headline: "December profit so far",
      figure: g(p.netProfit),
      confidence: 1,
      detail: [
        `Revenue ${g(p.revenue)}; cost of sales ${g(p.cogs)}; gross margin ${p.revenue ? ((p.grossProfit / p.revenue) * 100).toFixed(1) : "0"}%.`,
        `Operating costs ${g(p.opex)}.`,
        "Salaries for December are not yet posted; they will reduce this figure.",
      ],
      definition: `${METRICS.revenue.definition} ${METRICS.grossMargin.definition}`,
      sources: ["4000–4199", "5000–5199", "6000–6999"],
      link: { to: "/app/accounting", label: "Open P&L" },
    };
  }
  if (has(q, "sales", "sold", "revenue", "takings", "turnover")) {
    const days = dailySales(s);
    const week = days.filter((d) => d.date > addDays(TODAY, -8));
    const prev = days.filter((d) => d.date <= addDays(TODAY, -8) && d.date > addDays(TODAY, -15));
    const sum = (a: typeof days) => a.reduce((t, d) => t + d.gross, 0);
    const change = sum(prev) ? ((sum(week) - sum(prev)) / sum(prev)) * 100 : 0;
    return {
      ok: true,
      headline: "Sales in the last 7 days (incl. tax)",
      figure: g(sum(week)),
      confidence: 1,
      detail: [
        `${change >= 0 ? "Up" : "Down"} ${Math.abs(change).toFixed(1)}% on the 7 days before.`,
        `MoMo was ${((week.reduce((t, d) => t + d.momo, 0) / Math.max(1, sum(week))) * 100).toFixed(0)}% of takings.`,
      ],
      definition: "Gross takings at the till including VAT, NHIL and GETFund, by business date.",
      sources: week.map((d) => `Z-${d.date}`),
      chart: week.map((d) => ({ label: d.date.slice(5), value: d.gross })),
      link: { to: "/app", label: "Open dashboard" },
    };
  }
  if (has(q, "due", "deadline", "filing", "return", "gra", "ssnit", "file")) {
    const d = deadlines(s).filter(
      (x) => x.filing.status !== "acknowledged" && x.filing.status !== "submitted",
    );
    return {
      ok: true,
      headline: `${d.length} filings still to do`,
      figure: d[0] ? `${d[0].obligation.title} · ${d[0].deadline.due}` : "None",
      confidence: 1,
      detail: d.map(
        (x) =>
          `${x.obligation.authority} ${x.obligation.title} for ${x.filing.period}: due ${x.deadline.due} (${x.daysLeft} days)${x.deadline.moved.length ? `, moved for ${x.deadline.moved.join(", ")}` : ""}.`,
      ),
      definition:
        "Statutory calendar built from the entity's registrations; dates roll forward past weekends and public holidays.",
      sources: d.map((x) => x.obligation.legalRef),
      link: { to: "/app/compliance", label: "Open compliance hub" },
    };
  }
  return {
    ok: false,
    reason:
      "I can only answer from your own NEXUS data, and I could not match that question to a governed metric. I will not guess.",
    suggestions: SUGGESTIONS,
  };
}

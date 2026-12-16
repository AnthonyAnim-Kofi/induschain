/**
 * Reconciliation engine (AC-09, AC-D09, TR-07): exact, fuzzy and learned matching of bank and
 * wallet lines to open ledger items, with a confidence and a reason for every match.
 * Lines at or above the tenant's auto-match threshold reconcile without a person; the rest
 * are queued with suggested candidates.
 */

export type StatementLine = {
  id: string;
  account: string;
  date: string;
  amount: number;
  narrative: string;
  counterparty?: string;
  reference?: string;
};
export type OpenItem = {
  id: string;
  kind: "invoice" | "bill" | "payroll" | "fee" | "settlement";
  date: string;
  amount: number;
  party: string;
  reference: string;
};
export type Rule = { pattern: string; party: string }; // learned from user corrections

export type Candidate = { item: OpenItem; confidence: number; reasons: string[] };
export type MatchResult = {
  line: StatementLine;
  best?: Candidate;
  candidates: Candidate[];
  auto: boolean;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function tokenSim(a: string, b: string): number {
  const ta = new Set(
    a
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );
  const tb = new Set(
    b
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.min(ta.size, tb.size);
}

const days = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000);

export function scoreCandidate(line: StatementLine, item: OpenItem, rules: Rule[] = []): Candidate {
  const reasons: string[] = [];
  let c = 0;
  const text = `${line.narrative} ${line.counterparty ?? ""} ${line.reference ?? ""}`;
  const amt = Math.abs(line.amount);
  if (amt === item.amount) {
    c += 0.45;
    reasons.push("Amount matches exactly");
  } else if (Math.abs(amt - item.amount) / item.amount <= 0.02) {
    c += 0.25;
    reasons.push(
      `Amount within 2% (difference ${((amt - item.amount) / 100).toFixed(2)}, likely a fee)`,
    );
  }
  if (item.reference && norm(text).includes(norm(item.reference))) {
    c += 0.4;
    reasons.push(`Reference ${item.reference} found in narrative`);
  }
  const learned = rules.find((r) => norm(text).includes(norm(r.pattern)) && r.party === item.party);
  if (learned) {
    c += 0.3;
    reasons.push(`Learned rule: "${learned.pattern}" is ${learned.party}`);
  } else {
    const sim = tokenSim(text, item.party);
    if (sim >= 0.5) {
      c += 0.2 * sim;
      reasons.push(`Name similar to ${item.party}`);
    }
  }
  const dd = days(line.date, item.date);
  if (dd <= 3) {
    c += 0.1;
    reasons.push(`Dated ${Math.round(dd)} day(s) apart`);
  } else if (dd > 45) {
    c -= 0.15;
    reasons.push(`Dated ${Math.round(dd)} days apart`);
  }
  const dirOk = line.amount > 0 === (item.kind === "invoice" || item.kind === "settlement");
  if (!dirOk) c -= 0.5;
  return { item, confidence: Math.max(0, Math.min(0.99, c)), reasons };
}

export function reconcile(
  lines: StatementLine[],
  items: OpenItem[],
  opts: { threshold?: number; rules?: Rule[] } = {},
): MatchResult[] {
  const threshold = opts.threshold ?? 0.85;
  const used = new Set<string>();
  // Score everything, then assign greedily from the most confident pair so one item is matched once.
  const scored = lines.map((line) => ({
    line,
    cands: items
      .map((i) => scoreCandidate(line, i, opts.rules))
      .filter((c) => c.confidence >= 0.3)
      .sort((a, b) => b.confidence - a.confidence),
  }));
  const pairs = scored
    .flatMap((s) => s.cands.map((c) => ({ line: s.line, c })))
    .sort((a, b) => b.c.confidence - a.c.confidence);
  const chosen = new Map<string, Candidate>();
  for (const p of pairs) {
    if (chosen.has(p.line.id) || used.has(p.c.item.id)) continue;
    chosen.set(p.line.id, p.c);
    used.add(p.c.item.id);
  }
  return scored.map(({ line, cands }) => {
    const best = chosen.get(line.id);
    return {
      line,
      ...(best ? { best } : {}),
      candidates: cands.slice(0, 3),
      auto: !!best && best.confidence >= threshold,
    };
  });
}

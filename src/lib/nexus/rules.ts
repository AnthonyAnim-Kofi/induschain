/**
 * Rules registry (D-13): tax, payroll and statutory rules live here with jurisdiction,
 * effective dates, legal reference, owner and status. Evaluation is a pure function that
 * returns a trace. Every evaluation records the rule version it used (D-06, D-08).
 *
 * IMPORTANT: these packs are demonstration content. Section 9.1 of the architecture spec
 * requires sign-off by a local tax, legal or accounting professional before any rule is
 * released; `verified: false` is surfaced in the UI so nobody files from an unverified pack.
 */
import {
  add,
  allocate,
  applyRate,
  money,
  netFromGross,
  pct,
  sum,
  toDecimalString,
  type CurrencyCode,
  type Money,
  type Ppm,
} from "./money";

export type Jurisdiction = "GH" | "NG" | "KE" | "ZA";
export type RuleDomain = "vat" | "wht" | "paye" | "social" | "deadline";

export type RuleMeta = {
  id: string;
  version: string;
  jurisdiction: Jurisdiction;
  domain: RuleDomain;
  title: string;
  effectiveFrom: string; // business date, inclusive
  effectiveTo?: string; // inclusive
  legalRef: string;
  owner: string;
  tier: "A" | "B" | "C";
  verified: boolean;
};

export type TraceStep = { step: string; detail: string; amount?: Money; ruleId?: string };
export type Trace = TraceStep[];

export const JURISDICTIONS: Record<
  Jurisdiction,
  { name: string; currency: CurrencyCode; flag: string; tier: "A" | "B" | "C"; weekend: number[] }
> = {
  GH: { name: "Ghana", currency: "GHS", flag: "🇬🇭", tier: "A", weekend: [0, 6] },
  NG: { name: "Nigeria", currency: "NGN", flag: "🇳🇬", tier: "A", weekend: [0, 6] },
  KE: { name: "Kenya", currency: "KES", flag: "🇰🇪", tier: "B", weekend: [0, 6] },
  ZA: { name: "South Africa", currency: "ZAR", flag: "🇿🇦", tier: "B", weekend: [0, 6] },
};

export const inEffect = (r: Pick<RuleMeta, "effectiveFrom" | "effectiveTo">, date: string) =>
  r.effectiveFrom <= date && (r.effectiveTo === undefined || date <= r.effectiveTo);

/* ------------------------------------------------------------------ */
/* Indirect tax                                                        */
/* ------------------------------------------------------------------ */

export type TaxComponent = { code: string; label: string; rate: Ppm; base: "net" | "net+levies" };
export type VatRule = RuleMeta & { domain: "vat"; components: TaxComponent[] };

export const VAT_RULES: VatRule[] = [
  {
    id: "gh.vat.standard",
    version: "2023.1",
    jurisdiction: "GH",
    domain: "vat",
    title: "Ghana VAT, standard-rated supplies (with COVID-19 levy)",
    effectiveFrom: "2023-01-01",
    effectiveTo: "2025-12-31",
    legalRef:
      "VAT Act 2013 (Act 870) as amended; NHIL Act 2003 (Act 650); GETFund Act 2000 (Act 581); COVID-19 Health Recovery Levy Act 2021 (Act 1068)",
    owner: "Regulatory engineering · Ghana",
    tier: "A",
    verified: false,
    components: [
      { code: "NHIL", label: "NHIL", rate: pct("2.5"), base: "net" },
      { code: "GETF", label: "GETFund levy", rate: pct("2.5"), base: "net" },
      { code: "COVID", label: "COVID-19 levy", rate: pct("1"), base: "net" },
      { code: "VAT", label: "VAT", rate: pct("15"), base: "net+levies" },
    ],
  },
  {
    id: "gh.vat.standard",
    version: "2026.1",
    jurisdiction: "GH",
    domain: "vat",
    title: "Ghana VAT, standard-rated supplies (2026 reform)",
    effectiveFrom: "2026-01-01",
    legalRef:
      "Ghana 2026 VAT reform: COVID-19 levy abolished; NHIL and GETFund levied alongside VAT on the same value",
    owner: "Regulatory engineering · Ghana",
    tier: "A",
    verified: false,
    components: [
      { code: "VAT", label: "VAT", rate: pct("15"), base: "net" },
      { code: "NHIL", label: "NHIL", rate: pct("2.5"), base: "net" },
      { code: "GETF", label: "GETFund levy", rate: pct("2.5"), base: "net" },
    ],
  },
  {
    id: "ng.vat.standard",
    version: "2020.1",
    jurisdiction: "NG",
    domain: "vat",
    title: "Nigeria VAT, standard rate",
    effectiveFrom: "2020-02-01",
    legalRef: "VAT Act as amended by Finance Act 2019; retained by the Nigeria Tax Act 2025",
    owner: "Regulatory engineering · Nigeria",
    tier: "A",
    verified: false,
    components: [{ code: "VAT", label: "VAT", rate: pct("7.5"), base: "net" }],
  },
  {
    id: "ke.vat.standard",
    version: "2023.1",
    jurisdiction: "KE",
    domain: "vat",
    title: "Kenya VAT, standard rate",
    effectiveFrom: "2023-07-01",
    legalRef: "VAT Act 2013 (Kenya) as amended by the Finance Act 2023",
    owner: "Regulatory engineering · Kenya",
    tier: "B",
    verified: false,
    components: [{ code: "VAT", label: "VAT", rate: pct("16"), base: "net" }],
  },
  {
    id: "za.vat.standard",
    version: "2018.1",
    jurisdiction: "ZA",
    domain: "vat",
    title: "South Africa VAT, standard rate",
    effectiveFrom: "2018-04-01",
    legalRef: "Value-Added Tax Act 89 of 1991, section 7(1)",
    owner: "Regulatory engineering · South Africa",
    tier: "B",
    verified: false,
    components: [{ code: "VAT", label: "VAT", rate: pct("15"), base: "net" }],
  },
];

export class RuleNotFound extends Error {
  constructor(
    public readonly what: string,
    public readonly why: string,
    public readonly fix: string,
  ) {
    super(`${what} ${why}`);
  }
}

export function findVatRule(j: Jurisdiction, date: string): VatRule {
  const r = VAT_RULES.find((x) => x.jurisdiction === j && inEffect(x, date));
  if (!r)
    throw new RuleNotFound(
      `No VAT rule for ${JURISDICTIONS[j].name} on ${date}.`,
      "The rules registry has no version in effect for that date.",
      "Send this item to the compliance review queue; NEXUS never guesses a tax rate.",
    );
  return r;
}

/** Effective total rate on the net (accounts for cascading levies). */
export function effectiveRate(rule: VatRule): Ppm {
  const levies = rule.components.filter((c) => c.base === "net").reduce((s, c) => s + c.rate, 0);
  const onLevies = rule.components.filter((c) => c.base === "net+levies");
  // VAT on (net + levies): rate × (1 + levies)
  return (
    levies +
    onLevies.reduce((s, c) => s + Math.round((c.rate * (1_000_000 + levies)) / 1_000_000), 0)
  );
}

export type TaxCategory = "standard" | "zero" | "exempt";
export type TaxLine = { code: string; label: string; rate: Ppm; base: Money; amount: Money };
export type TaxResult = {
  net: Money;
  lines: TaxLine[];
  tax: Money;
  gross: Money;
  ruleId: string;
  ruleVersion: string;
  legalRef: string;
  trace: Trace;
};

/**
 * Determine indirect tax (AC-14). Pure; returns lines, totals and a trace with legal basis.
 * `inclusive` treats the amount as tax-inclusive (retail shelf prices) and extracts the net.
 */
export function determineVat(input: {
  jurisdiction: Jurisdiction;
  amount: Money;
  date: string;
  category?: TaxCategory;
  inclusive?: boolean;
}): TaxResult {
  const rule = findVatRule(input.jurisdiction, input.date);
  const cur = input.amount.currency;
  const trace: Trace = [
    {
      step: "Rule selected",
      detail: `${rule.title} v${rule.version} (in effect ${rule.effectiveFrom}${rule.effectiveTo ? ` to ${rule.effectiveTo}` : " onwards"})`,
      ruleId: rule.id,
    },
  ];
  const category = input.category ?? "standard";
  if (category !== "standard") {
    trace.push({
      step: "Category",
      detail:
        category === "zero"
          ? "Zero-rated supply: tax charged at 0%, input tax recoverable."
          : "Exempt supply: no tax charged, input tax not recoverable.",
    });
    return {
      net: input.amount,
      lines: [],
      tax: money(0, cur),
      gross: input.amount,
      ruleId: rule.id,
      ruleVersion: rule.version,
      legalRef: rule.legalRef,
      trace,
    };
  }
  const eff = effectiveRate(rule);
  let net = input.amount;
  if (input.inclusive) {
    net = netFromGross(input.amount, eff);
    trace.push({
      step: "Extract net",
      detail: `Tax-inclusive amount ÷ (1 + ${(eff / 10_000).toFixed(3)}%)`,
      amount: net,
    });
  }
  const levyComponents = rule.components.filter((c) => c.base === "net");
  const levyLines: TaxLine[] = levyComponents.map((c) => ({
    code: c.code,
    label: c.label,
    rate: c.rate,
    base: net,
    amount: applyRate(net, c.rate),
  }));
  const levyTotal = sum(
    levyLines.map((l) => l.amount),
    cur,
  );
  const vatBase = add(net, levyTotal);
  const cascLines: TaxLine[] = rule.components
    .filter((c) => c.base === "net+levies")
    .map((c) => ({
      code: c.code,
      label: c.label,
      rate: c.rate,
      base: vatBase,
      amount: applyRate(vatBase, c.rate),
    }));
  let lines = [...levyLines, ...cascLines];
  let tax = sum(
    lines.map((l) => l.amount),
    cur,
  );
  if (input.inclusive) {
    // The gross is fixed by the shelf price: reconcile so net + tax = gross exactly, split by rate weight.
    tax = money(input.amount.minor - net.minor, cur);
    const parts = allocate(
      tax,
      lines.map((l) => Math.max(1, l.amount.minor)),
    );
    lines = lines.map((l, i) => ({ ...l, amount: parts[i] ?? l.amount }));
  }
  for (const l of lines)
    trace.push({
      step: l.label,
      detail: `${(l.rate / 10_000).toFixed(2)}% of ${l.base.minor === net.minor ? "net value" : "net value plus levies"}`,
      amount: l.amount,
      ruleId: rule.id,
    });
  const gross = add(net, tax);
  trace.push({
    step: "Total",
    detail: `Net ${toDecimalString(net)} + tax ${toDecimalString(tax)}`,
    amount: gross,
  });
  return {
    net,
    lines,
    tax,
    gross,
    ruleId: rule.id,
    ruleVersion: rule.version,
    legalRef: rule.legalRef,
    trace,
  };
}

/* ------------------------------------------------------------------ */
/* Withholding tax (Ghana)                                             */
/* ------------------------------------------------------------------ */

export type WhtRule = RuleMeta & {
  domain: "wht";
  rates: Record<"goods" | "works" | "services", Ppm>;
};
export const WHT_RULES: WhtRule[] = [
  {
    id: "gh.wht.resident",
    version: "2016.1",
    jurisdiction: "GH",
    domain: "wht",
    title: "Ghana withholding tax on payments to resident persons",
    effectiveFrom: "2016-01-01",
    legalRef: "Income Tax Act 2015 (Act 896), First Schedule",
    owner: "Regulatory engineering · Ghana",
    tier: "A",
    verified: false,
    rates: { goods: pct("3"), works: pct("5"), services: pct("7.5") },
  },
];

export function withholding(
  j: Jurisdiction,
  kind: "goods" | "works" | "services",
  amount: Money,
  date: string,
): { amount: Money; rule?: WhtRule; trace: Trace } {
  const rule = WHT_RULES.find((r) => r.jurisdiction === j && inEffect(r, date));
  if (!rule)
    return {
      amount: money(0, amount.currency),
      trace: [
        {
          step: "No withholding rule",
          detail: `No withholding rule registered for ${JURISDICTIONS[j].name}; flagged for professional review.`,
        },
      ],
    };
  const amt = applyRate(amount, rule.rates[kind]);
  return {
    amount: amt,
    rule,
    trace: [
      {
        step: "Withholding",
        detail: `${(rule.rates[kind] / 10_000).toFixed(1)}% on ${kind} (${rule.legalRef})`,
        amount: amt,
        ruleId: rule.id,
      },
    ],
  };
}

export const ALL_RULES: RuleMeta[] = [...VAT_RULES, ...WHT_RULES];

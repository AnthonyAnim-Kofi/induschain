/**
 * Payroll engine (HR-D02, HR-D03): a pure function of effective-dated inputs and registry
 * rules. Pay elements are evaluated in a fixed dependency order (earnings → statutory bases →
 * reliefs → tax → net) and every element carries a trace and its legal basis (HR-09, HR-15).
 * Property guaranteed by tests: net = gross − deductions, to the minor unit.
 */
import {
  applyRate,
  divRound,
  money,
  pct,
  sub,
  sum,
  toDecimalString,
  type CurrencyCode,
  type Money,
  type Ppm,
} from "./money";
import { inEffect, type Jurisdiction, type RuleMeta, type Trace } from "./rules";

export type Band = { upTo: number | null; rate: Ppm }; // upTo = cumulative ceiling in minor units

export type PayrollRule = RuleMeta & {
  domain: "paye" | "social";
  params: Record<string, number>;
  bands?: Band[];
};

const GH = "Regulatory engineering · Ghana";
const NG = "Regulatory engineering · Nigeria";

export const PAYROLL_RULES: PayrollRule[] = [
  {
    id: "gh.paye.resident",
    version: "2024.1",
    jurisdiction: "GH",
    domain: "paye",
    title: "Ghana PAYE, resident individuals (monthly bands)",
    effectiveFrom: "2024-01-01",
    legalRef: "Income Tax Act 2015 (Act 896), First Schedule as amended",
    owner: GH,
    tier: "A",
    verified: false,
    params: {},
    bands: [
      { upTo: 49_000, rate: 0 },
      { upTo: 60_000, rate: pct("5") },
      { upTo: 73_000, rate: pct("10") },
      { upTo: 389_667, rate: pct("17.5") },
      { upTo: 1_989_667, rate: pct("25") },
      { upTo: 5_041_667, rate: pct("30") },
      { upTo: null, rate: pct("35") },
    ],
  },
  {
    id: "gh.ssnit",
    version: "2014.1",
    jurisdiction: "GH",
    domain: "social",
    title: "Ghana SSNIT three-tier pension contributions",
    effectiveFrom: "2010-01-01",
    legalRef: "National Pensions Act 2008 (Act 766) as amended",
    owner: GH,
    tier: "A",
    verified: false,
    params: { employee: pct("5.5"), employer: pct("13") },
  },
  {
    id: "ng.pit",
    version: "2026.1",
    jurisdiction: "NG",
    domain: "paye",
    title: "Nigeria personal income tax (annual bands)",
    effectiveFrom: "2026-01-01",
    legalRef:
      "Nigeria Tax Act 2025, personal income tax rates; consolidated relief allowance abolished",
    owner: NG,
    tier: "A",
    verified: false,
    params: { rentReliefRate: pct("20"), rentReliefCap: 50_000_000 },
    bands: [
      { upTo: 80_000_000, rate: 0 },
      { upTo: 300_000_000, rate: pct("15") },
      { upTo: 1_200_000_000, rate: pct("18") },
      { upTo: 2_500_000_000, rate: pct("21") },
      { upTo: 5_000_000_000, rate: pct("23") },
      { upTo: null, rate: pct("25") },
    ],
  },
  {
    id: "ng.pension",
    version: "2014.1",
    jurisdiction: "NG",
    domain: "social",
    title: "Nigeria contributory pension scheme",
    effectiveFrom: "2014-07-01",
    legalRef: "Pension Reform Act 2014, section 4",
    owner: NG,
    tier: "A",
    verified: false,
    params: { employee: pct("8"), employer: pct("10") },
  },
  {
    id: "ng.nhf",
    version: "2018.1",
    jurisdiction: "NG",
    domain: "social",
    title: "Nigeria National Housing Fund",
    effectiveFrom: "2018-01-01",
    legalRef: "National Housing Fund Act, section 4",
    owner: NG,
    tier: "A",
    verified: false,
    params: { employee: pct("2.5") },
  },
];

export class PayrollRuleMissing extends Error {}

function rule(id: string, date: string): PayrollRule {
  const r = PAYROLL_RULES.find((x) => x.id === id && inEffect(x, date));
  if (!r)
    throw new PayrollRuleMissing(
      `Rule ${id} is not in effect on ${date}. Payroll is held for review rather than guessed.`,
    );
  return r;
}
const p = (r: PayrollRule, k: string) => {
  const v = r.params[k];
  if (v === undefined) throw new PayrollRuleMissing(`Rule ${r.id} has no parameter ${k}`);
  return v;
};

/** Progressive tax over cumulative bands, rounded once (half-up) at the end. */
export function progressiveTax(
  income: Money,
  bands: Band[],
): { tax: Money; steps: { from: number; to: number | null; rate: Ppm; taxable: number }[] } {
  let lower = 0;
  let numerator = 0n;
  const steps: { from: number; to: number | null; rate: Ppm; taxable: number }[] = [];
  for (const b of bands) {
    const ceiling = b.upTo ?? Number.MAX_SAFE_INTEGER;
    const taxable = Math.max(0, Math.min(income.minor, ceiling) - lower);
    if (taxable > 0) {
      numerator += BigInt(taxable) * BigInt(b.rate);
      steps.push({ from: lower, to: b.upTo, rate: b.rate, taxable });
    }
    if (b.upTo === null || income.minor <= ceiling) break;
    lower = ceiling;
  }
  return { tax: money(divRound(numerator, 1_000_000n), income.currency), steps };
}

export type PayLine = {
  code: string;
  label: string;
  amount: Money;
  ruleId?: string;
  ruleVersion?: string;
  legalRef?: string;
  explain: string;
};

export type PayInput = {
  employeeId: string;
  jurisdiction: Jurisdiction;
  period: string; // YYYY-MM
  payDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  basic: number; // minor units, monthly
  allowances?: {
    code: string;
    label: string;
    amount: number;
    taxable: boolean;
    pensionable?: boolean;
  }[];
  otherDeductions?: { code: string; label: string; amount: number }[];
  annualRent?: number; // NG rent relief
};

export type PayResult = {
  employeeId: string;
  period: string;
  currency: CurrencyCode;
  earnings: PayLine[];
  deductions: PayLine[];
  employer: PayLine[];
  gross: Money;
  totalDeductions: Money;
  net: Money;
  taxable: Money;
  trace: Trace;
  ruleVersions: string[];
};

const d = (m: Money) => toDecimalString(m);

export function computePay(input: PayInput): PayResult {
  const cur = input.currency;
  const m = (n: number) => money(n, cur);
  const allowances = input.allowances ?? [];
  const earnings: PayLine[] = [
    {
      code: "BASIC",
      label: "Basic salary",
      amount: m(input.basic),
      explain: "Monthly basic pay from the employment contract.",
    },
    ...allowances.map((a) => ({
      code: a.code,
      label: a.label,
      amount: m(a.amount),
      explain: a.taxable ? "Taxable allowance." : "Non-taxable allowance.",
    })),
  ];
  const gross = sum(
    earnings.map((e) => e.amount),
    cur,
  );
  const trace: Trace = [
    {
      step: "Gross pay",
      detail: earnings.map((e) => `${e.label} ${d(e.amount)}`).join(" + "),
      amount: gross,
    },
  ];
  const deductions: PayLine[] = [];
  const employer: PayLine[] = [];
  const used: string[] = [];
  let taxable: Money;

  if (input.jurisdiction === "GH") {
    const ssnit = rule("gh.ssnit", input.payDate);
    const paye = rule("gh.paye.resident", input.payDate);
    used.push(`${ssnit.id}@${ssnit.version}`, `${paye.id}@${paye.version}`);
    const basic = m(input.basic);
    const empSsnit = applyRate(basic, p(ssnit, "employee"));
    deductions.push({
      code: "SSNIT_EE",
      label: "SSNIT (employee 5.5%)",
      amount: empSsnit,
      ruleId: ssnit.id,
      ruleVersion: ssnit.version,
      legalRef: ssnit.legalRef,
      explain:
        "5.5% of basic salary goes to your pension. It also lowers the income you pay tax on.",
    });
    employer.push({
      code: "SSNIT_ER",
      label: "SSNIT (employer 13%)",
      amount: applyRate(basic, p(ssnit, "employer")),
      ruleId: ssnit.id,
      ruleVersion: ssnit.version,
      legalRef: ssnit.legalRef,
      explain: "Employer pension contribution, 13% of basic salary. Not taken from your pay.",
    });
    const taxableAllow = sum(
      allowances.filter((a) => a.taxable).map((a) => m(a.amount)),
      cur,
    );
    taxable = sub(sum([basic, taxableAllow], cur), empSsnit);
    trace.push({
      step: "Chargeable income",
      detail: `Basic ${d(basic)} + taxable allowances ${d(taxableAllow)} − SSNIT relief ${d(empSsnit)}`,
      amount: taxable,
      ruleId: paye.id,
    });
    const { tax, steps } = progressiveTax(taxable, paye.bands ?? []);
    for (const s of steps)
      trace.push({
        step: `Band ${(s.rate / 10_000).toFixed(1)}%`,
        detail: `${d(m(s.taxable))} taxed at ${(s.rate / 10_000).toFixed(1)}%`,
        amount: applyRate(m(s.taxable), s.rate),
        ruleId: paye.id,
      });
    deductions.push({
      code: "PAYE",
      label: "Income tax (PAYE)",
      amount: tax,
      ruleId: paye.id,
      ruleVersion: paye.version,
      legalRef: paye.legalRef,
      explain: "Income tax worked out on Ghana's monthly bands, after your SSNIT relief.",
    });
  } else if (input.jurisdiction === "NG") {
    const pen = rule("ng.pension", input.payDate);
    const nhf = rule("ng.nhf", input.payDate);
    const pit = rule("ng.pit", input.payDate);
    used.push(`${pen.id}@${pen.version}`, `${nhf.id}@${nhf.version}`, `${pit.id}@${pit.version}`);
    const basic = m(input.basic);
    const pensionable = sum(
      [basic, ...allowances.filter((a) => a.pensionable).map((a) => m(a.amount))],
      cur,
    );
    const empPen = applyRate(pensionable, p(pen, "employee"));
    const empNhf = applyRate(basic, p(nhf, "employee"));
    deductions.push({
      code: "PEN_EE",
      label: "Pension (employee 8%)",
      amount: empPen,
      ruleId: pen.id,
      ruleVersion: pen.version,
      legalRef: pen.legalRef,
      explain: "8% of basic, housing and transport goes to your retirement savings account.",
    });
    deductions.push({
      code: "NHF",
      label: "National Housing Fund (2.5%)",
      amount: empNhf,
      ruleId: nhf.id,
      ruleVersion: nhf.version,
      legalRef: nhf.legalRef,
      explain: "2.5% of basic salary saved with the National Housing Fund.",
    });
    employer.push({
      code: "PEN_ER",
      label: "Pension (employer 10%)",
      amount: applyRate(pensionable, p(pen, "employer")),
      ruleId: pen.id,
      ruleVersion: pen.version,
      legalRef: pen.legalRef,
      explain: "Employer pension contribution. Not taken from your pay.",
    });
    const annualGross = money(gross.minor * 12, cur);
    const rentRelief = Math.min(
      Math.round(((input.annualRent ?? 0) * p(pit, "rentReliefRate")) / 1_000_000),
      p(pit, "rentReliefCap"),
    );
    const reliefs = money((empPen.minor + empNhf.minor) * 12 + rentRelief, cur);
    const annualTaxable = money(Math.max(0, annualGross.minor - reliefs.minor), cur);
    trace.push({
      step: "Annual taxable income",
      detail: `Annual gross ${d(annualGross)} − pension & NHF ${d(m((empPen.minor + empNhf.minor) * 12))} − rent relief ${d(m(rentRelief))}`,
      amount: annualTaxable,
      ruleId: pit.id,
    });
    const { tax: annualTax, steps } = progressiveTax(annualTaxable, pit.bands ?? []);
    for (const s of steps)
      trace.push({
        step: `Band ${(s.rate / 10_000).toFixed(0)}%`,
        detail: `${d(m(s.taxable))} a year at ${(s.rate / 10_000).toFixed(0)}%`,
        ruleId: pit.id,
      });
    const monthly = money(divRound(BigInt(annualTax.minor), 12n), cur);
    trace.push({
      step: "Monthly PAYE",
      detail: `Annual tax ${d(annualTax)} ÷ 12`,
      amount: monthly,
      ruleId: pit.id,
    });
    deductions.push({
      code: "PAYE",
      label: "Income tax (PAYE)",
      amount: monthly,
      ruleId: pit.id,
      ruleVersion: pit.version,
      legalRef: pit.legalRef,
      explain:
        "Tax on your yearly income after pension, NHF and rent relief, split across 12 months.",
    });
    taxable = annualTaxable;
  } else {
    throw new PayrollRuleMissing(
      `Native payroll for ${input.jurisdiction} is not live yet (Ghana and Nigeria at launch; Kenya and South Africa next).`,
    );
  }

  for (const o of input.otherDeductions ?? [])
    deductions.push({
      code: o.code,
      label: o.label,
      amount: m(o.amount),
      explain: "Agreed deduction (loan, advance or union dues).",
    });
  const totalDeductions = sum(
    deductions.map((x) => x.amount),
    cur,
  );
  const net = sub(gross, totalDeductions);
  trace.push({
    step: "Net pay",
    detail: `Gross ${d(gross)} − deductions ${d(totalDeductions)}`,
    amount: net,
  });
  return {
    employeeId: input.employeeId,
    period: input.period,
    currency: cur,
    earnings,
    deductions,
    employer,
    gross,
    totalDeductions,
    net,
    taxable,
    trace,
    ruleVersions: used,
  };
}

/** Plain-language "why did my pay change?" (HR-15). Compares two results element by element. */
export function explainChange(prev: PayResult, cur: PayResult): string[] {
  const out: string[] = [];
  const diff = cur.net.minor - prev.net.minor;
  if (diff === 0) return ["Your take-home pay is the same as last month."];
  out.push(
    `Your take-home pay went ${diff > 0 ? "up" : "down"} by ${toDecimalString(money(Math.abs(diff), cur.currency))} ${cur.currency}.`,
  );
  const byCode = (ls: PayLine[]) => new Map(ls.map((l) => [l.code, l]));
  const pe = byCode(prev.earnings);
  for (const l of cur.earnings) {
    const before = pe.get(l.code)?.amount.minor ?? 0;
    if (l.amount.minor !== before)
      out.push(
        `${l.label} changed from ${toDecimalString(money(before, cur.currency))} to ${toDecimalString(l.amount)}.`,
      );
  }
  const pd = byCode(prev.deductions);
  for (const l of cur.deductions) {
    const before = pd.get(l.code)?.amount.minor ?? 0;
    if (l.amount.minor !== before)
      out.push(
        `${l.label} ${l.amount.minor > before ? "rose" : "fell"} from ${toDecimalString(money(before, cur.currency))} to ${toDecimalString(l.amount)}${l.code === "PAYE" ? " because the income it is worked out on changed" : ""}.`,
      );
  }
  return out;
}

/* Minimum working age (HR-21, IN-23) */
export const WORK_AGE: Record<
  Jurisdiction,
  { general: number; hazardous: number; legalRef: string }
> = {
  GH: { general: 15, hazardous: 18, legalRef: "Children's Act 1998 (Act 560), sections 89 and 91" },
  NG: {
    general: 15,
    hazardous: 18,
    legalRef: "Labour Act, section 59; Child's Rights Act 2003; ILO Convention 138 minimum age",
  },
  KE: { general: 16, hazardous: 18, legalRef: "Employment Act 2007, sections 56 and 58" },
  ZA: {
    general: 15,
    hazardous: 18,
    legalRef: "Basic Conditions of Employment Act 1997, section 43",
  },
};

export function ageOn(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number) as [number, number, number];
  const [y, mo, da] = onDate.split("-").map(Number) as [number, number, number];
  return y - by - (mo < bm || (mo === bm && da < bd) ? 1 : 0);
}

export function checkWorkingAge(
  j: Jurisdiction,
  birthDate: string,
  startDate: string,
  hazardous: boolean,
): { ok: boolean; age: number; message: string } {
  const age = ageOn(birthDate, startDate);
  const law = WORK_AGE[j];
  const min = hazardous ? law.hazardous : law.general;
  if (age < min)
    return {
      ok: false,
      age,
      message: `This person will be ${age} on their start date. The law requires at least ${min} for ${hazardous ? "hazardous work" : "employment"} (${law.legalRef}). Hiring is blocked.`,
    };
  if (age < 18)
    return {
      ok: true,
      age,
      message: `This person is under 18. Hazardous work, night work and overtime will be blocked on their roster (${law.legalRef}).`,
    };
  return { ok: true, age, message: "" };
}

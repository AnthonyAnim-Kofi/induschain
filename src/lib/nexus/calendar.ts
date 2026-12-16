/**
 * Statutory calendar engine (CH-01, CH-D02, IN-18): obligation rules generate deadlines, and
 * the calendar moves a deadline that lands on a weekend or public holiday to the next working day.
 * Demonstration content: every obligation carries `verified: false` until a Ghanaian/Nigerian
 * tax professional signs it off (architecture spec §9.1).
 */
import { JURISDICTIONS, type Jurisdiction } from "./rules";

export const HOLIDAYS: Record<Jurisdiction, Record<string, string>> = {
  GH: {
    "2026-01-01": "New Year's Day",
    "2026-01-07": "Constitution Day",
    "2026-03-06": "Independence Day",
    "2026-03-20": "Eid al-Fitr",
    "2026-04-03": "Good Friday",
    "2026-04-06": "Easter Monday",
    "2026-05-01": "May Day",
    "2026-05-27": "Eid al-Adha",
    "2026-07-01": "Republic Day",
    "2026-08-04": "Founders' Day",
    "2026-09-21": "Kwame Nkrumah Memorial Day",
    "2026-12-04": "Farmers' Day",
    "2026-12-25": "Christmas Day",
    "2026-12-26": "Boxing Day",
    "2027-01-01": "New Year's Day",
    "2027-01-07": "Constitution Day",
  },
  NG: {
    "2026-01-01": "New Year's Day",
    "2026-03-20": "Eid al-Fitr",
    "2026-04-03": "Good Friday",
    "2026-04-06": "Easter Monday",
    "2026-05-01": "Workers' Day",
    "2026-05-27": "Eid al-Adha",
    "2026-06-12": "Democracy Day",
    "2026-10-01": "Independence Day",
    "2026-12-25": "Christmas Day",
    "2026-12-26": "Boxing Day",
    "2027-01-01": "New Year's Day",
  },
  KE: { "2026-12-12": "Jamhuri Day", "2026-12-25": "Christmas Day", "2026-12-26": "Boxing Day" },
  ZA: {
    "2026-12-16": "Day of Reconciliation",
    "2026-12-25": "Christmas Day",
    "2026-12-26": "Day of Goodwill",
  },
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
export const addDays = (s: string, n: number) => {
  const d = utc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
export const daysBetween = (a: string, b: string) =>
  Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);

export function isWorkingDay(j: Jurisdiction, date: string) {
  return !JURISDICTIONS[j].weekend.includes(utc(date).getUTCDay()) && !HOLIDAYS[j][date];
}

/** Roll forward to the next working day, returning why it moved. */
export function rollForward(j: Jurisdiction, date: string): { date: string; moved: string[] } {
  const moved: string[] = [];
  let d = date;
  for (let i = 0; i < 14 && !isWorkingDay(j, d); i++) {
    moved.push(HOLIDAYS[j][d] ?? (utc(d).getUTCDay() === 0 ? "Sunday" : "Saturday"));
    d = addDays(d, 1);
  }
  return { date: d, moved };
}

export function lastWorkingDay(j: Jurisdiction, year: number, month: number): string {
  let d = iso(new Date(Date.UTC(year, month, 0))); // month is 1-based → day 0 of next month
  while (!isWorkingDay(j, d)) d = addDays(d, -1);
  return d;
}

export type ObligationRule = {
  id: string;
  jurisdiction: Jurisdiction;
  authority: string;
  title: string;
  kind: "vat" | "paye" | "pension" | "wht" | "cit";
  due: { type: "day"; day: number } | { type: "last-working-day" };
  legalRef: string;
  verified: boolean;
};

export const OBLIGATIONS: ObligationRule[] = [
  {
    id: "gh.ssnit.t1",
    jurisdiction: "GH",
    authority: "SSNIT",
    title: "SSNIT contributions (Tier 1 & 2)",
    kind: "pension",
    due: { type: "day", day: 14 },
    legalRef: "National Pensions Act 2008 (Act 766), s.8",
    verified: false,
  },
  {
    id: "gh.paye",
    jurisdiction: "GH",
    authority: "GRA",
    title: "PAYE monthly return & remittance",
    kind: "paye",
    due: { type: "day", day: 15 },
    legalRef: "Income Tax Act 2015 (Act 896), s.117",
    verified: false,
  },
  {
    id: "gh.wht",
    jurisdiction: "GH",
    authority: "GRA",
    title: "Withholding tax return",
    kind: "wht",
    due: { type: "day", day: 15 },
    legalRef: "Income Tax Act 2015 (Act 896), s.117",
    verified: false,
  },
  {
    id: "gh.vat",
    jurisdiction: "GH",
    authority: "GRA",
    title: "VAT, NHIL & GETFund return",
    kind: "vat",
    due: { type: "last-working-day" },
    legalRef: "VAT Act 2013 (Act 870), s.42",
    verified: false,
  },
  {
    id: "ng.paye",
    jurisdiction: "NG",
    authority: "Lagos IRS",
    title: "PAYE remittance (Lagos)",
    kind: "paye",
    due: { type: "day", day: 10 },
    legalRef: "Nigeria Tax Administration Act 2025",
    verified: false,
  },
  {
    id: "ng.vat",
    jurisdiction: "NG",
    authority: "NRS",
    title: "VAT return",
    kind: "vat",
    due: { type: "day", day: 21 },
    legalRef: "Nigeria Tax Administration Act 2025",
    verified: false,
  },
  {
    id: "ng.pension",
    jurisdiction: "NG",
    authority: "PenCom / PFA",
    title: "Pension remittance",
    kind: "pension",
    due: { type: "day", day: 7 },
    legalRef: "Pension Reform Act 2014, s.11(5)",
    verified: false,
  },
];

export type Deadline = {
  obligation: ObligationRule;
  period: string;
  nominal: string;
  due: string;
  moved: string[];
};

/** Deadline for the return covering `period` (YYYY-MM), due in the following month. */
export function deadlineFor(o: ObligationRule, period: string): Deadline {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  if (o.due.type === "last-working-day") {
    const due = lastWorkingDay(o.jurisdiction, ny, nm);
    return { obligation: o, period, nominal: iso(new Date(Date.UTC(ny, nm, 0))), due, moved: [] };
  }
  const nominal = `${ny}-${String(nm).padStart(2, "0")}-${String(o.due.day).padStart(2, "0")}`;
  const r = rollForward(o.jurisdiction, nominal);
  return { obligation: o, period, nominal, due: r.date, moved: r.moved };
}

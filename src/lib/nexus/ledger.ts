/**
 * Event-sourced double-entry ledger (AC-D01..D06, D-07, D-08).
 *  - Every entry balances; entries are immutable; corrections are reversals.
 *  - Period status: open → soft-closed → locked. Locked periods reject postings.
 *  - Posting is idempotent by key: a retry returns the original entry, never a duplicate.
 *  - Bitemporal: `date` is the business (valid) date, `postedAt` is transaction time, so any
 *    report can be reproduced "as of" a past moment.
 * All functions are pure: they take a state and return a new one.
 */
import { money, sum, toDecimalString, type CurrencyCode, type Money } from "./money";
import type { TaxLine } from "./rules";

export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
export type Account = {
  code: string;
  name: string;
  type: AccountType;
  ifrs: string;
  control?:
    | "cash"
    | "bank"
    | "wallet"
    | "clearing"
    | "ar"
    | "ap"
    | "tax"
    | "inventory"
    | "payroll"
    | "fixed-asset";
};

/** Ghana chart-of-accounts template mapped to IFRS line items (AC-03). */
export const COA: Account[] = [
  {
    code: "1000",
    name: "Cash on hand",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "cash",
  },
  {
    code: "1010",
    name: "GCB Bank — current",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "bank",
  },
  {
    code: "1015",
    name: "Ecobank — USD",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "bank",
  },
  {
    code: "1020",
    name: "Access Bank Nigeria",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "bank",
  },
  {
    code: "1030",
    name: "MTN MoMo merchant wallet",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "wallet",
  },
  {
    code: "1035",
    name: "Telecel Cash wallet",
    type: "asset",
    ifrs: "Cash and cash equivalents",
    control: "wallet",
  },
  {
    code: "1050",
    name: "Card settlement clearing",
    type: "asset",
    ifrs: "Other receivables",
    control: "clearing",
  },
  {
    code: "1100",
    name: "Trade receivables",
    type: "asset",
    ifrs: "Trade and other receivables",
    control: "ar",
  },
  {
    code: "1200",
    name: "Inventory — goods for resale",
    type: "asset",
    ifrs: "Inventories",
    control: "inventory",
  },
  {
    code: "1300",
    name: "VAT input recoverable",
    type: "asset",
    ifrs: "Current tax assets",
    control: "tax",
  },
  {
    code: "1310",
    name: "Withholding tax credits",
    type: "asset",
    ifrs: "Current tax assets",
    control: "tax",
  },
  { code: "1400", name: "Prepayments", type: "asset", ifrs: "Trade and other receivables" },
  {
    code: "1500",
    name: "Equipment and vehicles",
    type: "asset",
    ifrs: "Property, plant and equipment",
    control: "fixed-asset",
  },
  {
    code: "1510",
    name: "Accumulated depreciation",
    type: "asset",
    ifrs: "Property, plant and equipment",
    control: "fixed-asset",
  },
  {
    code: "2000",
    name: "Trade payables",
    type: "liability",
    ifrs: "Trade and other payables",
    control: "ap",
  },
  {
    code: "2100",
    name: "VAT output payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "tax",
  },
  {
    code: "2110",
    name: "NHIL payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "tax",
  },
  {
    code: "2120",
    name: "GETFund levy payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "tax",
  },
  {
    code: "2130",
    name: "COVID-19 levy payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "tax",
  },
  {
    code: "2200",
    name: "PAYE payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "payroll",
  },
  {
    code: "2210",
    name: "Pension contributions payable",
    type: "liability",
    ifrs: "Employee benefit obligations",
    control: "payroll",
  },
  {
    code: "2230",
    name: "NHF payable",
    type: "liability",
    ifrs: "Employee benefit obligations",
    control: "payroll",
  },
  {
    code: "2300",
    name: "Net salaries payable",
    type: "liability",
    ifrs: "Employee benefit obligations",
    control: "payroll",
  },
  {
    code: "2400",
    name: "Withholding tax payable",
    type: "liability",
    ifrs: "Current tax liabilities",
    control: "tax",
  },
  { code: "2500", name: "Accruals", type: "liability", ifrs: "Trade and other payables" },
  {
    code: "2600",
    name: "Customer deposits & store credit",
    type: "liability",
    ifrs: "Contract liabilities",
  },
  { code: "3000", name: "Stated capital", type: "equity", ifrs: "Share capital" },
  { code: "3100", name: "Retained earnings", type: "equity", ifrs: "Retained earnings" },
  {
    code: "4000",
    name: "Sales — goods",
    type: "income",
    ifrs: "Revenue from contracts with customers",
  },
  {
    code: "4010",
    name: "Sales — services",
    type: "income",
    ifrs: "Revenue from contracts with customers",
  },
  {
    code: "4100",
    name: "Discounts allowed",
    type: "income",
    ifrs: "Revenue from contracts with customers",
  },
  { code: "4900", name: "Foreign exchange gains", type: "income", ifrs: "Other income" },
  { code: "5000", name: "Cost of goods sold", type: "expense", ifrs: "Cost of sales" },
  { code: "5100", name: "Inventory shrinkage", type: "expense", ifrs: "Cost of sales" },
  { code: "6000", name: "Salaries and wages", type: "expense", ifrs: "Employee benefits expense" },
  {
    code: "6010",
    name: "Employer pension contributions",
    type: "expense",
    ifrs: "Employee benefits expense",
  },
  { code: "6100", name: "Rent", type: "expense", ifrs: "Other operating expenses" },
  { code: "6200", name: "Utilities and power", type: "expense", ifrs: "Other operating expenses" },
  { code: "6300", name: "Transport and fuel", type: "expense", ifrs: "Other operating expenses" },
  {
    code: "6400",
    name: "Payment and bank charges",
    type: "expense",
    ifrs: "Other operating expenses",
  },
  { code: "6500", name: "Depreciation", type: "expense", ifrs: "Depreciation and amortisation" },
  {
    code: "6600",
    name: "Travel and staff expenses",
    type: "expense",
    ifrs: "Other operating expenses",
  },
  { code: "6700", name: "Marketing", type: "expense", ifrs: "Other operating expenses" },
  {
    code: "6900",
    name: "Foreign exchange losses",
    type: "expense",
    ifrs: "Other operating expenses",
  },
];
export const ACCOUNT = new Map(COA.map((a) => [a.code, a]));
export const accountName = (code: string) => ACCOUNT.get(code)?.name ?? code;

export type Dims = { costCentre?: string; project?: string; location?: string };
export type JournalLine = {
  account: string;
  debit: number;
  credit: number;
  memo?: string;
  dims?: Dims;
};
export type Actor = {
  kind: "person" | "agent" | "system";
  id: string;
  name: string;
  delegatedBy?: string;
};
export type SourceRef = { type: string; ref: string };

export type JournalEntry = {
  id: string;
  number: string;
  entity: string;
  currency: CurrencyCode;
  date: string; // business date YYYY-MM-DD
  period: string; // YYYY-MM
  postedAt: string; // ISO UTC transaction time
  memo: string;
  lines: JournalLine[];
  source: SourceRef;
  actor: Actor;
  preparedBy: string;
  approvedBy?: string;
  ruleVersion: string;
  idempotencyKey: string;
  reversalOf?: string;
  reason?: string;
};

export type PeriodStatus = "open" | "soft-closed" | "locked";
export type LedgerState = {
  entries: JournalEntry[];
  periods: Record<string, PeriodStatus>;
  keys: Record<string, string>;
  seq: number;
};

export type UserError = { what: string; why: string; fix: string; code: string };
export type PostResult =
  | { ok: true; state: LedgerState; entry: JournalEntry; duplicate: boolean }
  | { ok: false; error: UserError };

export type EntryDraft = Omit<
  JournalEntry,
  "id" | "number" | "period" | "postedAt" | "reversalOf"
> & { postedAt?: string };

export const periodOf = (date: string) => date.slice(0, 7);
export const emptyLedger = (): LedgerState => ({ entries: [], periods: {}, keys: {}, seq: 0 });

export function validateLines(lines: JournalLine[], currency: CurrencyCode): UserError | null {
  if (lines.length < 2)
    return {
      code: "LINES",
      what: "This entry needs at least two lines.",
      why: "Double-entry bookkeeping records every amount on both a debit and a credit side.",
      fix: "Add the account the money came from or went to.",
    };
  for (const [i, l] of lines.entries()) {
    if (!ACCOUNT.has(l.account))
      return {
        code: "ACCOUNT",
        what: `Line ${i + 1} uses account ${l.account}, which does not exist.`,
        why: "Postings can only go to accounts in the chart of accounts.",
        fix: "Pick an account from the list, or ask your accountant to add one.",
      };
    if (
      !Number.isSafeInteger(l.debit) ||
      !Number.isSafeInteger(l.credit) ||
      l.debit < 0 ||
      l.credit < 0
    )
      return {
        code: "AMOUNT",
        what: `Line ${i + 1} has an invalid amount.`,
        why: "Amounts must be zero or positive whole minor units (no fractions of a pesewa or kobo).",
        fix: "Re-enter the amount.",
      };
    if (l.debit > 0 === l.credit > 0)
      return {
        code: "SIDE",
        what: `Line ${i + 1} must have either a debit or a credit, not ${l.debit > 0 ? "both" : "neither"}.`,
        why: "Each line moves money in one direction only.",
        fix: "Clear one of the two amounts.",
      };
  }
  const dr = lines.reduce((s, l) => s + l.debit, 0);
  const cr = lines.reduce((s, l) => s + l.credit, 0);
  if (dr !== cr) {
    const diff = toDecimalString(money(Math.abs(dr - cr), currency));
    return {
      code: "BALANCE",
      what: `Debits and credits differ by ${currency} ${diff}.`,
      why: "An entry must balance or the books stop adding up.",
      fix: `Add ${diff} to the ${dr > cr ? "credit" : "debit"} side, or correct a line.`,
    };
  }
  return null;
}

export function postEntry(
  state: LedgerState,
  draft: EntryDraft,
  opts: { allowSoftClosed?: boolean; now?: string } = {},
): PostResult {
  const existing = state.keys[draft.idempotencyKey];
  if (existing) {
    const entry = state.entries.find((e) => e.id === existing);
    if (entry) return { ok: true, state, entry, duplicate: true };
  }
  const invalid = validateLines(draft.lines, draft.currency);
  if (invalid) return { ok: false, error: invalid };
  const period = periodOf(draft.date);
  const status = state.periods[period] ?? "open";
  if (status === "locked")
    return {
      ok: false,
      error: {
        code: "LOCKED",
        what: `${period} is locked.`,
        why: "Locked periods are final and protect audited figures. Nothing can be posted to them.",
        fix: "Post the correction in the current open period, or ask the controller to unlock with a reason.",
      },
    };
  if (status === "soft-closed" && !opts.allowSoftClosed)
    return {
      ok: false,
      error: {
        code: "SOFT",
        what: `${period} is soft-closed.`,
        why: "Only month-end adjustments by the finance controller are allowed while the close is under review.",
        fix: "Date the entry in the open period, or ask the controller to post it as an adjustment.",
      },
    };
  if (draft.approvedBy && draft.approvedBy === draft.preparedBy)
    return {
      ok: false,
      error: {
        code: "SOD",
        what: "The same person prepared and approved this entry.",
        why: "Segregation of duties: the preparer cannot approve their own work.",
        fix: "Send it to another approver.",
      },
    };
  const seq = state.seq + 1;
  const entry: JournalEntry = {
    ...draft,
    id: `je_${seq}`,
    number: `JE-${String(seq).padStart(6, "0")}`,
    period,
    postedAt: draft.postedAt ?? opts.now ?? new Date().toISOString(),
  };
  return {
    ok: true,
    duplicate: false,
    entry,
    state: {
      entries: [...state.entries, entry],
      periods: state.periods,
      keys: { ...state.keys, [draft.idempotencyKey]: entry.id },
      seq,
    },
  };
}

/** Corrections are reversals (AC-06, AC-D03): the original stays; a mirror entry posts to an open period. */
export function reverseEntry(
  state: LedgerState,
  entryId: string,
  input: { date: string; actor: Actor; reason: string; now?: string },
): PostResult {
  const orig = state.entries.find((e) => e.id === entryId);
  if (!orig)
    return {
      ok: false,
      error: {
        code: "NOTFOUND",
        what: "That entry was not found.",
        why: "It may belong to another entity.",
        fix: "Search the journal again.",
      },
    };
  if (state.entries.some((e) => e.reversalOf === entryId))
    return {
      ok: false,
      error: {
        code: "REVERSED",
        what: `${orig.number} is already reversed.`,
        why: "An entry can be reversed only once.",
        fix: "Post a new entry if a further correction is needed.",
      },
    };
  if (orig.reversalOf)
    return {
      ok: false,
      error: {
        code: "REVERSAL",
        what: `${orig.number} is itself a reversal.`,
        why: "Reversing a reversal hides the audit trail.",
        fix: "Post the intended entry again as a new entry.",
      },
    };
  const res = postEntry(state, {
    entity: orig.entity,
    currency: orig.currency,
    date: input.date,
    memo: `Reversal of ${orig.number}: ${input.reason}`,
    reason: input.reason,
    lines: orig.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    source: { type: "Reversal", ref: orig.number },
    actor: input.actor,
    preparedBy: input.actor.id,
    ruleVersion: orig.ruleVersion,
    idempotencyKey: `rev:${orig.id}`,
    ...(input.now ? { postedAt: input.now } : {}),
  });
  if (!res.ok) return res;
  const entry = { ...res.entry, reversalOf: orig.id };
  return {
    ...res,
    entry,
    state: { ...res.state, entries: res.state.entries.map((e) => (e.id === entry.id ? entry : e)) },
  };
}

export function setPeriod(state: LedgerState, period: string, status: PeriodStatus): LedgerState {
  return { ...state, periods: { ...state.periods, [period]: status } };
}

export type BalanceRow = { account: Account; debit: number; credit: number; balance: number };

/** Balances as a projection of entries. `asOf` = business date; `knownAt` = transaction time (bitemporal). */
export function balances(
  entries: JournalEntry[],
  opts: { asOf?: string; from?: string; knownAt?: string; entity?: string } = {},
): BalanceRow[] {
  const acc = new Map<string, { debit: number; credit: number }>();
  for (const e of entries) {
    if (opts.entity && e.entity !== opts.entity) continue;
    if (opts.asOf && e.date > opts.asOf) continue;
    if (opts.from && e.date < opts.from) continue;
    if (opts.knownAt && e.postedAt > opts.knownAt) continue;
    for (const l of e.lines) {
      const t = acc.get(l.account) ?? { debit: 0, credit: 0 };
      t.debit += l.debit;
      t.credit += l.credit;
      acc.set(l.account, t);
    }
  }
  return COA.filter((a) => acc.has(a.code)).map((a) => {
    const t = acc.get(a.code) ?? { debit: 0, credit: 0 };
    const debitNormal = a.type === "asset" || a.type === "expense";
    return {
      account: a,
      debit: t.debit,
      credit: t.credit,
      balance: debitNormal ? t.debit - t.credit : t.credit - t.debit,
    };
  });
}

export function trialBalance(entries: JournalEntry[], opts: Parameters<typeof balances>[1] = {}) {
  const rows = balances(entries, opts);
  const debit = rows.reduce((s, r) => s + Math.max(0, r.debit - r.credit), 0);
  const credit = rows.reduce((s, r) => s + Math.max(0, r.credit - r.debit), 0);
  return { rows, debit, credit, balanced: debit === credit };
}

export function profitAndLoss(entries: JournalEntry[], from: string, to: string, entity?: string) {
  const rows = balances(entries, { from, asOf: to, ...(entity ? { entity } : {}) });
  const income = rows.filter((r) => r.account.type === "income");
  const expense = rows.filter((r) => r.account.type === "expense");
  const revenue = income.reduce((s, r) => s + r.balance, 0);
  const cogs = expense
    .filter((r) => r.account.ifrs === "Cost of sales")
    .reduce((s, r) => s + r.balance, 0);
  const opex = expense
    .filter((r) => r.account.ifrs !== "Cost of sales")
    .reduce((s, r) => s + r.balance, 0);
  return {
    income,
    expense,
    revenue,
    cogs,
    grossProfit: revenue - cogs,
    opex,
    netProfit: revenue - cogs - opex,
  };
}

/** Balance sheet with current-year earnings rolled into equity so assets = liabilities + equity. */
export function balanceSheet(entries: JournalEntry[], asOf: string, entity?: string) {
  const rows = balances(entries, { asOf, ...(entity ? { entity } : {}) });
  const pick = (t: AccountType) => rows.filter((r) => r.account.type === t);
  const assets = pick("asset").reduce((s, r) => s + r.balance, 0);
  const liabilities = pick("liability").reduce((s, r) => s + r.balance, 0);
  const equityBooked = pick("equity").reduce((s, r) => s + r.balance, 0);
  const earnings =
    pick("income").reduce((s, r) => s + r.balance, 0) -
    pick("expense").reduce((s, r) => s + r.balance, 0);
  return {
    rows,
    assets,
    liabilities,
    equity: equityBooked + earnings,
    earnings,
    balanced: assets === liabilities + equityBooked + earnings,
  };
}

/* ------------------------------------------------------------------ */
/* Posting rules (AC-D02): business event → balanced lines.           */
/* Each rule is pure and versioned; the version is stamped on entries. */
/* ------------------------------------------------------------------ */

export const TAX_ACCOUNT: Record<string, string> = {
  VAT: "2100",
  NHIL: "2110",
  GETF: "2120",
  COVID: "2130",
};
export const TENDER_ACCOUNT: Record<string, string> = {
  cash: "1000",
  momo: "1030",
  card: "1050",
  bank: "1010",
  credit: "1100",
  "store-credit": "2600",
};

export const POSTING_RULES = {
  sale: "pr.sale@4",
  purchase: "pr.purchase@3",
  payroll: "pr.payroll@2",
  payment: "pr.payment@2",
  expense: "pr.expense@2",
  depreciation: "pr.depreciation@1",
  cashbook: "pr.cashbook@1",
} as const;

export function saleLines(input: {
  net: Money;
  taxLines: TaxLine[];
  tenders: { method: string; amount: Money }[];
  cost?: Money;
  revenueAccount?: string;
  discount?: Money;
  dims?: Dims;
}): JournalLine[] {
  const dims = input.dims ? { dims: input.dims } : {};
  const lines: JournalLine[] = input.tenders.map((t) => ({
    account: TENDER_ACCOUNT[t.method] ?? "1000",
    debit: t.amount.minor,
    credit: 0,
    memo: `Tender: ${t.method}`,
    ...dims,
  }));
  lines.push({
    account: input.revenueAccount ?? "4000",
    debit: 0,
    credit: input.net.minor + (input.discount?.minor ?? 0),
    memo: "Revenue",
    ...dims,
  });
  if (input.discount && input.discount.minor > 0)
    lines.push({
      account: "4100",
      debit: input.discount.minor,
      credit: 0,
      memo: "Promotions applied",
      ...dims,
    });
  for (const t of input.taxLines)
    if (t.amount.minor > 0)
      lines.push({
        account: TAX_ACCOUNT[t.code] ?? "2100",
        debit: 0,
        credit: t.amount.minor,
        memo: `${t.label} output tax`,
      });
  if (input.cost && input.cost.minor > 0) {
    lines.push({
      account: "5000",
      debit: input.cost.minor,
      credit: 0,
      memo: "Cost of goods sold",
      ...dims,
    });
    lines.push({ account: "1200", debit: 0, credit: input.cost.minor, memo: "Stock issued" });
  }
  return lines.filter((l) => l.debit > 0 || l.credit > 0);
}

export function purchaseLines(input: {
  net: Money;
  vat: Money;
  wht?: Money;
  expenseAccount?: string;
  dims?: Dims;
}): JournalLine[] {
  const gross = input.net.minor + input.vat.minor;
  const wht = input.wht?.minor ?? 0;
  const lines: JournalLine[] = [
    {
      account: input.expenseAccount ?? "1200",
      debit: input.net.minor,
      credit: 0,
      memo: "Goods or services received",
      ...(input.dims ? { dims: input.dims } : {}),
    },
  ];
  if (input.vat.minor > 0)
    lines.push({
      account: "1300",
      debit: input.vat.minor,
      credit: 0,
      memo: "Recoverable input tax",
    });
  lines.push({ account: "2000", debit: 0, credit: gross - wht, memo: "Owed to supplier" });
  if (wht > 0)
    lines.push({ account: "2400", debit: 0, credit: wht, memo: "Withholding tax to remit" });
  return lines;
}

export function payrollLines(
  results: {
    gross: Money;
    net: Money;
    deductions: { code: string; amount: Money }[];
    employer: { code: string; amount: Money }[];
  }[],
  dims?: Dims,
): JournalLine[] {
  if (results.length === 0) return [];
  const cur = results[0]?.gross.currency ?? "GHS";
  const tot = (pick: (r: (typeof results)[number]) => Money[]) =>
    sum(results.flatMap(pick), cur).minor;
  const gross = tot((r) => [r.gross]);
  const employer = tot((r) => r.employer.map((e) => e.amount));
  const paye = tot((r) => r.deductions.filter((x) => x.code === "PAYE").map((x) => x.amount));
  const pension = tot((r) =>
    r.deductions.filter((x) => x.code === "SSNIT_EE" || x.code === "PEN_EE").map((x) => x.amount),
  );
  const nhf = tot((r) => r.deductions.filter((x) => x.code === "NHF").map((x) => x.amount));
  const other = tot((r) =>
    r.deductions
      .filter((x) => !["PAYE", "SSNIT_EE", "PEN_EE", "NHF"].includes(x.code))
      .map((x) => x.amount),
  );
  const net = tot((r) => [r.net]);
  const d = dims ? { dims } : {};
  return [
    { account: "6000", debit: gross, credit: 0, memo: "Gross salaries", ...d },
    { account: "6010", debit: employer, credit: 0, memo: "Employer pension", ...d },
    { account: "2200", debit: 0, credit: paye, memo: "PAYE withheld" },
    {
      account: "2210",
      debit: 0,
      credit: pension + employer,
      memo: "Pension, employee and employer",
    },
    { account: "2230", debit: 0, credit: nhf, memo: "NHF withheld" },
    { account: "2500", debit: 0, credit: other, memo: "Other deductions" },
    { account: "2300", debit: 0, credit: net, memo: "Net pay due to employees" },
  ].filter((l) => l.debit > 0 || l.credit > 0);
}

/** Cash-book mode (AC-26): money in / money out in plain words, double-entry underneath. */
export const CASHBOOK_CATEGORIES = {
  in: [
    { id: "sales", label: "Sales", account: "4000", icon: "ShoppingBag" },
    { id: "services", label: "Services", account: "4010", icon: "Wrench" },
    {
      id: "customer-paid",
      label: "Customer paid what they owed",
      account: "1100",
      icon: "HandCoins",
    },
    { id: "owner", label: "Money put in by owner", account: "3000", icon: "PiggyBank" },
  ],
  out: [
    { id: "stock", label: "Stock bought", account: "1200", icon: "Package" },
    { id: "rent", label: "Rent", account: "6100", icon: "Home" },
    { id: "power", label: "Electricity & water", account: "6200", icon: "Zap" },
    { id: "transport", label: "Transport & fuel", account: "6300", icon: "Truck" },
    { id: "wages", label: "Wages", account: "6000", icon: "Users" },
    { id: "fees", label: "Bank & MoMo charges", account: "6400", icon: "Receipt" },
    { id: "supplier", label: "Paid a supplier I owed", account: "2000", icon: "Building2" },
  ],
} as const;

export function cashbookLines(
  direction: "in" | "out",
  categoryAccount: string,
  amount: Money,
  via: "cash" | "momo" | "bank",
): JournalLine[] {
  const money = TENDER_ACCOUNT[via] ?? "1000";
  return direction === "in"
    ? [
        { account: money, debit: amount.minor, credit: 0 },
        { account: categoryAccount, debit: 0, credit: amount.minor },
      ]
    : [
        { account: categoryAccount, debit: amount.minor, credit: 0 },
        { account: money, debit: 0, credit: amount.minor },
      ];
}

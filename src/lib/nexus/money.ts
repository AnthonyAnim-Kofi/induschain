/**
 * Money — integer minor units only (spec §3.1 "Money": floating-point money is forbidden;
 * rounding rules are per currency and per tax rule). All arithmetic that can overflow a
 * double is done in BigInt; a Money value always holds a safe integer.
 */

export type CurrencyCode = "GHS" | "NGN" | "KES" | "ZAR" | "XOF" | "USD" | "EUR" | "GBP";

export type CurrencyInfo = { code: CurrencyCode; name: string; symbol: string; decimals: number };

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  GHS: { code: "GHS", name: "Ghana cedi", symbol: "GH₵", decimals: 2 },
  NGN: { code: "NGN", name: "Nigerian naira", symbol: "₦", decimals: 2 },
  KES: { code: "KES", name: "Kenyan shilling", symbol: "KSh", decimals: 2 },
  ZAR: { code: "ZAR", name: "South African rand", symbol: "R", decimals: 2 },
  XOF: { code: "XOF", name: "West African CFA franc", symbol: "CFA", decimals: 0 },
  USD: { code: "USD", name: "US dollar", symbol: "$", decimals: 2 },
  EUR: { code: "EUR", name: "Euro", symbol: "€", decimals: 2 },
  GBP: { code: "GBP", name: "Pound sterling", symbol: "£", decimals: 2 },
};

export type Money = { readonly minor: number; readonly currency: CurrencyCode };
export type RoundingMode = "half-up" | "half-even" | "down" | "up";

/** Parts per million: 15% = 150_000. Rates are integers so they never carry float error. */
export type Ppm = number;
export const PPM = 1_000_000;
export const pct = (percent: string): Ppm => Number(scaleDecimal(percent, 4)); // "17.5" -> 175000

export class MoneyError extends Error {}

export function money(minor: number | bigint, currency: CurrencyCode): Money {
  const n = typeof minor === "bigint" ? Number(minor) : minor;
  if (!Number.isSafeInteger(n))
    throw new MoneyError(`Money must be a safe integer of minor units, got ${String(minor)}`);
  return { minor: n === 0 ? 0 : n, currency };
}

export const zero = (c: CurrencyCode) => money(0, c);

/** Parse a decimal string exactly ("1,234.50" -> 123450 minor units). */
export function fromMajor(major: string | number, currency: CurrencyCode): Money {
  const s = typeof major === "number" ? major.toFixed(CURRENCIES[currency].decimals) : major;
  return money(scaleDecimal(s.replace(/[,\s_]/g, ""), CURRENCIES[currency].decimals), currency);
}

/** Exact decimal string -> bigint scaled by 10^places, rounding half-up beyond `places`. */
export function scaleDecimal(s: string, places: number): bigint {
  const m = /^([+-])?(\d*)(?:\.(\d*))?$/.exec(s.trim());
  if (!m || (m[2] === "" && (m[3] ?? "") === ""))
    throw new MoneyError(`Not a decimal number: "${s}"`);
  const neg = m[1] === "-";
  const int = m[2] || "0";
  const frac = m[3] ?? "";
  const kept = frac.slice(0, places).padEnd(places, "0");
  let v = BigInt(int + kept);
  const next = frac.charCodeAt(places);
  if (!Number.isNaN(next) && next - 48 >= 5) v += 1n;
  return neg ? -v : v;
}

function assertSame(a: Money, b: Money) {
  if (a.currency !== b.currency)
    throw new MoneyError(`Currency mismatch: ${a.currency} vs ${b.currency}`);
}

export const add = (a: Money, b: Money) => (assertSame(a, b), money(a.minor + b.minor, a.currency));
export const sub = (a: Money, b: Money) => (assertSame(a, b), money(a.minor - b.minor, a.currency));
export const neg = (a: Money) => money(-a.minor, a.currency);
export const abs = (a: Money) => money(Math.abs(a.minor), a.currency);
export const sum = (items: Money[], currency: CurrencyCode) =>
  items.reduce((t, m) => add(t, m), zero(currency));
export const isZero = (a: Money) => a.minor === 0;
export const cmp = (a: Money, b: Money) => (assertSame(a, b), Math.sign(a.minor - b.minor));
export const max = (a: Money, b: Money) => (cmp(a, b) >= 0 ? a : b);
export const min = (a: Money, b: Money) => (cmp(a, b) <= 0 ? a : b);

/** Divide two bigints with an explicit rounding mode. */
export function divRound(num: bigint, den: bigint, mode: RoundingMode = "half-up"): bigint {
  if (den === 0n) throw new MoneyError("Division by zero");
  if (den < 0n) return divRound(-num, -den, mode);
  const q = num / den; // truncates toward zero
  const r = num % den;
  if (r === 0n) return q;
  const sign = num < 0n ? -1n : 1n;
  const twice = (r < 0n ? -r : r) * 2n;
  switch (mode) {
    case "down":
      return num < 0n ? q - 1n : q; // floor
    case "up":
      return num < 0n ? q : q + 1n; // ceiling
    case "half-even":
      if (twice > den) return q + sign;
      if (twice < den) return q;
      return q % 2n === 0n ? q : q + sign;
    default:
      return twice >= den ? q + sign : q;
  }
}

/** Apply a rate in ppm: amount × rate, rounded once. */
export function applyRate(a: Money, rate: Ppm, mode: RoundingMode = "half-up"): Money {
  return money(divRound(BigInt(a.minor) * BigInt(rate), BigInt(PPM), mode), a.currency);
}

/** Multiply by an exact decimal quantity (e.g. "2.5" kg). */
export function multiply(a: Money, qty: string | number, mode: RoundingMode = "half-up"): Money {
  const q = scaleDecimal(String(qty), 6);
  return money(divRound(BigInt(a.minor) * q, 1_000_000n, mode), a.currency);
}

/** Extract the net from a tax-inclusive gross: net = gross / (1 + rate). */
export function netFromGross(gross: Money, totalRate: Ppm, mode: RoundingMode = "half-up"): Money {
  return money(
    divRound(BigInt(gross.minor) * BigInt(PPM), BigInt(PPM + totalRate), mode),
    gross.currency,
  );
}

/**
 * Split an amount by integer weights with the largest-remainder method, so the parts
 * always sum exactly to the whole ("rounding never loses a cent").
 */
export function allocate(a: Money, weights: number[]): Money[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0 || weights.some((w) => w < 0 || !Number.isInteger(w)))
    throw new MoneyError("Weights must be non-negative integers with a positive sum");
  const amount = BigInt(a.minor);
  const sign = amount < 0n ? -1n : 1n;
  const absAmt = amount * sign;
  const T = BigInt(total);
  const shares = weights.map((w) => (absAmt * BigInt(w)) / T);
  const remainders = weights.map((w, i) => ({ i, r: (absAmt * BigInt(w)) % T }));
  let left = absAmt - shares.reduce((s, x) => s + x, 0n);
  remainders.sort((x, y) => (y.r > x.r ? 1 : y.r < x.r ? -1 : x.i - y.i));
  for (const { i } of remainders) {
    if (left <= 0n) break;
    shares[i] = (shares[i] ?? 0n) + 1n;
    left -= 1n;
  }
  return shares.map((s) => money(s * sign, a.currency));
}

export type FxRate = {
  from: CurrencyCode;
  to: CurrencyCode;
  rate: string;
  source: string;
  asOf: string;
  version: string;
};

/** Convert at a locked, versioned rate (TR-D06). Handles differing decimal places exactly. */
export function convert(a: Money, fx: FxRate, mode: RoundingMode = "half-up"): Money {
  if (fx.from !== a.currency)
    throw new MoneyError(`Rate is for ${fx.from}, amount is ${a.currency}`);
  const r = scaleDecimal(fx.rate, 10);
  const dFrom = CURRENCIES[fx.from].decimals;
  const dTo = CURRENCIES[fx.to].decimals;
  const num = BigInt(a.minor) * r * 10n ** BigInt(dTo);
  const den = 10_000_000_000n * 10n ** BigInt(dFrom);
  return money(divRound(num, den, mode), fx.to);
}

/** Major-unit decimal string, exact. */
export function toDecimalString(a: Money): string {
  const d = CURRENCIES[a.currency].decimals;
  const n = BigInt(a.minor);
  const negative = n < 0n;
  const s = (negative ? -n : n).toString().padStart(d + 1, "0");
  const out = d === 0 ? s : `${s.slice(0, -d)}.${s.slice(-d)}`;
  return negative ? `-${out}` : out;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
/** Display formatting only. Uses the exact decimal string, so display never drifts from the stored value. */
export function format(
  a: Money,
  opts: { locale?: string; compact?: boolean; code?: boolean } = {},
): string {
  const info = CURRENCIES[a.currency];
  const locale = opts.locale ?? "en-GH";
  const key = `${locale}|${info.decimals}|${opts.compact ? 1 : 0}`;
  let nf = fmtCache.get(key);
  if (!nf) {
    nf = new Intl.NumberFormat(
      locale,
      opts.compact
        ? { notation: "compact", maximumFractionDigits: 1 }
        : { minimumFractionDigits: info.decimals, maximumFractionDigits: info.decimals },
    );
    fmtCache.set(key, nf);
  }
  const body = nf.format(toDecimalString(a) as unknown as number);
  const prefix = opts.code ? `${a.currency} ` : info.symbol;
  return body.startsWith("-") ? `-${prefix}${body.slice(1)}` : `${prefix}${body}`;
}

export const fmt = (
  minor: number,
  currency: CurrencyCode,
  opts?: { locale?: string; compact?: boolean; code?: boolean },
) => format(money(minor, currency), opts);

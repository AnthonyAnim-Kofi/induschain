/**
 * Payment engine core (PF-D02, PF-D03, PF-D05, PF-10, PF-14).
 *  - Explicit state machine with allowed transitions.
 *  - Idempotency keys: a retried intent returns the original payment.
 *  - Unknown states are resolved (status query) before any retry — never a blind re-charge.
 *  - Routing picks a provider by rules + learned success rate and records why.
 *  - Fraud decision with reason codes.
 */
import type { CurrencyCode, Money } from "./money";

export type PayState =
  | "created"
  | "authorised"
  | "captured"
  | "pending"
  | "settled"
  | "failed"
  | "reversed"
  | "disputed"
  | "unknown";

export const TRANSITIONS: Record<PayState, PayState[]> = {
  created: ["authorised", "pending", "failed", "unknown"],
  authorised: ["captured", "failed", "reversed", "unknown"],
  pending: ["captured", "failed", "unknown"],
  unknown: ["captured", "failed", "pending"],
  captured: ["settled", "reversed", "disputed"],
  settled: ["reversed", "disputed"],
  disputed: ["settled", "reversed"],
  failed: [],
  reversed: [],
};

/** User-facing language for each state (PF-21): plain words, not codes. */
export const STATE_COPY: Record<
  PayState,
  {
    label: string;
    tone: "muted" | "warning" | "success" | "destructive" | "primary";
    explain: string;
  }
> = {
  created: {
    label: "Started",
    tone: "muted",
    explain: "The payment has been created but not sent yet.",
  },
  authorised: {
    label: "Approved by bank",
    tone: "primary",
    explain: "The payer's bank approved it. Money moves when it is captured.",
  },
  pending: {
    label: "Waiting for customer",
    tone: "warning",
    explain: "We sent a prompt to the customer's phone. They need to enter their PIN.",
  },
  unknown: {
    label: "Checking",
    tone: "warning",
    explain:
      "We lost contact with the provider. We are checking the result before doing anything else, so the customer is never charged twice.",
  },
  captured: {
    label: "Paid",
    tone: "success",
    explain: "The money has been taken. It will reach your account at settlement.",
  },
  settled: {
    label: "In your account",
    tone: "success",
    explain: "The provider has paid this money into your account.",
  },
  failed: {
    label: "Did not go through",
    tone: "destructive",
    explain: "No money was taken. You can try again or use another method.",
  },
  reversed: { label: "Refunded", tone: "muted", explain: "The money was returned to the payer." },
  disputed: {
    label: "Disputed",
    tone: "destructive",
    explain: "The payer has challenged this payment. Evidence is needed.",
  },
};

export class TransitionError extends Error {}

export type Payment = {
  id: string;
  idempotencyKey: string;
  amount: Money;
  method: "momo" | "card" | "bank" | "ussd" | "qr" | "cash";
  provider: string;
  payer: string;
  reference: string;
  state: PayState;
  history: { state: PayState; at: string; note: string }[];
  routeReason: string;
  fraud: FraudDecision;
};

export function transition(p: Payment, to: PayState, at: string, note: string): Payment {
  if (!TRANSITIONS[p.state].includes(to))
    throw new TransitionError(
      `A payment that is "${STATE_COPY[p.state].label}" cannot become "${STATE_COPY[to].label}".`,
    );
  return { ...p, state: to, history: [...p.history, { state: to, at, note }] };
}

export type Provider = {
  id: string;
  name: string;
  methods: Payment["method"][];
  countries: string[];
  feePpm: number;
  feeFixed: number;
  successRate: number;
  healthy: boolean;
  cutoff?: string;
};

export const PROVIDERS: Provider[] = [
  {
    id: "mtn-gh",
    name: "MTN MoMo",
    methods: ["momo", "ussd", "qr"],
    countries: ["GH"],
    feePpm: 10_000,
    feeFixed: 0,
    successRate: 0.962,
    healthy: true,
  },
  {
    id: "telecel-gh",
    name: "Telecel Cash",
    methods: ["momo", "ussd"],
    countries: ["GH"],
    feePpm: 9_000,
    feeFixed: 0,
    successRate: 0.941,
    healthy: true,
  },
  {
    id: "at-gh",
    name: "AT Money",
    methods: ["momo"],
    countries: ["GH"],
    feePpm: 8_500,
    feeFixed: 0,
    successRate: 0.917,
    healthy: true,
  },
  {
    id: "paystack",
    name: "Paystack",
    methods: ["card", "bank", "momo"],
    countries: ["GH", "NG", "KE", "ZA"],
    feePpm: 19_500,
    feeFixed: 0,
    successRate: 0.955,
    healthy: true,
  },
  {
    id: "flutterwave",
    name: "Flutterwave",
    methods: ["card", "bank", "momo", "ussd"],
    countries: ["GH", "NG", "KE"],
    feePpm: 14_000,
    feeFixed: 0,
    successRate: 0.948,
    healthy: true,
  },
  {
    id: "opay-ng",
    name: "OPay",
    methods: ["momo", "qr", "ussd"],
    countries: ["NG"],
    feePpm: 7_500,
    feeFixed: 0,
    successRate: 0.953,
    healthy: true,
  },
  {
    id: "mpesa-ke",
    name: "M-Pesa",
    methods: ["momo"],
    countries: ["KE"],
    feePpm: 5_500,
    feeFixed: 0,
    successRate: 0.981,
    healthy: true,
  },
];

export type RouteDecision =
  | {
      provider: Provider;
      reason: string;
      candidates: { provider: Provider; score: number; fee: number }[];
    }
  | { provider: null; reason: string; candidates: [] };

/** Route by expected cost of a failed-or-paid attempt: fee + (1 − success) × retry penalty. */
export function route(
  amount: Money,
  method: Payment["method"],
  country: string,
  providers = PROVIDERS,
): RouteDecision {
  const eligible = providers.filter(
    (p) => p.methods.includes(method) && p.countries.includes(country),
  );
  const healthy = eligible.filter((p) => p.healthy);
  if (healthy.length === 0)
    return {
      provider: null,
      reason: eligible.length
        ? "Every provider for this method is degraded. Offer another method or queue offline."
        : `No provider supports ${method} in ${country}.`,
      candidates: [],
    };
  const penalty = Math.max(50, Math.round(amount.minor * 0.02)); // cost of a failed attempt: abandonment + retry
  const scored = healthy
    .map((p) => {
      const fee = Math.round((amount.minor * p.feePpm) / 1_000_000) + p.feeFixed;
      return { provider: p, fee, score: fee + (1 - p.successRate) * penalty };
    })
    .sort((a, b) => a.score - b.score);
  const best = scored[0]!;
  const skipped = eligible.filter((p) => !p.healthy).map((p) => p.name);
  const reason = `${best.provider.name}: lowest expected cost (fee ${(best.provider.feePpm / 10_000).toFixed(2)}%, success ${(best.provider.successRate * 100).toFixed(1)}%)${skipped.length ? `; skipped degraded ${skipped.join(", ")}` : ""}.`;
  return { provider: best.provider, reason, candidates: scored };
}

export type FraudDecision = {
  decision: "allow" | "review" | "block";
  score: number;
  reasons: string[];
  ms: number;
};

export function fraudCheck(input: {
  amount: Money;
  payerHistory: number;
  velocity1h: number;
  newDevice: boolean;
  avgTicket: number;
  nightTime: boolean;
  payeeBankChanged?: boolean;
}): FraudDecision {
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  const reasons: string[] = [];
  let score = 0;
  if (input.payeeBankChanged) {
    score += 60;
    reasons.push(
      "Payee bank details changed in the last 14 days and are not yet verified by callback",
    );
  }
  if (input.avgTicket > 0 && input.amount.minor > input.avgTicket * 8) {
    score += 30;
    reasons.push(`Amount is ${Math.round(input.amount.minor / input.avgTicket)}× the usual ticket`);
  }
  if (input.velocity1h >= 5) {
    score += 25;
    reasons.push(`${input.velocity1h} payments from this payer in the last hour`);
  }
  if (input.newDevice && input.payerHistory === 0) {
    score += 15;
    reasons.push("First payment from a new device");
  }
  if (input.nightTime && input.amount.minor > input.avgTicket * 3) {
    score += 10;
    reasons.push("Large payment outside trading hours");
  }
  const decision = score >= 70 ? "block" : score >= 35 ? "review" : "allow";
  const ms = (typeof performance !== "undefined" ? performance.now() : 0) - t0;
  return {
    decision,
    score: Math.min(100, score),
    reasons: reasons.length ? reasons : ["No risk signals"],
    ms,
  };
}

/** Idempotent intent creation. */
export function createPayment(
  store: Map<string, Payment>,
  input: Omit<Payment, "id" | "state" | "history"> & { at: string },
): { payment: Payment; duplicate: boolean } {
  const prior = store.get(input.idempotencyKey);
  if (prior) return { payment: prior, duplicate: true };
  const { at, ...rest } = input;
  const payment: Payment = {
    ...rest,
    id: `pay_${store.size + 1}`,
    state: "created",
    history: [{ state: "created", at, note: "Intent created" }],
  };
  store.set(input.idempotencyKey, payment);
  return { payment, duplicate: false };
}

/** Before retrying a payment in an unknown state, ask the provider what happened (PF-14). */
export function resolveUnknown(
  p: Payment,
  providerStatus: "captured" | "failed" | "pending",
  at: string,
): Payment {
  if (p.state !== "unknown") return p;
  return transition(
    p,
    providerStatus,
    at,
    `Resolved by status query: provider reports ${providerStatus}`,
  );
}

export const canRetry = (p: Payment) => p.state === "failed";
export type CurrencyLike = CurrencyCode;

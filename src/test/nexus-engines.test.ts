import { describe, expect, it } from "vitest";
import {
  add,
  allocate,
  applyRate,
  convert,
  divRound,
  fromMajor,
  money,
  netFromGross,
  pct,
  toDecimalString,
  MoneyError,
} from "@/lib/nexus/money";
import { determineVat, effectiveRate, findVatRule, withholding } from "@/lib/nexus/rules";
import {
  computePay,
  explainChange,
  progressiveTax,
  checkWorkingAge,
  PAYROLL_RULES,
} from "@/lib/nexus/payroll";
import {
  balanceSheet,
  emptyLedger,
  postEntry,
  reverseEntry,
  setPeriod,
  trialBalance,
  type EntryDraft,
} from "@/lib/nexus/ledger";
import {
  appendAudit,
  merkleProof,
  merkleRoot,
  sha256,
  verifyChain,
  verifyProof,
  type AuditEvent,
} from "@/lib/nexus/audit";
import {
  createPayment,
  fraudCheck,
  resolveUnknown,
  route,
  transition,
  TransitionError,
  type Payment,
} from "@/lib/nexus/payments";
import { project, reorder, type Movement } from "@/lib/nexus/inventory";
import { reconcile } from "@/lib/nexus/reconcile";
import { deadlineFor, OBLIGATIONS, rollForward } from "@/lib/nexus/calendar";
import { makeSeed } from "@/lib/nexus/seed";
import { reduce, seedState } from "@/lib/nexus/store";

/** Small deterministic generator for property tests (spec §7.1: invariants over generated inputs). */
function gen(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}
const RUNS = 2_000;

describe("Money (integer minor units)", () => {
  it("parses decimals exactly and refuses floats that are not safe", () => {
    expect(fromMajor("1,234.56", "GHS").minor).toBe(123456);
    expect(fromMajor("0.1", "GHS").minor + fromMajor("0.2", "GHS").minor).toBe(30);
    expect(fromMajor("10.005", "GHS").minor).toBe(1001); // half-up beyond precision
    expect(fromMajor("500", "XOF").minor).toBe(500); // zero-decimal currency
    expect(() => money(1.5, "GHS")).toThrow(MoneyError);
  });
  it("rounds with explicit modes", () => {
    expect(divRound(5n, 2n, "half-up")).toBe(3n);
    expect(divRound(5n, 2n, "half-even")).toBe(2n);
    expect(divRound(-5n, 2n, "half-up")).toBe(-3n);
    expect(divRound(7n, 2n, "down")).toBe(3n);
    expect(divRound(-7n, 2n, "down")).toBe(-4n);
  });
  it("property: allocation never loses or invents a cent", () => {
    const r = gen(1);
    for (let i = 0; i < RUNS; i++) {
      const amt = Math.floor(r() * 10_000_000) - 2_000_000;
      const weights: number[] = Array.from({ length: 1 + Math.floor(r() * 6) }, () =>
        Math.floor(r() * 100),
      );
      if (!weights.some((w) => w > 0)) weights[0] = 1;
      const parts = allocate(money(amt, "GHS"), weights);
      expect(parts.reduce((s, p) => s + p.minor, 0)).toBe(amt);
    }
  });
  it("converts across decimal places at a locked rate", () => {
    expect(
      convert(money(10_000, "USD"), {
        from: "USD",
        to: "GHS",
        rate: "15.4500",
        source: "BoG",
        asOf: "2026-12-16",
        version: "1",
      }).minor,
    ).toBe(154_500);
    expect(
      convert(money(1_000, "GHS"), {
        from: "GHS",
        to: "XOF",
        rate: "38.9",
        source: "BCEAO",
        asOf: "2026-12-16",
        version: "1",
      }).minor,
    ).toBe(389);
  });
  it("formats without float drift", () =>
    expect(toDecimalString(add(fromMajor("0.10", "GHS"), fromMajor("0.20", "GHS")))).toBe("0.30"));
});

describe("Compliance engine: indirect tax", () => {
  it("selects the rule version in effect on the business date", () => {
    expect(findVatRule("GH", "2025-06-30").version).toBe("2023.1");
    expect(findVatRule("GH", "2026-03-01").version).toBe("2026.1");
  });
  it("Ghana 2025 (cascading levies) effective rate is 21.9%", () => {
    expect(effectiveRate(findVatRule("GH", "2025-01-01"))).toBe(219_000);
  });
  it("Ghana 2026: 15% VAT + 2.5% NHIL + 2.5% GETFund on GHS 1,000 net", () => {
    const t = determineVat({
      jurisdiction: "GH",
      amount: fromMajor("1000", "GHS"),
      date: "2026-12-16",
    });
    expect(t.tax.minor).toBe(20_000);
    expect(t.lines.map((l) => [l.code, l.amount.minor])).toEqual([
      ["VAT", 15_000],
      ["NHIL", 2_500],
      ["GETF", 2_500],
    ]);
    expect(t.legalRef).toMatch(/VAT/);
  });
  it("property: tax-inclusive prices split so net + tax = gross exactly", () => {
    const r = gen(2);
    for (let i = 0; i < RUNS; i++) {
      const gross = money(1 + Math.floor(r() * 5_000_000), "GHS");
      for (const j of ["GH", "NG", "KE", "ZA"] as const) {
        const t = determineVat({
          jurisdiction: j,
          amount: gross,
          date: "2026-12-16",
          inclusive: true,
        });
        expect(t.net.minor + t.tax.minor).toBe(gross.minor);
        expect(t.lines.reduce((s, l) => s + l.amount.minor, 0)).toBe(t.tax.minor);
      }
    }
  });
  it("zero-rated and exempt supplies carry no tax", () => {
    expect(
      determineVat({
        jurisdiction: "NG",
        amount: fromMajor("100", "NGN"),
        date: "2026-12-16",
        category: "exempt",
      }).tax.minor,
    ).toBe(0);
  });
  it("Nigeria 7.5% VAT", () =>
    expect(
      determineVat({ jurisdiction: "NG", amount: fromMajor("10000", "NGN"), date: "2026-12-16" })
        .tax.minor,
    ).toBe(75_000));
  it("Ghana withholding on services is 7.5%", () =>
    expect(withholding("GH", "services", fromMajor("1000", "GHS"), "2026-12-16").amount.minor).toBe(
      7_500,
    ));
  it("netFromGross inverts a rate", () =>
    expect(netFromGross(fromMajor("120", "GHS"), pct("20")).minor).toBe(10_000));
});

describe("Payroll engine", () => {
  const gh = (basic: number) =>
    computePay({
      employeeId: "x",
      jurisdiction: "GH",
      period: "2026-12",
      payDate: "2026-12-23",
      currency: "GHS",
      basic,
    });
  it("Ghana: SSNIT 5.5% relief before PAYE bands, with a trace and legal basis", () => {
    const r = gh(500_000);
    const ssnit = r.deductions.find((d) => d.code === "SSNIT_EE");
    expect(ssnit?.amount.minor).toBe(27_500);
    expect(r.taxable.minor).toBe(472_500);
    // 490@0 + 110@5% (5.50) + 130@10% (13.00) + 3,166.67@17.5% (554.17) + 828.33@25% (207.08) = 779.75
    const expected = progressiveTax(
      money(472_500, "GHS"),
      PAYROLL_RULES.find((p) => p.id === "gh.paye.resident")!.bands!,
    ).tax.minor;
    expect(r.deductions.find((d) => d.code === "PAYE")?.amount.minor).toBe(expected);
    expect(expected).toBe(77_975);
    expect(r.deductions.every((d) => d.legalRef || !d.ruleId)).toBe(true);
    expect(r.trace.length).toBeGreaterThan(3);
  });
  it("below the tax-free threshold pays no PAYE", () =>
    expect(gh(40_000).deductions.find((d) => d.code === "PAYE")?.amount.minor).toBe(0));
  it("property: net = gross − deductions for every salary, both countries", () => {
    const r = gen(3);
    for (let i = 0; i < 500; i++) {
      const basic = Math.floor(r() * 5_000_000);
      for (const j of ["GH", "NG"] as const) {
        const p = computePay({
          employeeId: "x",
          jurisdiction: j,
          period: "2026-12",
          payDate: "2026-12-23",
          currency: j === "GH" ? "GHS" : "NGN",
          basic,
          allowances: [
            {
              code: "T",
              label: "T",
              amount: Math.floor(r() * 100_000),
              taxable: true,
              pensionable: true,
            },
          ],
          annualRent: Math.floor(r() * 300_000_000),
        });
        expect(p.net.minor).toBe(p.gross.minor - p.totalDeductions.minor);
        expect(p.deductions.every((d) => d.amount.minor >= 0)).toBe(true);
      }
    }
  });
  it("property: PAYE is monotonic in income", () => {
    let prev = -1;
    for (let b = 0; b < 3_000_000; b += 7_919) {
      const t = gh(b).deductions.find((d) => d.code === "PAYE")!.amount.minor;
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });
  it("Nigeria 2026: first ₦800,000 a year is tax-free", () => {
    const r = computePay({
      employeeId: "n",
      jurisdiction: "NG",
      period: "2026-12",
      payDate: "2026-12-23",
      currency: "NGN",
      basic: 6_000_000,
    });
    expect(r.deductions.find((d) => d.code === "PAYE")?.amount.minor).toBe(0);
  });
  it("explains a pay change in plain language", () => {
    const lines = explainChange(gh(400_000), gh(450_000));
    expect(lines[0]).toMatch(/went up/);
    expect(lines.join(" ")).toMatch(/Income tax/);
  });
  it("blocks hiring below the legal minimum age", () => {
    expect(checkWorkingAge("GH", "2012-05-01", "2026-12-16", false).ok).toBe(false);
    expect(checkWorkingAge("GH", "2010-05-01", "2026-12-16", true).ok).toBe(false);
    expect(checkWorkingAge("GH", "2009-05-01", "2026-12-16", false).message).toMatch(/under 18/);
  });
});

describe("Ledger", () => {
  const draft = (key: string, amount: number, date = "2026-12-10"): EntryDraft => ({
    entity: "ACC",
    currency: "GHS",
    date,
    memo: "t",
    source: { type: "T", ref: key },
    actor: { kind: "person", id: "u1", name: "U" },
    preparedBy: "u1",
    ruleVersion: "t@1",
    idempotencyKey: key,
    lines: [
      { account: "1010", debit: amount, credit: 0 },
      { account: "4000", debit: 0, credit: amount },
    ],
  });
  it("rejects unbalanced entries with what, why and how to fix", () => {
    const r = postEntry(emptyLedger(), {
      ...draft("a", 100),
      lines: [
        { account: "1010", debit: 100, credit: 0 },
        { account: "4000", debit: 0, credit: 90 },
      ],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.what).toMatch(/differ by GHS 0.10/);
      expect(r.error.fix).toBeTruthy();
    }
  });
  it("is idempotent: a retried posting returns the original", () => {
    const a = postEntry(emptyLedger(), draft("k", 100));
    if (!a.ok) throw new Error();
    const b = postEntry(a.state, draft("k", 100));
    expect(b.ok && b.duplicate).toBe(true);
    expect(b.ok && b.state.entries.length).toBe(1);
  });
  it("locked periods reject postings; reversals post to the open period", () => {
    let s = emptyLedger();
    const a = postEntry(s, draft("x", 500, "2026-11-10"));
    if (!a.ok) throw new Error();
    s = setPeriod(a.state, "2026-11", "locked");
    expect(postEntry(s, draft("y", 10, "2026-11-12")).ok).toBe(false);
    const rev = reverseEntry(s, a.entry.id, {
      date: "2026-12-01",
      actor: { kind: "person", id: "u2", name: "V" },
      reason: "wrong account",
    });
    expect(rev.ok).toBe(true);
    if (rev.ok) {
      expect(rev.entry.period).toBe("2026-12");
      expect(trialBalance(rev.state.entries).rows.every((r) => r.balance === 0)).toBe(true);
      expect(
        reverseEntry(rev.state, a.entry.id, {
          date: "2026-12-01",
          actor: { kind: "person", id: "u2", name: "V" },
          reason: "again",
        }).ok,
      ).toBe(false);
    }
  });
  it("enforces segregation of duties", () => {
    expect(postEntry(emptyLedger(), { ...draft("s", 1), approvedBy: "u1" }).ok).toBe(false);
  });
  it("property: random balanced postings keep the trial balance balanced", () => {
    const r = gen(4);
    let s = emptyLedger();
    const accts = ["1000", "1010", "1030", "1100", "1200", "2000", "2100", "4000", "5000", "6100"];
    for (let i = 0; i < 400; i++) {
      const n = 2 + Math.floor(r() * 4);
      const amts = Array.from({ length: n - 1 }, () => 1 + Math.floor(r() * 100_000));
      const total = amts.reduce((a, b) => a + b, 0);
      const lines = [
        ...amts.map((x) => ({
          account: accts[Math.floor(r() * accts.length)]!,
          debit: x,
          credit: 0,
        })),
        { account: accts[Math.floor(r() * accts.length)]!, debit: 0, credit: total },
      ];
      const res = postEntry(s, { ...draft(`p${i}`, 1), lines });
      if (res.ok) s = res.state;
    }
    expect(trialBalance(s.entries).balanced).toBe(true);
    expect(balanceSheet(s.entries, "2026-12-31").balanced).toBe(true);
  });
  it("bitemporal: reports reproduce as known at a past moment", () => {
    const a = postEntry(emptyLedger(), { ...draft("t1", 100), postedAt: "2026-12-10T10:00:00Z" });
    if (!a.ok) throw new Error();
    const b = postEntry(a.state, { ...draft("t2", 50), postedAt: "2026-12-11T10:00:00Z" });
    if (!b.ok) throw new Error();
    expect(trialBalance(b.state.entries, { knownAt: "2026-12-10T23:00:00Z" }).debit).toBe(100);
    expect(trialBalance(b.state.entries).debit).toBe(150);
  });
});

describe("Audit anchor", () => {
  it("sha256 matches the standard test vectors", () => {
    expect(sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256("a".repeat(1000))).toBe(
      "41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3",
    );
  });
  it("detects edits, deletions and reordering", () => {
    let c: AuditEvent[] = [];
    for (let i = 0; i < 10; i++)
      c = appendAudit(c, {
        at: `2026-12-16T0${i}:00:00Z`,
        tenant: "t",
        type: "X",
        actor: { kind: "system", id: "s", name: "S" },
        subject: `s${i}`,
        summary: `e${i}`,
        correlationId: `c${i}`,
        payload: { i },
      });
    expect(verifyChain(c).ok).toBe(true);
    const edited = c.map((e, i) => (i === 4 ? { ...e, summary: "tampered" } : e));
    expect(verifyChain(edited)).toMatchObject({ ok: false, brokenAt: 5 });
    expect(verifyChain([...c.slice(0, 3), ...c.slice(4)]).ok).toBe(false);
  });
  it("Merkle proofs verify every leaf against the anchored root", () => {
    const leaves = Array.from({ length: 11 }, (_, i) => sha256(`leaf${i}`));
    const root = merkleRoot(leaves);
    leaves.forEach((l, i) => expect(verifyProof(l, merkleProof(leaves, i), root)).toBe(true));
    expect(verifyProof(sha256("forged"), merkleProof(leaves, 0), root)).toBe(false);
  });
});

describe("Payment engine", () => {
  const amt = fromMajor("250", "GHS");
  it("routes to the healthy provider with the lowest expected cost and says why", () => {
    const r = route(amt, "momo", "GH");
    expect(r.provider).not.toBeNull();
    expect(r.reason).toMatch(/expected cost/);
  });
  it("fails over when a provider is degraded", () => {
    const first = route(amt, "momo", "GH").provider!;
    const r = route(amt, "momo", "GH", [
      { ...first, healthy: false },
      ...route(amt, "momo", "GH")
        .candidates.map((c) => c.provider)
        .filter((p) => p.id !== first.id),
    ]);
    expect(r.provider?.id).not.toBe(first.id);
    expect(r.reason).toMatch(/skipped degraded/);
  });
  it("is idempotent and never re-charges an unknown state", () => {
    const store = new Map<string, Payment>();
    const base = {
      idempotencyKey: "k1",
      amount: amt,
      method: "momo" as const,
      provider: "mtn-gh",
      payer: "024",
      reference: "R1",
      routeReason: "",
      fraud: fraudCheck({
        amount: amt,
        payerHistory: 3,
        velocity1h: 0,
        newDevice: false,
        avgTicket: 30_000,
        nightTime: false,
      }),
      at: "2026-12-16T10:00:00Z",
    };
    const a = createPayment(store, base);
    const b = createPayment(store, base);
    expect(b.duplicate).toBe(true);
    expect(store.size).toBe(1);
    let p = transition(a.payment, "pending", "t", "prompt sent");
    p = transition(p, "unknown", "t", "timeout");
    expect(() => transition(p, "created", "t", "retry")).toThrow(TransitionError);
    expect(resolveUnknown(p, "captured", "t").state).toBe("captured");
  });
  it("blocks payments to unverified changed bank details", () => {
    expect(
      fraudCheck({
        amount: amt,
        payerHistory: 9,
        velocity1h: 0,
        newDevice: false,
        avgTicket: 25_000,
        nightTime: false,
        payeeBankChanged: true,
      }).decision,
    ).not.toBe("allow");
  });
});

describe("Inventory", () => {
  const mv = (id: string, qty: number, at: string, device = "A", unitCost?: number): Movement => ({
    id,
    item: "i",
    location: "L",
    type: qty > 0 ? "receipt" : "issue",
    qty,
    at,
    device,
    deviceSeq: Number(id.slice(1)),
    ref: id,
    ...(unitCost !== undefined ? { unitCost } : {}),
  });
  it("values issues by FIFO layers", () => {
    const r = project([
      mv("m1", 10, "2026-12-01", "A", 100),
      mv("m2", 10, "2026-12-02", "A", 130),
      mv("m3", -15, "2026-12-03"),
    ]);
    expect(r.costs.get("m3")).toBe(10 * 100 + 5 * 130);
    expect(r.positions.get("i@L")?.value).toBe(5 * 130);
  });
  it("offline last-unit conflict: deterministic winner, loser becomes an exception", () => {
    const ms = [
      mv("m1", 1, "2026-12-01T08:00:00Z", "A", 100),
      mv("m3", -1, "2026-12-01T10:00:00Z", "T02"),
      mv("m2", -1, "2026-12-01T10:00:00Z", "T01"),
    ];
    const a = project(ms);
    const b = project([...ms].reverse());
    expect(a.exceptions.map((e) => e.movement.id)).toEqual(["m3"]);
    expect(b.exceptions.map((e) => e.movement.id)).toEqual(["m3"]);
  });
  it("property: quantity is conserved", () => {
    const r = gen(5);
    const ms: Movement[] = [];
    for (let i = 1; i <= 300; i++)
      ms.push(
        mv(
          `m${i}`,
          r() < 0.4 ? Math.ceil(r() * 20) : -Math.ceil(r() * 10),
          `2026-12-${String(1 + (i % 28)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00:00Z`,
          "A",
          100,
        ),
      );
    const p = project(ms);
    const applied = ms
      .filter((m) => !p.exceptions.some((e) => e.movement.id === m.id))
      .reduce((s, m) => s + m.qty, 0);
    expect(p.positions.get("i@L")?.onHand ?? 0).toBe(applied);
    expect(p.positions.get("i@L")?.onHand ?? 0).toBeGreaterThanOrEqual(0);
  });
  it("reorder respects MOQ and pack size and explains itself", () => {
    const r = reorder({
      dailyDemand: [10, 12, 9, 11, 14, 8, 10],
      leadTimeDays: 3,
      leadTimeSdDays: 1,
      serviceLevel: 0.95,
      onHand: 20,
      onOrder: 0,
      moq: 40,
      packSize: 12,
    });
    expect(r.suggestQty % 12).toBe(0);
    expect(r.suggestQty).toBeGreaterThanOrEqual(40);
    expect(r.explain.length).toBeGreaterThan(3);
  });
});

describe("Reconciliation", () => {
  it("matches with reasons, respects one-to-one and leaves unknown lines unmatched", () => {
    const res = reconcile(
      [
        {
          id: "L1",
          account: "1010",
          date: "2026-12-09",
          amount: 48_300,
          narrative: "TRF LABADI REF INV-1",
        },
        { id: "L2", account: "1010", date: "2026-12-10", amount: -900, narrative: "SMS FEES" },
      ],
      [
        {
          id: "INV-1",
          kind: "invoice",
          date: "2026-12-02",
          amount: 48_300,
          party: "Labadi Beach Hotel",
          reference: "INV-1",
        },
      ],
    );
    expect(res[0]?.auto).toBe(true);
    expect(res[0]?.best?.reasons.join(" ")).toMatch(/Reference INV-1/);
    expect(res[1]?.best).toBeUndefined();
  });
});

describe("Statutory calendar", () => {
  it("moves deadlines off weekends and holidays and says why", () => {
    expect(rollForward("GH", "2026-12-26")).toEqual({
      date: "2026-12-28",
      moved: ["Boxing Day", "Sunday"],
    });
    const vat = deadlineFor(
      OBLIGATIONS.find((o) => o.id === "gh.vat")!,
      "2026-11",
    );
    expect(vat.due).toBe("2026-12-31");
    const ssnit = deadlineFor(
      OBLIGATIONS.find((o) => o.id === "gh.ssnit.t1")!,
      "2026-11",
    );
    expect(ssnit.due).toBe("2026-12-14");
  });
});

describe("Demo tenant (seed) integrity", () => {
  const seed = makeSeed();
  it("books balance, nothing unbalanced, chain verifies", () => {
    expect(trialBalance(seed.ledger.entries).balanced).toBe(true);
    expect(balanceSheet(seed.ledger.entries, "2026-12-16").balanced).toBe(true);
    expect(verifyChain(seed.audit).ok).toBe(true);
  });
  it("stock never goes negative and FIFO costs every sale", () => {
    const p = project(seed.movements);
    expect(p.exceptions).toEqual([]);
    for (const pos of p.positions.values()) expect(pos.onHand).toBeGreaterThanOrEqual(0);
  });
  it("cash and bank balances stay positive", () => {
    const tb = trialBalance(seed.ledger.entries);
    for (const code of ["1000", "1010", "1030"])
      expect(tb.rows.find((r) => r.account.code === code)?.balance ?? 0).toBeGreaterThan(0);
  });
});

describe("Store reducer controls", () => {
  it("blocks self-approval and agent execution under the kill switch", () => {
    const s = seedState();
    const self = reduce(s, { type: "decide", id: "AP-1048", decision: "approved", channel: "app" });
    expect(self.result.ok).toBe(false);
    const killed = reduce(s, { type: "kill", on: true }).state;
    expect(
      reduce(killed, { type: "decide", id: "AP-1047", decision: "approved", channel: "app" }).result
        .ok,
    ).toBe(false);
  });
  it("bank-detail change needs callback confirmation", () => {
    const s = seedState();
    expect(
      reduce(s, { type: "decide", id: "AP-1042", decision: "approved", channel: "app" }).result.ok,
    ).toBe(false);
    expect(
      reduce(s, {
        type: "decide",
        id: "AP-1042",
        decision: "approved",
        channel: "app",
        callbackVerified: true,
      }).result.ok,
    ).toBe(true);
  });
  it("posting into the soft-closed November period is refused with guidance", () => {
    const r = reduce(seedState(), {
      type: "cashbook",
      direction: "out",
      account: "6100",
      label: "Rent",
      amount: 1000,
      via: "cash",
      memo: "",
      date: "2026-11-20",
    });
    expect(r.result.ok).toBe(false);
  });
  it("offline actions queue and sync once with no duplicates", () => {
    let s = seedState();
    s = reduce(
      s,
      {
        type: "cashbook",
        direction: "in",
        account: "4000",
        label: "Sales",
        amount: 5000,
        via: "cash",
        memo: "",
        date: "2026-12-16",
      },
      { online: false },
    ).state;
    expect(s.outbox.length).toBe(1);
    s = reduce(s, { type: "sync" }).state;
    expect(s.outbox.length).toBe(0);
    expect(verifyChain(s.audit).ok).toBe(true);
  });
  it("applies a rate exactly", () => expect(applyRate(money(1, "GHS"), pct("50")).minor).toBe(1));
});

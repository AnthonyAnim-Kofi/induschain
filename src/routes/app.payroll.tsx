import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  Eye,
  EyeOff,
  MessageCircle,
  Play,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Volume2,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  AiNote,
  Amount,
  Badge,
  DataTable,
  Drawer,
  Note,
  PageHeader,
  Panel,
  Stat,
  Tabs,
  Term,
  report,
} from "@/components/nexus/kit";
import { speak } from "@/components/nexus/AskBar";
import { fmt, fromMajor, type CurrencyCode } from "@/lib/nexus/money";
import {
  checkWorkingAge,
  computePay,
  explainChange,
  PAYROLL_RULES,
  WORK_AGE,
  type PayResult,
} from "@/lib/nexus/payroll";
import { JURISDICTIONS, type Jurisdiction } from "@/lib/nexus/rules";
import { CUR, EMPLOYEES, PEOPLE, TODAY, type Employee } from "@/lib/nexus/seed";
import { useNexus, type PayRun } from "@/lib/nexus/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/payroll")({
  head: () => ({ meta: [{ title: "HR & Payroll — NEXUS ERP" }] }),
  component: Payroll,
});

type Tab = "run" | "people" | "tools";
const g = (n: number, c: CurrencyCode = CUR) => fmt(n, c);

function Payroll() {
  const { state, dispatch } = useNexus();
  const [tab, setTab] = useState<Tab>("run");
  const [slip, setSlip] = useState<{ emp: Employee; run: PayRun } | null>(null);
  const runs = [...state.payRuns].sort((a, b) => (a.period < b.period ? 1 : -1));
  const dec = runs.find((r) => r.period === "2026-12");
  const nov = runs.find((r) => r.period === "2026-11");
  const current = dec ?? nov!;
  const tot = (r: PayRun, f: (p: PayResult) => number) => r.results.reduce((s, p) => s + f(p), 0);
  const approval = state.approvals.find((a) => a.id === "AP-1044");

  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="HR"
        eyebrow="HR & Payroll · Ghana native, Nigeria native"
        title="HR & Payroll"
        description="Payroll is recalculated every day as changes come in, so month-end is a review. Every deduction shows the law it comes from."
      />
      <Note tone="warning">
        <b>Statutory rules are demonstration content.</b> Rates and bands are set from public
        sources and marked unverified until a Ghanaian and Nigerian payroll professional signs them
        off in the rules registry. Do not file from them yet.
      </Note>
      <Tabs
        label="Payroll views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "run", label: "Pay runs" },
          { id: "people", label: "People", count: EMPLOYEES.length },
          { id: "tools", label: "Calculators & checks" },
        ]}
      />

      {tab === "run" && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Stat
              label={`Gross pay · ${current.period}`}
              value={g(tot(current, (p) => p.gross.minor))}
            />
            <Stat label="Net to employees" value={g(tot(current, (p) => p.net.minor))} />
            <Stat
              label="PAYE to GRA"
              value={g(
                tot(current, (p) => p.deductions.find((d) => d.code === "PAYE")?.amount.minor ?? 0),
              )}
              hint="due 15 Jan"
            />
            <Stat
              label="SSNIT (5.5% + 13%)"
              value={g(
                tot(
                  current,
                  (p) =>
                    (p.deductions.find((d) => d.code === "SSNIT_EE")?.amount.minor ?? 0) +
                    p.employer.reduce((s, e) => s + e.amount.minor, 0),
                ),
              )}
              hint="due 14 Jan"
            />
          </div>

          <Panel
            title="December 2026 pay run"
            subtitle="Preparer → approver → payer must be three different people (HR-D10)"
          >
            <ol className="grid gap-2 sm:grid-cols-4">
              {[
                { label: "Calculate", who: PEOPLE.hr.name, done: !!dec },
                { label: "Review variances", who: PEOPLE.hr.name, done: !!dec },
                {
                  label: "Approve",
                  who: "Emmanuel Asante",
                  done: dec?.status === "approved" || dec?.status === "paid",
                },
                { label: "Release payments", who: PEOPLE.payer.name, done: dec?.status === "paid" },
              ].map((s, i) => (
                <li
                  key={s.label}
                  className={cn(
                    "border p-3 text-sm",
                    s.done ? "border-success/50 bg-success/5" : "border-border",
                  )}
                >
                  <p className="label-mono">Step {i + 1}</p>
                  <p className="font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.who}</p>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              {!dec && (
                <button
                  onClick={() => report(dispatch({ type: "payrunDraft", period: "2026-12" }))}
                  className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
                >
                  <Play className="h-4 w-4" />
                  Calculate December (as Ama, HR)
                </button>
              )}
              {dec?.status === "draft" && approval?.status === "pending" && (
                <Link
                  to="/app/approvals"
                  className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
                >
                  <BadgeCheck className="h-4 w-4" />
                  Review and approve in Approvals
                </Link>
              )}
              {dec?.status === "approved" && (
                <button
                  onClick={() => report(dispatch({ type: "payrunPay", id: dec.id }))}
                  className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
                >
                  <Wallet className="h-4 w-4" />
                  Release payments (as Kofi, payer)
                </button>
              )}
              {dec?.status === "paid" && <Badge tone="success">Paid · payslips sent</Badge>}
            </div>
          </Panel>

          {dec && nov && (
            <Panel
              title="What changed since November"
              subtitle="Continuous payroll flags differences as they are entered (HR-10)"
              bodyClass="p-0 overflow-x-auto"
            >
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    {["Employee", "Nov net", "Dec net", "Change", ""].map((h, i) => (
                      <th
                        key={i}
                        className={cn("label-mono px-3 py-2", i > 0 && i < 4 && "text-right")}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dec.results.map((r) => {
                    const p = nov.results.find((x) => x.employeeId === r.employeeId);
                    const diff = r.net.minor - (p?.net.minor ?? 0);
                    const emp = EMPLOYEES.find((e) => e.id === r.employeeId)!;
                    return (
                      <tr key={r.employeeId} className="border-b border-border/50">
                        <td className="px-3 py-2">
                          {emp.name}
                          <span className="block text-xs text-muted-foreground">{emp.role}</span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Amount minor={p?.net.minor ?? 0} className="text-xs" />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Amount minor={r.net.minor} className="text-xs" />
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2 text-right font-mono text-xs",
                            diff > 0
                              ? "text-warning"
                              : diff < 0
                                ? "text-destructive"
                                : "text-muted-foreground",
                          )}
                        >
                          {diff === 0 ? "—" : `${diff > 0 ? "+" : ""}${g(diff)}`}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {diff !== 0 && p && (
                            <AiNote
                              label="Variance"
                              reason={
                                <ul className="list-disc space-y-1 pl-4">
                                  {explainChange(p, r).map((x) => (
                                    <li key={x}>{x}</li>
                                  ))}
                                </ul>
                              }
                              sources={[`PR-2026-11`, `PR-2026-12`, ...r.ruleVersions]}
                              compact
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
          )}

          <Panel title="Pay runs" bodyClass="p-0">
            <ul className="divide-y divide-border">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r.period}</span>
                    <span className="text-xs text-muted-foreground">
                      Prepared by {r.preparedBy}
                      {r.approvedBy ? ` · approved by ${r.approvedBy}` : ""}
                      {r.paidBy ? ` · paid by ${r.paidBy}` : ""}
                    </span>
                  </span>
                  <Badge
                    tone={
                      r.status === "paid"
                        ? "success"
                        : r.status === "approved"
                          ? "primary"
                          : "warning"
                    }
                  >
                    {r.status}
                  </Badge>
                  <Amount minor={tot(r, (p) => p.net.minor)} className="w-28 text-right text-sm" />
                  <select
                    aria-label={`Open a payslip from ${r.period}`}
                    onChange={(e) => {
                      const emp = EMPLOYEES.find((x) => x.id === e.target.value);
                      if (emp) setSlip({ emp, run: r });
                      e.target.value = "";
                    }}
                    className="h-10 border border-input bg-surface px-2 text-xs"
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Open payslip…
                    </option>
                    {EMPLOYEES.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}

      {tab === "people" && <People onSlip={(emp) => setSlip({ emp, run: current })} />}
      {tab === "tools" && <Tools />}
      {slip && (
        <Payslip
          emp={slip.emp}
          run={slip.run}
          prev={state.payRuns.find(
            (r) =>
              r.period < slip.run.period &&
              r.period === (slip.run.period === "2026-12" ? "2026-11" : "2026-10"),
          )}
          onClose={() => setSlip(null)}
        />
      )}
    </div>
  );
}

function People({ onSlip }: { onSlip: (e: Employee) => void }) {
  const { dispatch } = useNexus();
  const [reveal, setReveal] = useState(false);
  return (
    <Panel
      title="Employees"
      subtitle="Salaries are masked by default; revealing them is logged (IN-24, HR-D09)"
      actions={
        <button
          onClick={() => {
            if (!reveal)
              dispatch({
                type: "logView",
                subject: "compensation",
                summary: "Viewed salaries for 8 employees",
              });
            setReveal(!reveal);
          }}
          className="inline-flex h-9 items-center gap-1.5 border border-border px-2 text-xs hover:border-primary"
        >
          {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {reveal ? "Hide salaries" : "Show salaries"}
        </button>
      }
      bodyClass="p-0 overflow-x-auto"
    >
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="border-b border-border text-left">
            {["Name", "Role · cost centre", "Basic", "Paid to", "Leave left", ""].map((h, i) => (
              <th key={i} className={cn("label-mono px-3 py-2", i === 2 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {EMPLOYEES.map((e) => (
            <tr key={e.id} className="border-b border-border/50">
              <td className="px-3 py-2">
                <span className="font-medium">{e.name}</span>
                <span className="block font-mono text-[0.65rem] text-muted-foreground">
                  {e.id} · since {e.startDate}
                </span>
              </td>
              <td className="px-3 py-2 text-xs">
                {e.role}
                <span className="block text-muted-foreground">
                  {e.dept} · {e.costCentre}
                </span>
              </td>
              <td className="px-3 py-2 text-right font-mono text-xs">
                {reveal ? g(e.basic) : "•••••"}
              </td>
              <td className="px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1">
                  {e.payChannel === "momo" ? (
                    <Smartphone className="h-3 w-3" />
                  ) : (
                    <Wallet className="h-3 w-3" />
                  )}
                  {e.payTo}
                </span>
              </td>
              <td className="px-3 py-2 font-mono text-xs">{e.leave} days</td>
              <td className="px-3 py-2 text-right">
                <button
                  onClick={() => onSlip(e)}
                  className="h-9 border border-border px-2 text-xs hover:border-primary"
                >
                  Payslip
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Payslip({
  emp,
  run,
  prev,
  onClose,
}: {
  emp: Employee;
  run: PayRun;
  prev?: PayRun | undefined;
  onClose: () => void;
}) {
  const r = run.results.find((x) => x.employeeId === emp.id)!;
  const p = prev?.results.find((x) => x.employeeId === emp.id);
  const why = p ? explainChange(p, r) : [];
  const L = ({
    label,
    amount,
    legal,
    explain,
  }: {
    label: string;
    amount: number;
    legal?: string | undefined;
    explain?: string;
  }) => (
    <div className="flex items-start justify-between gap-3 border-b border-border/50 py-2 text-sm">
      <span className="min-w-0">
        {explain ? (
          <Term
            explain={
              <>
                {explain}
                {legal && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Legal basis: {legal}
                  </span>
                )}
              </>
            }
          >
            {label}
          </Term>
        ) : (
          label
        )}
      </span>
      <Amount minor={amount} className="shrink-0" />
    </div>
  );
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Payslip · ${emp.name}`}
      description={`${run.period} · ${emp.role} · paid to ${emp.payTo}`}
      wide
    >
      <div className="space-y-4">
        <div className="flex items-end justify-between border border-primary/40 bg-primary/5 p-4">
          <div>
            <p className="label-mono">Take-home pay</p>
            <p className="font-mono text-3xl font-bold text-primary">{g(r.net.minor)}</p>
          </div>
          <button
            onClick={() =>
              speak(
                `${emp.name}, your take-home pay for ${run.period} is ${(r.net.minor / 100).toFixed(2)} cedis. ${why.join(" ")}`,
              )
            }
            className="grid h-11 w-11 place-items-center border border-border hover:border-primary"
            aria-label="Read payslip aloud"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>
        {why.length > 0 && (
          <Panel title="Why your pay changed" subtitle="Explain-my-pay (HR-15)">
            <ul className="space-y-1 text-sm">
              {why.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          </Panel>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Earnings">
            {r.earnings.map((e) => (
              <L key={e.code} label={e.label} amount={e.amount.minor} explain={e.explain} />
            ))}
            <div className="flex justify-between pt-2 font-semibold">
              <span>Gross</span>
              <Amount minor={r.gross.minor} />
            </div>
          </Panel>
          <Panel title="Deductions">
            {r.deductions.map((d) => (
              <L
                key={d.code}
                label={d.label}
                amount={d.amount.minor}
                legal={d.legalRef}
                explain={d.explain}
              />
            ))}
            <div className="flex justify-between pt-2 font-semibold">
              <span>Total deductions</span>
              <Amount minor={r.totalDeductions.minor} />
            </div>
          </Panel>
        </div>
        <Panel title="Paid by your employer on top" subtitle="Not taken from your pay">
          {r.employer.map((d) => (
            <L
              key={d.code}
              label={d.label}
              amount={d.amount.minor}
              legal={d.legalRef}
              explain={d.explain}
            />
          ))}
        </Panel>
        <Panel
          title="Calculation trace"
          subtitle={`Rule versions: ${r.ruleVersions.join(", ")}`}
          bodyClass="p-2"
        >
          <DataTable
            columns={["Step", "Detail", "Amount"]}
            align={["left", "left", "right"]}
            rows={r.trace.map((t) => [
              t.step,
              <span className="text-xs text-muted-foreground">{t.detail}</span>,
              t.amount ? <Amount minor={t.amount.minor} className="text-xs" /> : "",
            ])}
          />
        </Panel>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() =>
              report({ ok: true, message: `Payslip link sent to ${emp.name} on WhatsApp.` })
            }
            className="inline-flex h-12 items-center justify-center gap-2 border border-border text-sm hover:border-primary"
          >
            <MessageCircle className="h-4 w-4" />
            Send on WhatsApp
          </button>
          <button
            onClick={() => report({ ok: true, message: `Payslip link sent by SMS.` })}
            className="inline-flex h-12 items-center justify-center gap-2 border border-border text-sm hover:border-primary"
          >
            <Smartphone className="h-4 w-4" />
            Send by SMS
          </button>
        </div>
      </div>
    </Drawer>
  );
}

function Tools() {
  const [j, setJ] = useState<Jurisdiction>("NG");
  const [basic, setBasic] = useState("450000");
  const [rent, setRent] = useState("1800000");
  const cur: CurrencyCode = j === "GH" ? "GHS" : "NGN";
  const res = useMemo(() => {
    try {
      return computePay({
        employeeId: "calc",
        jurisdiction: j,
        period: "2026-12",
        payDate: "2026-12-23",
        currency: cur,
        basic: fromMajor(basic || "0", cur).minor,
        annualRent: j === "NG" ? fromMajor(rent || "0", cur).minor : 0,
      });
    } catch {
      return null;
    }
  }, [j, basic, rent, cur]);
  const [dob, setDob] = useState("2010-03-02");
  const [hazard, setHazard] = useState(false);
  const [country, setCountry] = useState<Jurisdiction>("GH");
  const age = checkWorkingAge(country, dob, TODAY, hazard);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel
        title={
          <span className="flex items-center gap-2">
            <Calculator className="h-4 w-4" />
            Payslip calculator
          </span>
        }
        subtitle="Same engine as the pay run. Multi-country (HR-25)."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            <span className="label-mono">Country</span>
            <select
              value={j}
              onChange={(e) => setJ(e.target.value as Jurisdiction)}
              className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
            >
              <option value="GH">🇬🇭 Ghana</option>
              <option value="NG">🇳🇬 Nigeria</option>
            </select>
          </label>
          <label>
            <span className="label-mono">Monthly basic ({cur})</span>
            <input
              inputMode="decimal"
              value={basic}
              onChange={(e) => setBasic(e.target.value)}
              className="mt-1 h-11 w-full border border-input bg-surface px-2 font-mono"
            />
          </label>
          {j === "NG" && (
            <label>
              <span className="label-mono">
                <Term explain="Nigeria Tax Act 2025: 20% of annual rent paid, capped at ₦500,000, is deductible. It replaced the consolidated relief allowance.">
                  Annual rent
                </Term>{" "}
                (NGN)
              </span>
              <input
                inputMode="decimal"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
                className="mt-1 h-11 w-full border border-input bg-surface px-2 font-mono"
              />
            </label>
          )}
        </div>
        {res ? (
          <div className="mt-4 space-y-1 text-sm">
            {res.deductions.map((d) => (
              <div key={d.code} className="flex justify-between border-b border-border/50 py-1.5">
                <span>{d.label}</span>
                <span className="font-mono">{g(d.amount.minor, cur)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 text-base font-semibold">
              <span>Net pay</span>
              <span className="font-mono text-primary">{g(res.net.minor, cur)}</span>
            </div>
            <p className="pt-1 text-xs text-muted-foreground">
              Rules: {res.ruleVersions.join(", ")}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-destructive">Enter a valid amount.</p>
        )}
      </Panel>
      <Panel
        title={
          <span className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" />
            Hiring check: minimum working age
          </span>
        }
        subtitle="Enforced on every new hire (HR-21, IN-23)"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            <span className="label-mono">Country</span>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value as Jurisdiction)}
              className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
            >
              {(Object.keys(WORK_AGE) as Jurisdiction[]).map((c) => (
                <option key={c} value={c}>
                  {JURISDICTIONS[c].flag} {JURISDICTIONS[c].name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label-mono">Date of birth</span>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="mt-1 h-11 w-full border border-input bg-surface px-2 text-sm"
            />
          </label>
          <label className="flex items-end gap-2 pb-3 text-sm">
            <input
              type="checkbox"
              checked={hazard}
              onChange={(e) => setHazard(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-primary)]"
            />
            Hazardous work
          </label>
        </div>
        <div
          className={cn(
            "mt-4 flex gap-2 border p-3 text-sm",
            !age.ok
              ? "border-destructive bg-destructive/10"
              : age.message
                ? "border-warning bg-warning/10"
                : "border-success bg-success/10",
          )}
        >
          {!age.ok ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          )}
          <span>{age.message || `Age ${age.age}: no restrictions.`}</span>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Name fields accept single names, several names and non-Latin scripts. No gender field is
          asked unless a statutory form requires it (IN-16).
        </p>
      </Panel>
      <Panel
        title="Rules in force"
        subtitle="From the rules registry"
        className="xl:col-span-2"
        bodyClass="p-2 overflow-x-auto"
      >
        <DataTable
          columns={["Rule", "Version", "In effect from", "Legal reference", "Status"]}
          rows={PAYROLL_RULES.map((r) => [
            r.title,
            <span className="font-mono text-xs">{r.version}</span>,
            r.effectiveFrom,
            <span className="text-xs text-muted-foreground">{r.legalRef}</span>,
            <Badge tone={r.verified ? "success" : "warning"}>
              {r.verified ? "verified" : "awaiting sign-off"}
            </Badge>,
          ])}
        />
      </Panel>
    </div>
  );
}

# INDUSCHAIN · NEXUS ERP

AI-native, blockchain-verified ERP for African and emerging-market businesses, built to the
three NEXUS specifications in this repository:

- *Inclusive Requirements, Developer Architecture & Testing Specification* (IN-, D- IDs)
- *Wave 1 Module Specifications: Core Modules, POS and Add-ons* (AC, PF, IN, HR, CR, BI, PS, CH, DI, TR, CL, EX, MD, PT)
- *Wave 2 and Wave 3 Module Specifications* (SC … EF)

This project is connected to [Lovable](https://lovable.dev/projects/d805edfa-b5e0-480d-9b71-a84dabf6029f).
Commits pushed to `main` sync back to the Lovable editor.

## Running it

```sh
npm i
npm run dev      # app on http://localhost:5173 (sign in → choose a workspace → /app)
npm test         # 64 tests: engine invariants, every workspace, key journeys
npm run build
```

Go straight to the workspace at `/app`. The demo tenant is **JaeLux Ghana Ltd**, a mini-mart in
Osu, Accra, trading 1 Oct – 15 Dec 2026 (today is 16 Dec 2026). Every figure is produced by the real
engines below, so the books balance, stock reconciles and the audit chain verifies. Changes are
saved on the device; **Display & access → Reset demo data** restores the start state.

## What is built

### Engines (`src/lib/nexus`): pure, tested, no UI

| File | What it does | Spec |
| --- | --- | --- |
| `money.ts` | Integer minor units only, BigInt rounding modes, largest-remainder allocation, locked-rate FX | §3.1 Money, AC-D05, PF-D11 |
| `rules.ts` | Rules registry with effective dates, legal references and traces; Ghana VAT (2023 cascading levies and the 2026 reform), Nigeria, Kenya, South Africa; Ghana WHT | D-13, AC-14 |
| `payroll.ts` | Ghana PAYE + SSNIT, Nigeria Tax Act 2025 PIT + pension + NHF; calculation trace per element; explain-my-pay; minimum working age | HR-D02/D03, HR-09, HR-15, HR-21 |
| `ledger.ts` | Double-entry, immutable entries, reversals only, idempotency keys, open / soft-closed / locked periods, SoD, bitemporal reporting, IFRS-mapped Ghana chart, posting rules, cash-book mode | D-07/D-08, AC-D02…D06, AC-26 |
| `audit.ts` | SHA-256 hash chain, tamper detection, Merkle roots and inclusion proofs for chain anchoring | D-24, D-28, AC-D15 |
| `payments.ts` | Explicit payment state machine, unknown-state resolution, routing by expected cost with failover, fraud decision with reasons | PF-D02…D05, PF-10, PF-21 |
| `inventory.ts` | Stock as a projection of movements, FIFO layers, deterministic offline conflict ordering, reorder from lead time and service level | IN-D02…D07 |
| `reconcile.ts` | Exact, fuzzy and learned matching with confidence and reasons | AC-D09, TR-07 |
| `promotions.ts` | Deterministic promotion stacking with a trace | PS-D04 |
| `calendar.ts` | Statutory deadlines with weekend and public-holiday roll-forward (GH, NG) | CH-01, CH-D02, IN-18 |
| `selectors.ts` / `ask.ts` | Governed metric definitions; ask-anything that answers only from tenant data, cites sources and refuses otherwise | BI-D01, BI-D03/D04 |
| `modules.ts` | All 40 units with wave, squad, schedule, events, dependencies; cross-module event contracts | Wave 1 §1, §18; Waves 2/3 §1, §30 |
| `store.tsx` | One reducer: every action is a named business event appended to the audit chain; device persistence; offline outbox with ordered, duplicate-free sync | D-08, D-22, IN-10 |

### Live workspaces (`src/routes/app.*.tsx`)

Home (role dashboards, ranked “needs you now”, daily briefing) · Approvals (CA) · AI command centre (AD: autonomy levels, value limits, kill switch, reversible agent log) · Accounting (AC) · Treasury & payments (TR, PF) · Compliance hub (CH) · Point of sale (PS, offline) · Inventory (IN) · HR & Payroll (HR) · Documents (DI) · Audit & trust (RA + audit anchor) · All 40 modules with roadmap. The 29 units without a live workspace open a specification workspace (`/app/m/<ID>`) with capabilities, events, dependencies, acceptance measures and build plan.

### Inclusion built in

WCAG-minded component kit (`src/components/nexus/kit.tsx`), keyboard tabs, skip link, 44 px targets,
text scaling to 200 %, high-contrast and reduced-motion modes, data saver, icon-and-label mobile bar,
picture-led POS and stock counting, voice input and read-aloud, plain-language errors (what / why / fix),
confirmations with consequences, one-tap jargon help, every automated output labelled with confidence
and sources and challengeable, idle-session warning, English and French shell strings.

## Honest limits of this build

- **Statutory rules are demonstration content.** Rates come from public sources and are marked
  “awaiting sign-off” everywhere they appear. Spec §9.1 requires a local tax/payroll professional to
  approve each rule before anything is filed.
- **No backend yet.** The workspace runs on the device store (the spec's offline client). Services,
  the event backbone, the database (managed in Lovable), authority/bank/MoMo adapters and the chain
  anchor transaction are the next build steps; the engines here are written to move server-side unchanged.
- **Agents and ask-anything are rule-based here** and call no AI model; outputs say so. Production model
  calls go through the LLM gateway (D-17).

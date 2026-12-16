/**
 * Render every live workspace and drive the key journeys through the real UI:
 * a POS cash sale (Start trading journey), an approval that posts to the ledger,
 * and ask-anything grounding/refusal (BI-D04).
 */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { NexusProvider, useNexus } from "@/lib/nexus/store";
import { Route as Home } from "@/routes/app.index";
import { Route as Pos } from "@/routes/app.pos";
import { Route as Approvals } from "@/routes/app.approvals";
import { Route as Accounting } from "@/routes/app.accounting";
import { Route as Payroll } from "@/routes/app.payroll";
import { Route as Inventory } from "@/routes/app.inventory";
import { Route as Treasury } from "@/routes/app.treasury";
import { Route as Compliance } from "@/routes/app.compliance";
import { Route as Documents } from "@/routes/app.documents";
import { Route as Agents } from "@/routes/app.agents";
import { Route as Audit } from "@/routes/app.audit";
import { Route as Modules } from "@/routes/app.modules";
import { ask } from "@/lib/nexus/ask";
import { seedState } from "@/lib/nexus/store";

beforeAll(() => {
  class RO { observe() {} unobserve() {} disconnect() {} }
  (globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;
  localStorage.clear();
});
afterEach(() => { cleanup(); localStorage.clear(); });

let latest: ReturnType<typeof useNexus> | null = null;
function Spy() { latest = useNexus(); return null; }

async function mount(route: { options: { component?: unknown } }) {
  const C = route.options.component as ComponentType;
  const root = createRootRoute({ component: () => <NexusProvider><Spy /><C /></NexusProvider> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  await act(async () => { render(<RouterProvider router={router} />); });
  await screen.findAllByRole("heading");
}

describe("Every live workspace renders", () => {
  const cases: [string, { options: { component?: unknown } }, RegExp][] = [
    ["Home", Home, /Good morning, Emmanuel/],
    ["POS", Pos, /Point of sale/],
    ["Approvals", Approvals, /^Approvals$/],
    ["Accounting", Accounting, /^Accounting$/],
    ["Payroll", Payroll, /^HR & Payroll$/],
    ["Inventory", Inventory, /^Inventory$/],
    ["Treasury", Treasury, /Treasury & payments/],
    ["Compliance", Compliance, /Compliance hub/],
    ["Documents", Documents, /^Documents$/],
    ["Agents", Agents, /AI command centre/],
    ["Audit", Audit, /Audit & trust/],
    ["Modules", Modules, /All 40 modules/],
  ];
  for (const [name, route, heading] of cases) {
    it(name, async () => {
      await mount(route);
      expect(screen.getAllByRole("heading").some((h) => heading.test(h.textContent ?? ""))).toBe(true);
    });
  }
});

describe("Journeys through the UI", () => {
  it("POS: picture key → cash tender → receipt, posts sale and stock movement", async () => {
    await mount(Pos);
    const before = latest!.state.movements.length;
    fireEvent.click(screen.getByRole("button", { name: /Royal Aroma rice 5 kg, GH₵165.00/ }));
    fireEvent.click(screen.getByRole("button", { name: /One more Royal Aroma/ }));
    expect(screen.getAllByText("GH₵330.00").length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("button", { name: /^Cash$/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Complete sale/ }));
    expect(await screen.findByText(/Sale complete/)).toBeInTheDocument();
    expect(screen.getByText(/VAT INVOICE \/ RECEIPT/)).toBeInTheDocument();
    expect(latest!.state.receipts).toHaveLength(1);
    expect(latest!.state.receipts[0]!.tax.gross.minor).toBe(33_000);
    expect(latest!.state.movements.length).toBe(before + 1);
  });

  it("Approvals: approving an expense posts a balanced entry and records the decision", async () => {
    await mount(Approvals);
    const entries = latest!.state.ledger.entries.length;
    fireEvent.click(screen.getByRole("button", { name: /Expense claim · fuel, Yaw Darko/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Approve$/ }));
    await waitFor(() => expect(latest!.state.approvals.find((a) => a.id === "AP-1045")?.status).toBe("approved"));
    expect(latest!.state.ledger.entries.length).toBe(entries + 1);
    expect(latest!.state.audit.at(-1)?.type).toBe("ApprovalGranted");
  });

  it("Approvals: own request cannot be approved", async () => {
    await mount(Approvals);
    fireEvent.click(screen.getByRole("button", { name: /Write-off · damaged stock/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/You raised this request/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^Approve$/ })).toBeDisabled();
  });

  it("Ask-anything answers with sources, and refuses what it cannot ground", () => {
    const s = seedState();
    const a = ask("What is our VAT payable this month?", s);
    expect(a.ok && a.sources.length > 0 && a.definition.length > 0).toBe(true);
    const r = ask("Who will win the election?", s);
    expect(r.ok).toBe(false);
  });
});

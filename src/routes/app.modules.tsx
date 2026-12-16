import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, WifiOff, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, ChartFrame, PageHeader, Panel, Tabs } from "@/components/nexus/kit";
import { FOUNDATIONS, GROUPS, MODULES, moduleHref } from "@/lib/nexus/modules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/modules")({
  head: () => ({ meta: [{ title: "All 40 modules — NEXUS ERP" }] }),
  component: Modules,
});

type View = "catalogue" | "roadmap" | "foundations";

function Modules() {
  const [view, setView] = useState<View>("catalogue");
  const [wave, setWave] = useState<0 | 1 | 2 | 3>(0);
  const [group, setGroup] = useState<string>("All");
  const list = useMemo(
    () =>
      MODULES.filter(
        (m) => (wave === 0 || m.wave === wave) && (group === "All" || m.group === group),
      ),
    [wave, group],
  );
  const live = MODULES.filter((m) => m.screen).length;
  return (
    <div className="space-y-5">
      <PageHeader
        moduleId="40"
        eyebrow="Platform map · Waves 1–3"
        title="All 40 modules"
        description={`Every unit specified across the three waves: 23 modules and 17 add-ons on 17 shared foundations. ${live} have a live workspace here; the rest open their specification workspace with requirements, events and acceptance measures.`}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([1, 2, 3] as const).map((w) => (
          <button
            key={w}
            onClick={() => {
              setWave(wave === w ? 0 : w);
              setView("catalogue");
            }}
            aria-pressed={wave === w}
            className={cn(
              "border p-3 text-left",
              wave === w
                ? "border-primary bg-primary/10"
                : "border-border bg-card hover:border-primary/60",
            )}
          >
            <p className="label-mono">Wave {w}</p>
            <p className="mt-1 font-mono text-2xl font-bold">
              {MODULES.filter((m) => m.wave === w).length}
            </p>
            <p className="text-xs text-muted-foreground">
              {w === 1
                ? "Core, POS, P1 add-ons"
                : w === 2
                  ? "Operations & revenue"
                  : "Platform & intelligence"}
            </p>
          </button>
        ))}
        <div className="border border-border bg-card p-3">
          <p className="label-mono">Live here</p>
          <p className="mt-1 font-mono text-2xl font-bold text-primary">{live}</p>
          <p className="text-xs text-muted-foreground">workspaces with real engines</p>
        </div>
      </div>
      <Tabs
        label="Module views"
        value={view}
        onChange={setView}
        tabs={[
          { id: "catalogue", label: "Catalogue", count: list.length },
          { id: "roadmap", label: "Build roadmap" },
          { id: "foundations", label: "Foundations", count: FOUNDATIONS.length },
        ]}
      />
      {view === "catalogue" && (
        <>
          <div role="group" aria-label="Filter by group" className="flex flex-wrap gap-1">
            {["All", ...GROUPS].map((gname) => (
              <button
                key={gname}
                onClick={() => setGroup(gname)}
                aria-pressed={group === gname}
                className={cn(
                  "h-9 border px-3 text-xs",
                  group === gname
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border hover:border-primary",
                )}
              >
                {gname}
              </button>
            ))}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((m) => (
              <li key={m.id}>
                <Link
                  to={moduleHref(m).to as never}
                  params={moduleHref(m).params as never}
                  className="group flex h-full flex-col border border-border bg-card p-4 transition-colors hover:border-primary"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center border",
                        m.screen
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      <m.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{m.name}</span>
                      <span className="font-mono text-[0.65rem] text-muted-foreground">
                        {m.id} · #{m.n} · {m.squad}
                      </span>
                    </span>
                  </div>
                  <p className="mt-3 flex-1 text-sm text-muted-foreground">{m.tagline}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge tone={m.wave === 1 ? "primary" : m.wave === 2 ? "warning" : "violet"}>
                      Wave {m.wave}
                    </Badge>
                    <Badge tone="muted">{m.kind}</Badge>
                    {m.offline && (
                      <Badge tone="muted">
                        <WifiOff className="mr-1 h-3 w-3" />
                        offline
                      </Badge>
                    )}
                    {m.pulledForward && <Badge tone="muted">pulled forward</Badge>}
                    <span className="ml-auto inline-flex items-center gap-1 text-xs text-primary">
                      {m.screen ? (
                        <>
                          <Zap className="h-3 w-3" />
                          Live
                        </>
                      ) : (
                        "Spec"
                      )}
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {view === "roadmap" && <Roadmap />}
      {view === "foundations" && (
        <Panel
          title="Shared foundations"
          subtitle="Built once, used by many units. No module carries its own copy of tax, identity, documents or offline sync."
        >
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {FOUNDATIONS.map((f) => (
              <li key={f.name} className="flex items-center gap-3 border border-border p-3">
                <f.icon className="h-5 w-5 text-primary" aria-hidden />
                <span className="flex-1 text-sm">{f.name}</span>
                <Badge tone={f.wave === 1 ? "primary" : "warning"}>W{f.wave}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function Roadmap() {
  const sorted = [...MODULES].sort(
    (a, b) => a.schedule.start - b.schedule.start || a.schedule.ga - b.schedule.ga,
  );
  const MAX = 44;
  const pct = (m: number) => `${(m / MAX) * 100}%`;
  return (
    <ChartFrame
      title="Build schedule · months from first commit"
      summary="Master Data starts in month 2; the Wave 1 core is beta-ready by month 15–24. Wave 2 reaches general availability between months 24 and 36; Wave 3 closes at month 44 after regional and partner approvals."
      table={{
        columns: ["Unit", "Build starts", "Internal alpha", "Beta / GA"],
        rows: sorted.map((m) => [
          `${m.id} · ${m.name}`,
          m.schedule.start,
          m.schedule.alpha,
          m.schedule.ga,
        ]),
      }}
    >
      <div className="overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="relative ml-44 h-6 border-b border-border">
            {[0, 6, 12, 18, 24, 30, 36, 42].map((mo) => (
              <span
                key={mo}
                className="absolute -translate-x-1/2 font-mono text-[0.6rem] text-muted-foreground"
                style={{ left: pct(mo) }}
              >
                M{mo}
              </span>
            ))}
          </div>
          <ul className="space-y-1 py-2">
            {sorted.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <Link
                  to={moduleHref(m).to as never}
                  params={moduleHref(m).params as never}
                  className="w-42 shrink-0 truncate text-xs hover:text-primary"
                  style={{ width: "10.5rem" }}
                >
                  <span className="font-mono text-muted-foreground">{m.id}</span> {m.short}
                </Link>
                <div className="relative h-4 flex-1">
                  <span
                    className="absolute h-full bg-secondary"
                    style={{
                      left: pct(m.schedule.start),
                      width: pct(m.schedule.alpha - m.schedule.start),
                    }}
                    title={`Build M${m.schedule.start}–M${m.schedule.alpha}`}
                  />
                  <span
                    className={cn(
                      "absolute h-full",
                      m.wave === 1
                        ? "bg-primary/70"
                        : m.wave === 2
                          ? "bg-warning/70"
                          : "bg-violet/70",
                    )}
                    style={{
                      left: pct(m.schedule.alpha),
                      width: pct(m.schedule.ga - m.schedule.alpha),
                    }}
                    title={`Alpha M${m.schedule.alpha} → ${m.wave === 1 ? "beta" : "GA"} M${m.schedule.ga}`}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="ml-44 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>
              <span className="mr-1 inline-block h-2 w-4 bg-secondary" />
              build to alpha
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-4 bg-primary/70" />
              Wave 1 alpha → beta
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-4 bg-warning/70" />
              Wave 2 alpha → GA
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-4 bg-violet/70" />
              Wave 3 alpha → GA
            </span>
          </p>
        </div>
      </div>
    </ChartFrame>
  );
}

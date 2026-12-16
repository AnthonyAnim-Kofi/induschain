import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  GitBranch,
  Radio,
  Target,
  Trophy,
  Users,
  WifiOff,
} from "lucide-react";
import { Badge, Note, PageHeader, Panel } from "@/components/nexus/kit";
import { EVENT_CONTRACTS, MODULE, MODULES, moduleHref } from "@/lib/nexus/modules";

export const Route = createFileRoute("/app/m/$moduleId")({
  loader: ({ params }) => {
    const m = MODULE.get(params.moduleId.toUpperCase());
    if (!m) throw notFound();
    return { id: m.id };
  },
  head: ({ params }) => ({
    meta: [{ title: `${MODULE.get(params.moduleId.toUpperCase())?.name ?? "Module"} — NEXUS ERP` }],
  }),
  component: ModuleSpec,
  notFoundComponent: () => (
    <div className="p-8 text-center">
      <p className="text-lg font-semibold">That module does not exist.</p>
      <Link to="/app/modules" className="text-primary underline">
        See all 40 modules
      </Link>
    </div>
  ),
});

function ModuleSpec() {
  const { id } = Route.useLoaderData();
  const m = MODULE.get(id)!;
  const produces = EVENT_CONTRACTS.filter((e) => e.producer.includes(m.id));
  const consumes = EVENT_CONTRACTS.filter(
    (e) => e.consumers.includes(m.id) || (e.consumers.includes("*") && !e.producer.includes(m.id)),
  );
  const dependents = MODULES.filter((x) => x.dependsOn.includes(m.id));
  return (
    <div className="space-y-5">
      <Link
        to="/app/modules"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        All 40 modules
      </Link>
      <PageHeader
        moduleId={m.id}
        eyebrow={`Wave ${m.wave} ${m.kind} · #${m.n} · ${m.squad} squad`}
        title={m.name}
        description={m.tagline}
        actions={
          m.screen && (
            <Link
              to={m.screen as never}
              className="inline-flex h-11 items-center gap-2 bg-primary px-4 font-mono text-xs font-semibold uppercase tracking-widest text-primary-foreground"
            >
              Open live workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          )
        }
      />
      {!m.screen && (
        <Note>
          This unit is specified and scheduled. Its live workspace arrives with its build (alpha in
          month {m.schedule.alpha}). Until then, this page is its contract: what it must do, the
          events it exchanges, and how it will be accepted.
        </Note>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge tone={m.wave === 1 ? "primary" : m.wave === 2 ? "warning" : "violet"}>
          Wave {m.wave}
        </Badge>
        <Badge tone="muted">{m.group}</Badge>
        {m.offline && (
          <Badge tone="muted">
            <WifiOff className="mr-1 h-3 w-3" />
            Offline-capable
          </Badge>
        )}
        {m.core && <Badge tone="success">Core · always on</Badge>}
        {m.pulledForward && <Badge tone="muted">Pulled forward from Wave 2</Badge>}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Trophy className="h-4 w-4" />
              Why it beats SAP and Dynamics 365
            </span>
          }
          className="xl:col-span-2"
        >
          <p className="text-sm">{m.beats}</p>
        </Panel>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4" />
              Build plan
            </span>
          }
        >
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Build starts</dt>
            <dd className="font-mono">Month {m.schedule.start}</dd>
            <dt className="text-muted-foreground">Internal alpha</dt>
            <dd className="font-mono">Month {m.schedule.alpha}</dd>
            <dt className="text-muted-foreground">
              {m.wave === 1 ? "Beta-ready" : "General availability"}
            </dt>
            <dd className="font-mono">Month {m.schedule.ga}</dd>
            <dt className="text-muted-foreground">
              <Users className="mr-1 inline h-3 w-3" />
              Owner
            </dt>
            <dd>{m.squad}</dd>
          </dl>
        </Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              Headline capabilities
            </span>
          }
        >
          <ul className="space-y-2 text-sm">
            {m.capabilities.map((c) => (
              <li key={c} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 bg-primary" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Target className="h-4 w-4" />
              Acceptance measures
            </span>
          }
          subtitle="The unit ships only when these hold on pilot data"
        >
          <ul className="space-y-2 text-sm">
            {m.acceptance.map((c) => (
              <li key={c} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel
        title={
          <span className="flex items-center gap-2">
            <Radio className="h-4 w-4" />
            Events
          </span>
        }
        subtitle="Units cooperate only through published events and versioned APIs. Every event carries tenant, entity, actor, correlation and rule version."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="label-mono mb-2">Publishes</p>
            <ul className="flex flex-wrap gap-1.5">
              {m.events.map((e) => (
                <li
                  key={e}
                  className="border border-primary/40 px-2 py-1 font-mono text-xs text-primary"
                >
                  {e}
                </li>
              ))}
            </ul>
            {produces.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                {produces.map((e) => (
                  <li key={e.event}>
                    <span className="font-mono text-foreground">{e.event}</span> →{" "}
                    {e.consumers.map((c) => (c === "*" ? "all units" : c)).join(", ")}: {e.triggers}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="label-mono mb-2">Listens to</p>
            {consumes.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No cross-module subscriptions listed in the specification.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {consumes.map((e) => (
                  <li key={e.event}>
                    <span className="font-mono text-foreground">{e.event}</span> from{" "}
                    {e.producer.join(", ")}: {e.triggers}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Panel>
      <Panel
        title={
          <span className="flex items-center gap-2">
            <GitBranch className="h-4 w-4" />
            Dependencies
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <p className="label-mono mb-2">Builds on</p>
            {m.dependsOn.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {m.dependsOn.map((d) => {
                  const x = MODULE.get(d);
                  return x ? (
                    <li key={d}>
                      <Link
                        to={moduleHref(x).to as never}
                        params={moduleHref(x).params as never}
                        className="inline-flex h-9 items-center gap-1.5 border border-border px-2 hover:border-primary"
                      >
                        <x.icon className="h-3.5 w-3.5" />
                        {x.short}
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground">Foundations only.</p>
            )}
          </div>
          <div>
            <p className="label-mono mb-2">Needed by</p>
            {dependents.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {dependents.map((x) => (
                  <li key={x.id}>
                    <Link
                      to={moduleHref(x).to as never}
                      params={moduleHref(x).params as never}
                      className="inline-flex h-9 items-center gap-1.5 border border-border px-2 hover:border-primary"
                    >
                      <x.icon className="h-3.5 w-3.5" />
                      {x.short}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No other unit depends on it directly.</p>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CirclePlay,
  Droplets,
  FlaskConical,
  Gauge,
  RefreshCw,
  RotateCcw,
  Timer,
  TriangleAlert,
  Waves,
  Zap,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  EmptyState,
  ErrorPanel,
  InlineFeedback,
  LoadingPanel,
  PageHeader,
} from "@/components/shared/ui";
import { errorMessage, useApi } from "@/hooks/use-api";
import {
  createSimulation,
  resetSimulations,
  runSimulation,
} from "@/lib/api-client";
import { scenarioTypeLabel, statusTone } from "@/lib/status";
import {
  formatDateTime,
  formatNumber,
  formatPct,
  formatVolume,
} from "@/lib/utils";
import type {
  NetworkResponse,
  ScenarioRow,
  ScenarioType,
  SimulationsResponse,
} from "@/types/api";

const SCENARIO_OPTIONS: {
  value: ScenarioType;
  title: string;
  description: string;
  icon: typeof Droplets;
}[] = [
  {
    value: "pipeline_leak",
    title: "Pipeline leak",
    description: "Reduce a pipeline's capacity and model leak loss over time.",
    icon: Droplets,
  },
  {
    value: "pump_failure",
    title: "Pump failure",
    description: "Remove a pump from service. The optimizer may start the standby pump.",
    icon: Zap,
  },
  {
    value: "water_shortage",
    title: "Water shortage",
    description: "Cut available source supply at the treatment plant.",
    icon: Waves,
  },
  {
    value: "demand_surge",
    title: "Demand surge",
    description: "Increase one zone's daily demand by a chosen percentage.",
    icon: Gauge,
  },
];

function buildSuggestedName(
  type: ScenarioType,
  target: string,
  network: NetworkResponse | null,
): string {
  if (type === "pipeline_leak") {
    const pipe = network?.pipelines.find((item) => item.id === target);
    return pipe ? `Leak on ${pipe.name} (${pipe.id})` : "Pipeline leak scenario";
  }
  if (type === "pump_failure") {
    const pump = network?.nodes.find((node) => node.id === target);
    return pump ? `Failure of ${pump.name} (${pump.id})` : "Pump failure scenario";
  }
  if (type === "demand_surge") {
    const zone = network?.nodes.find((node) => node.id === target);
    return zone ? `Demand surge · ${zone.name}` : "Demand surge scenario";
  }
  return "Source water shortage scenario";
}

export function SimulationWorkbench() {
  const router = useRouter();
  const network = useApi<NetworkResponse>("/network");
  const list = useApi<SimulationsResponse>("/simulations", { refreshMs: 15000 });

  const [type, setType] = useState<ScenarioType>("pipeline_leak");
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const [severityPct, setSeverityPct] = useState(65);
  const [duration, setDuration] = useState(12);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "crit" | "info"; text: string } | null>(null);

  const pipelines = useMemo(() => network.data?.pipelines ?? [], [network.data]);
  const pumps = useMemo(
    () => (network.data?.nodes ?? []).filter((node) => node.node_type === "pump"),
    [network.data],
  );
  const zones = useMemo(
    () => (network.data?.nodes ?? []).filter((node) => node.node_type === "zone"),
    [network.data],
  );

  const validTargetIds = useMemo(() => {
    if (type === "pipeline_leak") return pipelines.map((pipe) => pipe.id);
    if (type === "pump_failure") return pumps.map((pump) => pump.id);
    if (type === "demand_surge") return zones.map((zone) => zone.id);
    return [];
  }, [type, pipelines, pumps, zones]);
  const effectiveTarget = validTargetIds.includes(target)
    ? target
    : (validTargetIds[0] ?? "");

  const suggestedName = buildSuggestedName(type, effectiveTarget, network.data);
  const needsTarget = type !== "water_shortage";
  const usesSeverity = type !== "pump_failure";
  const selectedOption = SCENARIO_OPTIONS.find((option) => option.value === type)!;

  const targetDetail = useMemo(() => {
    if (type === "pipeline_leak") {
      const pipe = pipelines.find((item) => item.id === effectiveTarget);
      if (!pipe) return null;
      return `${pipe.source_node_id} → ${pipe.target_node_id} · capacity ${formatNumber(pipe.capacity_m3_day)} m³/day · ${formatNumber(pipe.length_km, 1)} km · condition ${formatNumber(pipe.condition, 2)}`;
    }
    if (type === "pump_failure") {
      const pump = pumps.find((item) => item.id === effectiveTarget);
      if (!pump) return null;
      return `Status ${pump.status} · capacity ${pump.capacity_m3_day ? formatNumber(pump.capacity_m3_day) : "—"} m³/day`;
    }
    if (type === "demand_surge") {
      const zone = zones.find((item) => item.id === effectiveTarget);
      if (!zone) return null;
      return `Baseline demand ${formatNumber(zone.demand_m3_day ?? 0)} m³/day · supplied ${formatNumber(zone.supplied_m3_day ?? 0)} m³/day · status ${zone.status}`;
    }
    return null;
  }, [type, effectiveTarget, pipelines, pumps, zones]);

  const liveScenarios = (list.data?.simulations ?? []).filter(
    (scenario) => scenario.status !== "reset",
  ).length;

  async function handleCreateRun(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsTarget && !effectiveTarget) {
      setFeedback({ tone: "crit", text: "Select a target asset for this scenario type." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    let createdId: string | null = null;
    try {
      const created = await createSimulation({
        name: name.trim() || suggestedName,
        scenario_type: type,
        target_asset_id: needsTarget ? effectiveTarget : null,
        severity: usesSeverity ? severityPct / 100 : 1,
        duration_hours: duration,
      });
      createdId = created.id;
      await runSimulation(created.id);
      list.reload();
      router.push(`/simulation/${created.id}`);
    } catch (caught) {
      const prefix = createdId ? `Scenario ${createdId} was created, but running it failed: ` : "";
      setFeedback({ tone: "crit", text: `${prefix}${errorMessage(caught)}` });
      list.reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunExisting(scenarioId: string) {
    setRunningId(scenarioId);
    setFeedback(null);
    try {
      await runSimulation(scenarioId);
      list.reload();
      router.push(`/simulation/${scenarioId}`);
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setRunningId(null);
    }
  }

  async function handleReset() {
    setResetting(true);
    setFeedback(null);
    try {
      const result = await resetSimulations();
      setFeedback({
        tone: "ok",
        text: `Network reset to baseline. ${result.reset_scenarios} scenario(s) marked reset and ${result.resolved_alerts} alert(s) resolved. Recorded results remain available in analytics and scenario pages.`,
      });
      list.reload();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Simulation"
        subtitle="Configure deterministic AquaCity scenarios, run the network model and optimize priority-aware water allocation."
        actions={
          liveScenarios > 0 ? (
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink disabled:opacity-60"
            >
              <RotateCcw className={`size-3.5 ${resetting ? "animate-spin" : ""}`} aria-hidden />
              {resetting ? "Resetting…" : "Reset network to baseline"}
            </button>
          ) : undefined
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">Synthetic demo model.</span> Scenarios use a
        deterministic capacitated graph on AquaCity&apos;s synthetic network. NetworkX flows are not a
        hydraulic simulation, and pressure values are proxy estimates. All results are stored in the
        project SQLite database.
      </DataNotice>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Scenario builder"
            description="Configure the event, then create and run it immediately"
          />
          <form onSubmit={handleCreateRun} className="space-y-5 p-5">
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
                Scenario type
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SCENARIO_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = option.value === type;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setType(option.value);
                        setFeedback(null);
                      }}
                      aria-pressed={selected}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? "border-primary/60 bg-primary/10"
                          : "border-line bg-elevated/40 hover:border-primary/30"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Icon
                          className={`size-4 ${selected ? "text-primary" : "text-muted"}`}
                          aria-hidden
                        />
                        {option.title}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">
                        {option.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="scenario-name" className="mb-1.5 block text-xs font-medium text-muted">
                Scenario name
              </label>
              <input
                id="scenario-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={200}
                placeholder={suggestedName}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none placeholder:text-muted/60 focus:border-primary/60"
              />
              <p className="mt-1 text-[11px] text-muted">
                Leave blank to use: <span className="text-muted/90">{suggestedName}</span>
              </p>
            </div>

            {needsTarget && (
              <div>
                <label htmlFor="scenario-target" className="mb-1.5 block text-xs font-medium text-muted">
                  {type === "pipeline_leak"
                    ? "Target pipeline"
                    : type === "pump_failure"
                      ? "Target pump"
                      : "Target zone"}
                </label>
                <select
                  id="scenario-target"
                  value={effectiveTarget}
                  onChange={(event) => setTarget(event.target.value)}
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-primary/60"
                >
                  {type === "pipeline_leak" &&
                    pipelines.map((pipe) => (
                      <option key={pipe.id} value={pipe.id}>
                        {pipe.id} — {pipe.name}
                      </option>
                    ))}
                  {type === "pump_failure" &&
                    pumps.map((pump) => (
                      <option key={pump.id} value={pump.id}>
                        {pump.id} — {pump.name}
                      </option>
                    ))}
                  {type === "demand_surge" &&
                    zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.id} — {zone.name}
                      </option>
                    ))}
                </select>
                {targetDetail && (
                  <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-muted">
                    {targetDetail}
                  </p>
                )}
                {network.error && (
                  <p className="mt-1.5 text-xs text-crit">
                    Could not load network targets: {network.error}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="scenario-severity" className="text-xs font-medium text-muted">
                    {type === "pipeline_leak"
                      ? "Leak severity"
                      : type === "water_shortage"
                        ? "Source supply reduction"
                        : type === "demand_surge"
                          ? "Demand increase"
                          : "Severity"}
                  </label>
                  <span className="font-mono text-xs text-primary">
                    {usesSeverity ? `${severityPct}%` : "N/A"}
                  </span>
                </div>
                <input
                  id="scenario-severity"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={severityPct}
                  disabled={!usesSeverity}
                  onChange={(event) => setSeverityPct(Number(event.target.value))}
                  className="w-full accent-cyan-400 disabled:opacity-40"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {type === "pipeline_leak" &&
                    "Effective pipe capacity = capacity × (1 − 0.6 × severity)."}
                  {type === "pump_failure" &&
                    "Pump failure is a binary event; severity is fixed at 1.0 by the engine."}
                  {type === "water_shortage" &&
                    "Available source supply = treatment capacity × (1 − severity)."}
                  {type === "demand_surge" &&
                    "Zone demand = baseline demand × (1 + severity) for the event window."}
                </p>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="scenario-duration" className="text-xs font-medium text-muted">
                    Duration
                  </label>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-primary">
                    <Timer className="size-3" aria-hidden />
                    {duration} h
                  </span>
                </div>
                <input
                  id="scenario-duration"
                  type="number"
                  min={1}
                  max={168}
                  step={1}
                  value={duration}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setDuration(Number.isFinite(next) ? Math.min(168, Math.max(1, next)) : 1);
                  }}
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-primary/60"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Cumulative volumes (leak loss, deficit, water saved) scale with duration ÷ 24 h.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button
                type="submit"
                disabled={submitting || network.loading || !network.data}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CirclePlay className="size-4" aria-hidden />
                {submitting ? "Creating & running…" : "Create & run simulation"}
              </button>
              <p className="text-xs text-muted">
                The scenario is stored first, then executed. You&apos;ll be taken to the analysis page.
              </p>
            </div>
          </form>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title={selectedOption.title}
              description="What the engine will calculate"
              action={<selectedOption.icon className="size-4 text-primary" aria-hidden />}
            />
            <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-muted">
              <p>{selectedOption.description}</p>
              {type === "pipeline_leak" && (
                <p>
                  Leak loss (m³) = baseline flow through the pipe × severity × 0.25 × duration ÷ 24.
                  The leaking pipe keeps its reduced capacity for network routing; optimization may
                  reroute flow to avoid pushing water through it.
                </p>
              )}
              {type === "pump_failure" && (
                <p>
                  The failed pump is removed from the impacted network. The OR-Tools optimizer may
                  activate PUMP-03 (standby) and reroute supply through the interlink to recover
                  demand.
                </p>
              )}
              {type === "water_shortage" && (
                <p>
                  Treatment source outflow is capped for the scenario. Unoptimized operation uses
                  max-min fair water-filling across zones; optimization applies priority weights with
                  a lifeline floor.
                </p>
              )}
              {type === "demand_surge" && (
                <p>
                  One zone&apos;s demand rises for the event window. If source or branch capacity
                  cannot cover it, zones receive reduced supply and the optimizer redistributes within
                  network constraints.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Engine assumptions" description="Explicit model simplifications" />
            <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-muted">
              <li>• Capacitated graph flows (NetworkX / OR-Tools LP), not a hydraulic solver.</li>
              <li>• Pressure proxy (bar) = max(0, 3.6 × supply ratio − 0.55 × utilisation ÷ condition).</li>
              <li>• Pump energy estimate: 0.45 kWh per m³ pumped (assumption).</li>
              <li>• All demand, assets, flows and sensors belong to synthetic AquaCity.</li>
            </ul>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Simulation history"
          description="All recorded scenarios, newest first"
          action={
            <span className="inline-flex items-center gap-2 text-xs text-muted">
              <FlaskConical className="size-3.5" aria-hidden />
              {list.data?.simulations.length ?? 0} total
            </span>
          }
        />
        {list.loading && !list.data ? (
          <div className="p-5">
            <LoadingPanel />
          </div>
        ) : list.error && !list.data ? (
          <div className="p-5">
            <ErrorPanel message={list.error} onRetry={list.reload} />
          </div>
        ) : !list.data || list.data.simulations.length === 0 ? (
          <EmptyState
            icon={TriangleAlert}
            title="No simulations yet"
            description="Use the scenario builder above to create and run the first AquaCity simulation."
          />
        ) : (
          <ul className="divide-y divide-line">
            {list.data.simulations.map((scenario) => (
              <ScenarioListItem
                key={scenario.id}
                scenario={scenario}
                running={runningId === scenario.id}
                onRun={() => handleRunExisting(scenario.id)}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ScenarioListItem({
  scenario,
  running,
  onRun,
}: {
  scenario: ScenarioRow;
  running: boolean;
  onRun: () => void;
}) {
  const hasRun = scenario.supply_after_m3_day !== undefined;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-elevated/30 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-primary">{scenario.id}</span>
          <p className="text-sm font-medium">{scenario.name}</p>
          <StatusBadge tone={statusTone(scenario.status)}>{scenario.status}</StatusBadge>
          <StatusBadge tone="neutral" dot={false}>
            {scenarioTypeLabel(scenario.scenario_type)}
          </StatusBadge>
        </div>
        <p className="mt-1 text-xs text-muted">
          {scenario.target_asset_id ?? "Source supply"} · severity{" "}
          {formatPct(scenario.severity * 100)} · {formatNumber(scenario.duration_hours)} h ·{" "}
          {formatDateTime(scenario.created_at)}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
          {hasRun && (
            <>
              <span>
                supply {formatNumber(scenario.supply_before_m3_day ?? 0)} →{" "}
                {formatNumber(scenario.supply_after_m3_day ?? 0)} m³/day
              </span>
              <span>leak loss {formatVolume(scenario.estimated_water_loss_m3 ?? 0)}</span>
              <span>
                {(scenario.affected_zones ?? []).length} zone(s) affected
              </span>
              {scenario.optimization_available && (
                <span className="text-primary">
                  optimized supply{" "}
                  {formatNumber(scenario.optimized_total_supplied_m3_day ?? 0)} m³/day
                </span>
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {scenario.status === "created" && (
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${running ? "animate-spin" : ""}`} aria-hidden />
            {running ? "Running…" : "Run"}
          </button>
        )}
        <Link
          href={`/simulation/${scenario.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
        >
          {hasRun ? "Open analysis" : "View scenario"}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </li>
  );
}

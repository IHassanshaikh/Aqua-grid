"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  CirclePlay,
  Droplets,
  Eye,
  EyeOff,
  Gauge,
  Layers3,
  Loader2,
  RefreshCw,
  RotateCcw,
  Waves,
  X,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  ErrorPanel,
  InlineFeedback,
  KeyValue,
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { errorMessage, useApi } from "@/hooks/use-api";
import { resetSimulations } from "@/lib/api-client";
import { scenarioTypeLabel, statusTone } from "@/lib/status";
import {
  formatBar,
  formatNumber,
  formatPct,
  formatRatio,
  humanize,
} from "@/lib/utils";
import type { NetworkNode, NetworkResponse, NetworkPipeline } from "@/types/api";

import type { TwinLayers } from "./twin-scene";

const TwinScene = dynamic(() => import("./twin-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[600px] w-full items-center justify-center gap-2 rounded-b-xl bg-canvas text-sm text-muted">
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
      Loading PlayCanvas 3D scene…
    </div>
  ),
});

const LAYER_OPTIONS: {
  key: keyof TwinLayers;
  label: string;
}[] = [
  { key: "zones", label: "Zones" },
  { key: "assets", label: "Facilities" },
  { key: "pipelines", label: "Pipelines" },
  { key: "labels", label: "Labels" },
];

function statusDotColor(status: string): string {
  switch (status) {
    case "healthy":
    case "ok":
      return "bg-ok";
    case "active":
      return "bg-primary";
    case "warning":
    case "standby":
      return "bg-warn";
    case "critical":
    case "failed":
    case "leaking":
      return "bg-crit";
    default:
      return "bg-muted/60";
  }
}

export function DigitalTwinView() {
  const network = useApi<NetworkResponse>("/network");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [layers, setLayers] = useState<TwinLayers>({
    zones: true,
    assets: true,
    pipelines: true,
    labels: true,
  });
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "crit" | "info";
    text: string;
  } | null>(null);

  const data = network.data;
  const nodes = useMemo(() => data?.nodes ?? [], [data]);
  const pipelines = useMemo(() => data?.pipelines ?? [], [data]);
  const zoneNodes = useMemo(
    () => nodes.filter((node) => node.node_type === "zone"),
    [nodes],
  );
  const assetNodes = useMemo(
    () => nodes.filter((node) => node.node_type !== "zone"),
    [nodes],
  );

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedId) ?? null,
    [nodes, selectedId],
  );
  const selectedPipeline = useMemo(
    () => pipelines.find((pipe) => pipe.id === selectedId) ?? null,
    [pipelines, selectedId],
  );
  async function handleReset() {
    setResetting(true);
    setFeedback(null);
    try {
      const result = await resetSimulations();
      setFeedback({
        tone: "ok",
        text: `Network reset to baseline: ${result.reset_scenarios} scenario(s) marked reset and ${result.resolved_alerts} active alert(s) resolved.`,
      });
      network.reload();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setResetting(false);
    }
  }

  function handleRefresh() {
    setFeedback(null);
    network.reload();
  }

  if (network.loading && !data) {
    return <LoadingPanel label="Loading AquaCity 3D network data…" />;
  }
  if (network.error && !data) {
    return <ErrorPanel message={network.error} onRetry={network.reload} />;
  }
  if (!data) return <LoadingPanel />;

  const context = data.context;
  const isScenario = context.phase !== "baseline";
  const subsystemCount = nodes.filter((node) => node.node_type !== "zone").length;
  const selectedNodePipelines = selectedNode
    ? pipelines.filter(
        (pipe) =>
          pipe.source_node_id === selectedNode.id ||
          pipe.target_node_id === selectedNode.id,
      )
    : [];
  const selectedPipelineSource = selectedPipeline
    ? nodes.find((node) => node.id === selectedPipeline.source_node_id)
    : null;
  const selectedPipelineTarget = selectedPipeline
    ? nodes.find((node) => node.id === selectedPipeline.target_node_id)
    : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Digital Twin"
        subtitle="Interactive 3D procedural model of AquaCity driven by the same backend network state as the GIS map and infrastructure tables."
        actions={
          <>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
            >
              <RefreshCw
                className={`size-3.5 ${network.loading ? "animate-spin" : ""}`}
                aria-hidden
              />
              Refresh
            </button>
            <Link
              href="/simulation"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              <CirclePlay className="size-3.5" aria-hidden />
              Run a scenario
            </Link>
          </>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label} · PlayCanvas 3D.</span> AquaCity is
        synthetic. Scene objects, heights and pipe thicknesses are visual encodings of computed
        state: zone building height scales with supply ratio, pipe thickness with utilisation, and
        glowing dots show flow direction. Coordinates are a generic demo layout near Karachi, not
        real infrastructure. Pressure is a proxy, not a hydraulic solver output.
      </DataNotice>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <Waves className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">
                  {context.phase === "baseline"
                    ? "Live baseline network"
                    : context.phase === "optimized"
                      ? `Optimized state · ${context.scenario_name ?? "scenario"}`
                      : `Impacted state · ${context.scenario_name ?? "scenario"}`}
                </p>
                <StatusBadge tone={context.phase === "baseline" || context.phase === "optimized" ? "ok" : "warn"}>
                  {context.phase}
                </StatusBadge>
              </div>
              <p className="mt-1 text-xs text-muted">
                {context.scenario_id ? (
                  <>
                    Showing scenario{" "}
                    <Link
                      href={`/simulation/${context.scenario_id}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {context.scenario_id}
                    </Link>{" "}
                    · {scenarioTypeLabel(context.scenario_type ?? "")} · source limit{" "}
                    {formatNumber(data.source_limit_m3_day)} m³/day
                  </>
                ) : (
                  <>
                    No active scenario. Baseline source limit{" "}
                    {formatNumber(data.source_limit_m3_day)} m³/day across {zoneNodes.length}{" "}
                    zones.
                  </>
                )}
              </p>
            </div>
          </div>
          {isScenario && (
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting}
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-warn/35 bg-warn/10 px-3 py-2 text-xs font-medium text-warn transition-colors hover:bg-warn/20 disabled:opacity-60 lg:self-auto"
            >
              <RotateCcw
                className={`size-3.5 ${resetting ? "animate-spin" : ""}`}
                aria-hidden
              />
              {resetting ? "Resetting network…" : "Reset network to baseline"}
            </button>
          )}
        </div>

        <div className="grid gap-0 xl:grid-cols-12">
          <div className="xl:col-span-8 xl:border-r xl:border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <Layers3 className="size-3.5 text-primary" aria-hidden />
                Scene layers
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {LAYER_OPTIONS.map((option) => {
                  const on = layers[option.key];
                  const Icon = on ? Eye : EyeOff;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() =>
                        setLayers((prev) => ({
                          ...prev,
                          [option.key]: !prev[option.key],
                        }))
                      }
                      aria-pressed={on}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        on
                          ? "border-primary/45 bg-primary/10 text-primary"
                          : "border-line bg-elevated/40 text-muted hover:text-ink"
                      }`}
                    >
                      <Icon className="size-3" aria-hidden />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <TwinScene
              data={data}
              layers={layers}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </div>

          <aside className="xl:col-span-4">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div>
                <p className="text-sm font-semibold">Inspector</p>
                <p className="text-[11px] text-muted">
                  Click a 3D node, label or right-hand list item
                </p>
              </div>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-elevated px-2 py-1 text-[11px] text-muted transition-colors hover:text-ink"
                >
                  <X className="size-3" aria-hidden />
                  Clear
                </button>
              )}
            </div>

            <div className="max-h-[600px] overflow-y-auto">
              {selectedNode && (
                <NodeInspector node={selectedNode} pipelines={selectedNodePipelines} />
              )}

              {selectedPipeline && (
                <PipelineInspector
                  pipeline={selectedPipeline}
                  sourceName={selectedPipelineSource?.name ?? selectedPipeline.source_node_id}
                  targetName={selectedPipelineTarget?.name ?? selectedPipeline.target_node_id}
                />
              )}

              {!selectedNode && !selectedPipeline && (
                <div className="space-y-4 p-4">
                  <div className="rounded-lg border border-line bg-elevated/30 p-3 text-xs leading-relaxed text-muted">
                    Select any building cluster, facility or pipeline in the 3D scene, or choose an
                    item from the index below. Selected objects glow cyan.
                  </div>
                  <div>
                    <p className="mb-2 text-[10px] font-semibold tracking-wide text-muted uppercase">
                      Zones
                    </p>
                    <div className="space-y-1">
                      {zoneNodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-elevated"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`size-1.5 shrink-0 rounded-full ${statusDotColor(node.status)}`}
                              aria-hidden
                            />
                            <span className="truncate">{node.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-muted">
                            {formatPct((node.supply_ratio ?? 0) * 100, 0)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-[10px] font-semibold tracking-wide text-muted uppercase">
                      Facilities
                    </p>
                    <div className="space-y-1">
                      {assetNodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-elevated"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`size-1.5 shrink-0 rounded-full ${statusDotColor(node.status)}`}
                              aria-hidden
                            />
                            <span className="truncate">{node.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-muted">
                            {node.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-[10px] font-semibold tracking-wide text-muted uppercase">
                      Pipelines
                    </p>
                    <div className="space-y-1">
                      {pipelines.map((pipe) => (
                        <button
                          key={pipe.id}
                          type="button"
                          onClick={() => setSelectedId(pipe.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-elevated"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`size-1.5 shrink-0 rounded-full ${statusDotColor(pipe.current_status)}`}
                              aria-hidden
                            />
                            <span className="font-mono text-[10px] text-muted">{pipe.id}</span>
                            <span className="truncate">{pipe.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-muted">
                            {formatPct(pipe.utilization * 100, 0)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Demand zones"
          value={formatNumber(zoneNodes.length)}
          unit="zones"
          hint={`${formatNumber(nodes.reduce((sum, node) => sum + (node.demand_m3_day ?? 0), 0))} m³/day total demand`}
          icon={Boxes}
          tone="info"
        />
        <StatCard
          label="Network facilities"
          value={formatNumber(subsystemCount)}
          unit="assets"
          hint="Treatment plant, reservoirs, pumps and junctions"
          icon={Droplets}
          tone="info"
        />
        <StatCard
          label="Pipelines"
          value={formatNumber(pipelines.length)}
          unit="links"
          hint={`${pipelines.filter((pipe) => pipe.current_status === "active").length} active flow links`}
          icon={Gauge}
          tone="info"
        />
        <StatCard
          label="Displayed phase"
          value={humanize(context.phase)}
          hint={
            context.scenario_name
              ? context.scenario_name
              : "Live baseline network state"
          }
          icon={Eye}
          tone={isScenario ? "warn" : "ok"}
        />
      </div>

      <Card>
        <CardHeader
          title="How the 3D scene maps to data"
          description="This is a data-driven procedural visualisation, not a CAD or GIS model"
        />
        <ul className="grid gap-2.5 px-5 py-4 text-xs leading-relaxed text-muted lg:grid-cols-2">
          <li className="flex gap-2">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
            <span>
              <span className="text-ink">Coordinates:</span> node latitude/longitude are linearly
              projected onto a 22 × 16 unit ground plane; the 3D layout is schematic and not to
              scale.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
            <span>
              <span className="text-ink">Zone clusters:</span> coloured by calculated status; block
              height encodes the supply ratio from the active network state.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
            <span>
              <span className="text-ink">Facilities:</span> simple procedural shapes represent
              treatment, reservoirs, pumps and junctions. Pumps on standby or failed reflect their
              current calculated status.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
            <span>
              <span className="text-ink">Pipelines:</span> thickness scales with utilisation and
              animated glow dots travel from source to target while flow is present.
            </span>
          </li>
        </ul>
      </Card>
    </div>
  );
}

function NodeInspector({
  node,
  pipelines,
}: {
  node: NetworkNode;
  pipelines: NetworkPipeline[];
}) {
  const isZone = node.node_type === "zone";
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-primary">{node.id}</p>
          <h3 className="text-base font-semibold">{node.name}</h3>
          <p className="text-xs text-muted">
            {isZone ? `${node.zone_type} zone` : humanize(node.node_type)}
          </p>
        </div>
        <StatusBadge tone={statusTone(node.status)}>{humanize(node.status)}</StatusBadge>
      </div>

      {isZone ? (
        <>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted">Supply ratio</span>
              <span className="font-mono text-ink">
                {formatRatio(node.supply_ratio ?? 0)}
              </span>
            </div>
            <ProgressBar
              value={node.supply_ratio ?? 0}
              tone={
                (node.supply_ratio ?? 0) >= 0.98
                  ? "ok"
                  : (node.supply_ratio ?? 0) >= 0.75
                    ? "warn"
                    : "crit"
              }
            />
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <KeyValue label="Demand" mono>
              {formatNumber(node.demand_m3_day ?? 0)} m³/day
            </KeyValue>
            <KeyValue label="Supplied" mono>
              {formatNumber(node.supplied_m3_day ?? 0)} m³/day
            </KeyValue>
            <KeyValue label="Unmet" mono>
              {formatNumber(Math.max(0, (node.demand_m3_day ?? 0) - (node.supplied_m3_day ?? 0)))}{" "}
              m³/day
            </KeyValue>
            <KeyValue label="Pressure proxy" mono>
              {formatBar(node.pressure_proxy_bar ?? 0)}
            </KeyValue>
            <KeyValue label="Priority weight" mono>
              {formatNumber(node.priority_weight ?? 0, 2)}
            </KeyValue>
            <KeyValue label="Population" mono>
              {node.population ? formatNumber(node.population) : "—"}
            </KeyValue>
          </dl>
        </>
      ) : (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
          <KeyValue label="Rated capacity" mono>
            {node.capacity_m3_day !== null && node.capacity_m3_day !== undefined
              ? `${formatNumber(node.capacity_m3_day)} m³/day`
              : "—"}
          </KeyValue>
          <KeyValue label="Condition" mono>
            {formatNumber(node.condition ?? 0, 2)}
          </KeyValue>
          <KeyValue label="Storage" mono>
            {node.storage_m3 !== null && node.storage_m3 !== undefined
              ? `${formatNumber(node.storage_m3)} m³`
              : "—"}
          </KeyValue>
          <KeyValue label="Storage capacity" mono>
            {node.storage_capacity_m3 !== null && node.storage_capacity_m3 !== undefined
              ? `${formatNumber(node.storage_capacity_m3)} m³`
              : "—"}
          </KeyValue>
          <div className="col-span-2">
            <KeyValue label="Description">{node.description ?? "No description recorded."}</KeyValue>
          </div>
        </dl>
      )}

      {pipelines.length > 0 && (
        <div>
          <p className="mb-1.5 text-[10px] font-semibold tracking-wide text-muted uppercase">
            Connected pipelines ({pipelines.length})
          </p>
          <div className="space-y-1">
            {pipelines.map((pipe) => (
              <Link
                key={pipe.id}
                href={`/infrastructure/${encodeURIComponent(pipe.id)}`}
                className="flex items-center justify-between gap-2 rounded-md border border-line bg-elevated/30 px-2 py-1.5 text-[11px] transition-colors hover:border-primary/40"
              >
                <span className="min-w-0 truncate">
                  <span className="font-mono text-primary">{pipe.id}</span>{" "}
                  <span className="text-muted">
                    {pipe.source_node_id} → {pipe.target_node_id}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-muted">
                  {formatNumber(pipe.flow_m3_day)} m³/day
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {isZone ? (
          <Link
            href="/gis-map"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            Open GIS map
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <Link
            href={`/infrastructure/${encodeURIComponent(node.id)}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            Open infrastructure record
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

function PipelineInspector({
  pipeline,
  sourceName,
  targetName,
}: {
  pipeline: NetworkPipeline;
  sourceName: string;
  targetName: string;
}) {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-primary">{pipeline.id}</p>
          <h3 className="text-base font-semibold">{pipeline.name}</h3>
          <p className="text-xs text-muted">Pipeline</p>
        </div>
        <StatusBadge tone={statusTone(pipeline.current_status)}>
          {humanize(pipeline.current_status)}
        </StatusBadge>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted">Utilisation</span>
          <span className="font-mono text-ink">
            {formatPct(pipeline.utilization * 100, 1)}
          </span>
        </div>
        <ProgressBar
          value={pipeline.utilization}
          tone={
            pipeline.current_status === "leaking"
              ? "crit"
              : pipeline.utilization > 0.95
                ? "warn"
                : "info"
          }
        />
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
        <KeyValue label="Current flow" mono>
          {formatNumber(pipeline.flow_m3_day)} m³/day
        </KeyValue>
        <KeyValue label="Baseline capacity" mono>
          {formatNumber(pipeline.capacity_m3_day)} m³/day
        </KeyValue>
        <KeyValue label="Source node">
          {sourceName} <span className="font-mono text-muted">({pipeline.source_node_id})</span>
        </KeyValue>
        <KeyValue label="Target node">
          {targetName} <span className="font-mono text-muted">({pipeline.target_node_id})</span>
        </KeyValue>
        <KeyValue label="Length" mono>
          {formatNumber(pipeline.length_km, 2)} km
        </KeyValue>
        <KeyValue label="Diameter" mono>
          {formatNumber(pipeline.diameter_mm)} mm
        </KeyValue>
        <KeyValue label="Condition" mono>
          {formatNumber(pipeline.condition, 2)}
        </KeyValue>
        <KeyValue label="Zone" mono>
          {pipeline.zone_id ?? "Trunk / shared"}
        </KeyValue>
      </dl>

      {pipeline.current_status === "leaking" && (
        <p className="rounded-lg border border-crit/30 bg-crit/10 px-3 py-2 text-[11px] leading-relaxed text-crit">
          Leaking state: effective capacity is reduced by the scenario severity and leak loss
          accrues over the event duration.
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Link
          href={`/infrastructure/${encodeURIComponent(pipeline.id)}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          Open infrastructure record
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

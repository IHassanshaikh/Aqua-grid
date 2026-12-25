"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Droplets,
  Filter,
  Gauge,
  Network,
  Search,
  Waves,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  EmptyState,
  ErrorPanel,
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { useApi } from "@/hooks/use-api";
import { statusTone } from "@/lib/status";
import { formatNumber, formatPct, humanize } from "@/lib/utils";
import type { InfrastructureListResponse } from "@/types/api";

const ASSET_FILTERS = [
  { value: "all", label: "All assets" },
  { value: "treatment_plant", label: "Treatment" },
  { value: "reservoir", label: "Reservoirs" },
  { value: "pump", label: "Pumps" },
  { value: "junction", label: "Junctions" },
] as const;

export function InfrastructureExplorer() {
  const { data, error, loading, reload } = useApi<InfrastructureListResponse>(
    "/infrastructure",
    { refreshMs: 15000 },
  );
  const [assetFilter, setAssetFilter] = useState<string>("all");
  const [pipelineFilter, setPipelineFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const assets = useMemo(() => data?.assets ?? [], [data]);
  const pipelines = useMemo(() => data?.pipelines ?? [], [data]);

  const filteredAssets = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesType = assetFilter === "all" || asset.asset_type === assetFilter;
      const matchesTerm =
        !term ||
        asset.id.toLowerCase().includes(term) ||
        asset.name.toLowerCase().includes(term) ||
        asset.asset_type.toLowerCase().includes(term);
      return matchesType && matchesTerm;
    });
  }, [assets, assetFilter, query]);

  const filteredPipelines = useMemo(() => {
    const term = query.trim().toLowerCase();
    return pipelines.filter((pipe) => {
      const matchesStatus = pipelineFilter === "all" || pipe.current_status === pipelineFilter;
      const matchesTerm =
        !term ||
        pipe.id.toLowerCase().includes(term) ||
        pipe.name.toLowerCase().includes(term) ||
        pipe.source_node_id.toLowerCase().includes(term) ||
        pipe.target_node_id.toLowerCase().includes(term);
      return matchesStatus && matchesTerm;
    });
  }, [pipelines, pipelineFilter, query]);

  const pipelineStatuses = useMemo(
    () => Array.from(new Set(pipelines.map((pipe) => pipe.current_status))).sort(),
    [pipelines],
  );

  if (loading && !data) return <LoadingPanel label="Loading AquaCity infrastructure…" />;
  if (error && !data) return <ErrorPanel message={error} onRetry={reload} />;
  if (!data) return <LoadingPanel />;

  const flowingPipes = pipelines.filter((pipe) => pipe.current_status === "active").length;
  const idlePipes = pipelines.filter((pipe) => pipe.current_status === "idle").length;
  const criticalAssets = assets.filter((asset) => asset.current_status === "failed").length;
  const totalCapacity = assets.reduce((sum, asset) => sum + (asset.capacity_m3_day ?? 0), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Infrastructure"
        subtitle="AquaCity's synthetic treatment, storage, pumping and distribution assets with their currently calculated network state."
        actions={
          <Link
            href="/gis-map"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
          >
            View network map
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label}.</span> Current status, flow and
        utilisation reflect the active display context:{" "}
        <span className="font-mono text-ink">{data.context.phase}</span>
        {data.context.scenario_name ? ` · ${data.context.scenario_name}` : ""}. Asset inventory comes
        from the seeded database; no live municipal telemetry is used.
      </DataNotice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tracked assets"
          value={formatNumber(assets.length)}
          unit="assets"
          hint={`${formatNumber(totalCapacity)} m³/day summed rated capacity`}
          icon={Building2}
          tone="info"
        />
        <StatCard
          label="Pipelines"
          value={formatNumber(pipelines.length)}
          unit="links"
          hint={`${flowingPipes} active · ${idlePipes} idle`}
          icon={Network}
          tone="info"
        />
        <StatCard
          label="Critical asset states"
          value={formatNumber(criticalAssets)}
          unit="failed"
          hint="Pump failures are applied to the displayed scenario state"
          icon={Gauge}
          tone={criticalAssets > 0 ? "crit" : "ok"}
        />
        <StatCard
          label="Displayed context"
          value={humanize(data.context.phase)}
          hint={
            data.context.scenario_name
              ? `${data.context.scenario_name}${data.context.scenario_type ? ` · ${data.context.scenario_type.replaceAll("_", " ")}` : ""}`
              : "Live baseline merged with any completed scenario state"
          }
          icon={Waves}
          tone={data.context.phase === "baseline" ? "ok" : data.context.phase === "optimized" ? "ok" : "warn"}
        />
      </div>

      <Card>
        <CardHeader
          title="Facilities and assets"
          description="Treatment plant, service reservoirs, high-lift pumps and network junctions"
          action={
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search ID or name…"
                aria-label="Search assets and pipelines"
                className="w-48 rounded-lg border border-line bg-canvas py-1.5 pr-2.5 pl-8 text-xs text-ink outline-none placeholder:text-muted/60 focus:border-primary/60"
              />
            </div>
          }
        />
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-3">
          <Filter className="mr-1 size-3.5 text-muted" aria-hidden />
          {ASSET_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setAssetFilter(option.value)}
              aria-pressed={assetFilter === option.value}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                assetFilter === option.value
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-line bg-elevated/40 text-muted hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        {filteredAssets.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No matching assets"
            description="Adjust the asset type filter or clear the search query."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="bg-elevated/40 text-[10px] tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Zone</th>
                  <th className="px-3 py-3 font-medium">Current status</th>
                  <th className="px-3 py-3 text-right font-medium">Capacity</th>
                  <th className="px-3 py-3 text-right font-medium">Storage / condition</th>
                  <th className="px-3 py-3 text-right font-medium">Location</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredAssets.map((asset) => {
                  const status = asset.current_status ?? asset.status;
                  return (
                    <tr key={asset.id} className="transition-colors hover:bg-elevated/30">
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{asset.name}</p>
                        <p className="font-mono text-[11px] text-muted">{asset.id}</p>
                      </td>
                      <td className="px-3 py-3 text-muted">{humanize(asset.asset_type)}</td>
                      <td className="px-3 py-3 font-mono text-muted">{asset.zone_id ?? "—"}</td>
                      <td className="px-3 py-3">
                        <StatusBadge tone={statusTone(status)}>{humanize(status)}</StatusBadge>
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {asset.capacity_m3_day !== null
                          ? `${formatNumber(asset.capacity_m3_day)} m³/day`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {asset.asset_type === "reservoir" ? (
                          <span>
                            {formatNumber(asset.storage_m3 ?? 0)} /{" "}
                            {formatNumber(asset.storage_capacity_m3 ?? 0)} m³
                          </span>
                        ) : asset.condition !== null ? (
                          <span>condition {formatNumber(asset.condition, 2)}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[11px] text-muted">
                        {formatNumber(asset.lat, 3)}, {formatNumber(asset.lon, 3)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/infrastructure/${encodeURIComponent(asset.id)}`}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Inspect
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Pipeline network"
          description="Calculated flows, capacity utilisation and release conditions per link"
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPipelineFilter("all")}
                aria-pressed={pipelineFilter === "all"}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  pipelineFilter === "all"
                    ? "border-primary/50 bg-primary/10 text-primary"
                    : "border-line bg-elevated/40 text-muted hover:text-ink"
                }`}
              >
                All
              </button>
              {pipelineStatuses.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPipelineFilter(status)}
                  aria-pressed={pipelineFilter === status}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    pipelineFilter === status
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-line bg-elevated/40 text-muted hover:text-ink"
                  }`}
                >
                  {humanize(status)}
                </button>
              ))}
            </div>
          }
        />
        {filteredPipelines.length === 0 ? (
          <EmptyState
            icon={Droplets}
            title="No matching pipelines"
            description="Adjust the status filter or clear the search query."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-elevated/40 text-[10px] tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Pipeline</th>
                  <th className="px-3 py-3 font-medium">Route</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Flow / capacity</th>
                  <th className="px-3 py-3 font-medium">Utilisation</th>
                  <th className="px-3 py-3 text-right font-medium">Condition</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredPipelines.map((pipe) => (
                  <tr key={pipe.id} className="transition-colors hover:bg-elevated/30">
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{pipe.name}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {pipe.id} · {formatNumber(pipe.length_km, 1)} km · Ø{" "}
                        {formatNumber(pipe.diameter_mm)} mm
                      </p>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted">
                      {pipe.source_node_id} → {pipe.target_node_id}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge tone={statusTone(pipe.current_status)}>
                        {humanize(pipe.current_status)}
                      </StatusBadge>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      {formatNumber(pipe.flow_m3_day)} / {formatNumber(pipe.capacity_m3_day)} m³/day
                    </td>
                    <td className="w-36 px-3 py-3">
                      <div className="flex items-center gap-2">
                        <ProgressBar
                          value={pipe.utilization}
                          tone={
                            pipe.current_status === "leaking" || pipe.current_status === "failed"
                              ? "crit"
                              : pipe.utilization > 0.95
                                ? "warn"
                                : "info"
                          }
                        />
                        <span className="w-10 shrink-0 text-right font-mono text-[11px] text-muted">
                          {formatPct(pipe.utilization * 100, 0)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      {formatNumber(pipe.condition, 2)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/infrastructure/${encodeURIComponent(pipe.id)}`}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Inspect
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-[11px] leading-relaxed text-muted">
        Note: pressure values elsewhere in the app are heuristic proxies and pipeline flow is solved
        as a capacitated graph, not a hydraulic model. Asset inventory and physical attributes come
        from the seeded synthetic AquaCity dataset.
      </p>
    </div>
  );
}

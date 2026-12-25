"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  Droplets,
  Gauge,
  MapPin,
  Network,
  Radio,
  Wrench,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  EmptyState,
  ErrorPanel,
  KeyValue,
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { useApi } from "@/hooks/use-api";
import { statusTone } from "@/lib/status";
import {
  formatNumber,
  formatPct,
  formatRatio,
  formatVolume,
  humanize,
} from "@/lib/utils";
import type { InfrastructureDetailResponse } from "@/types/api";

export function InfrastructureDetail({ assetId }: { assetId: string }) {
  const { data, error, loading, reload } = useApi<InfrastructureDetailResponse>(
    `/infrastructure/${encodeURIComponent(assetId)}`,
    { refreshMs: 15000 },
  );

  if (loading && !data) return <LoadingPanel label="Loading infrastructure detail…" />;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/infrastructure"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to infrastructure
        </Link>
        <ErrorPanel message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return <LoadingPanel />;

  if (data.asset_type === "pipeline") {
    return <PipelineDetail data={data} />;
  }

  const { asset, state } = data;
  const currentStatus = asset.current_status ?? state?.status ?? asset.status;
  const isReservoir = asset.asset_type === "reservoir";
  const storageRatio =
    isReservoir && asset.storage_capacity_m3
      ? (state?.storage_m3 ?? asset.storage_m3 ?? 0) / asset.storage_capacity_m3
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link
        href="/infrastructure"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to infrastructure
      </Link>

      <PageHeader
        title={asset.name}
        subtitle={`${asset.id} · ${humanize(asset.asset_type)} · ${formatNumber(asset.lat, 4)}, ${formatNumber(asset.lon, 4)}`}
        actions={
          <Link
            href="/digital-twin"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
          >
            Open in digital twin
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label}.</span> Current state reflects
        network context <span className="font-mono text-ink">{data.context.phase}</span>
        {data.context.scenario_name ? ` · ${data.context.scenario_name}` : ""}. Asset metadata is
        seeded for the synthetic AquaCity demo.
      </DataNotice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Current status"
          value={humanize(currentStatus)}
          hint={`Seeded status ${humanize(asset.status)}`}
          icon={Gauge}
          tone={statusTone(currentStatus)}
        />
        <StatCard
          label="Rated capacity"
          value={asset.capacity_m3_day !== null ? formatNumber(asset.capacity_m3_day) : "—"}
          unit={asset.capacity_m3_day !== null ? "m³/day" : undefined}
          hint="Nameplate value from the seeded asset record"
          icon={Droplets}
          tone="info"
        />
        <StatCard
          label={isReservoir ? "Stored volume" : "Condition"}
          value={
            isReservoir
              ? formatNumber(state?.storage_m3 ?? asset.storage_m3 ?? 0)
              : formatNumber(asset.condition ?? 0, 2)
          }
          unit={isReservoir ? "m³" : undefined}
          hint={
            isReservoir
              ? `${formatPct((storageRatio ?? 0) * 100, 1)} of ${formatNumber(asset.storage_capacity_m3 ?? 0)} m³ capacity`
              : "1.0 = as-new, lower values increase pressure-proxy loss"
          }
          icon={Wrench}
          tone={isReservoir ? "info" : (asset.condition ?? 1) >= 0.75 ? "ok" : "warn"}
        />
        <StatCard
          label="Connected pipelines"
          value={formatNumber(data.connected_pipelines.length)}
          unit="links"
          hint={`${data.child_sensors.length} attached sensor(s)`}
          icon={Network}
          tone="info"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Asset record" description="Inventory and static metadata" />
          <dl className="grid grid-cols-2 gap-4 p-5">
            <KeyValue label="Asset ID" mono>{asset.id}</KeyValue>
            <KeyValue label="Type">{humanize(asset.asset_type)}</KeyValue>
            <KeyValue label="Zone" mono>{asset.zone_id ?? "Network-wide"}</KeyValue>
            <KeyValue label="Parent asset" mono>{asset.parent_asset_id ?? "—"}</KeyValue>
            <KeyValue label="Latitude" mono>{formatNumber(asset.lat, 4)}</KeyValue>
            <KeyValue label="Longitude" mono>{formatNumber(asset.lon, 4)}</KeyValue>
            <KeyValue label="Seeded status" mono>{asset.status}</KeyValue>
            <KeyValue label="Current status" mono>{currentStatus}</KeyValue>
            <div className="col-span-2">
              <KeyValue label="Description">{asset.description ?? "No description recorded."}</KeyValue>
            </div>
          </dl>
          {isReservoir && (
            <div className="border-t border-line px-5 py-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-muted">Storage level</span>
                <span className="font-mono text-ink">
                  {formatVolume(state?.storage_m3 ?? asset.storage_m3 ?? 0)} /{" "}
                  {formatVolume(state?.storage_capacity_m3 ?? asset.storage_capacity_m3 ?? 0)}
                </span>
              </div>
              <ProgressBar
                value={storageRatio ?? 0}
                tone={(storageRatio ?? 0) >= 0.5 ? "info" : (storageRatio ?? 0) >= 0.25 ? "warn" : "crit"}
              />
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader
            title="Current calculated state"
            description="How this asset appears in the active network context"
          />
          {state ? (
            <dl className="grid gap-4 p-5 sm:grid-cols-3">
              <KeyValue label="State status">
                <StatusBadge tone={statusTone(state.status)}>{humanize(state.status)}</StatusBadge>
              </KeyValue>
              <KeyValue label="Condition" mono>{formatNumber(state.condition ?? 0, 2)}</KeyValue>
              <KeyValue label="Capacity" mono>
                {state.capacity_m3_day !== null ? `${formatNumber(state.capacity_m3_day)} m³/day` : "—"}
              </KeyValue>
              <KeyValue label="Storage" mono>
                {state.storage_m3 !== null
                  ? `${formatNumber(state.storage_m3)} / ${formatNumber(state.storage_capacity_m3 ?? 0)} m³`
                  : "—"}
              </KeyValue>
              {state.asset_type === "pump" &&
                state.capacity_m3_day !== null && (
                  <KeyValue label="Pump rated capacity" mono>
                    {formatNumber(state.capacity_m3_day)} m³/day · current status{" "}
                    {humanize(state.status)}
                  </KeyValue>
                )}
              <div className="sm:col-span-3">
                <p className="text-[11px] leading-relaxed text-muted">
                  Calculated state is produced by the simulation service. Reservoir storage changes
                  under shortage scenarios; pump availability changes when a pump failure scenario
                  is active. Pressure values elsewhere in the app are proxy estimates, not hydraulic
                  outputs.
                </p>
              </div>
            </dl>
          ) : (
            <EmptyState
              icon={Boxes}
              title="No dynamic state entry"
              description="This asset is not part of the active network state. It may be a sensor or an unmodelled support asset."
            />
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Connected pipelines"
          description="Links where this asset is the source or target node"
          action={<StatusBadge tone="info" dot={false}>{data.connected_pipelines.length} links</StatusBadge>}
        />
        {data.connected_pipelines.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No connected pipelines"
            description="No seeded pipeline references this asset as a source or target."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-elevated/40 text-[10px] tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Pipeline</th>
                  <th className="px-3 py-3 font-medium">Route</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Flow</th>
                  <th className="px-3 py-3 text-right font-medium">Capacity</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.connected_pipelines.map((pipe) => (
                  <tr key={pipe.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium">{pipe.name}</p>
                      <p className="font-mono text-[11px] text-muted">{pipe.id}</p>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted">
                      {pipe.source_node_id} → {pipe.target_node_id}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge tone={statusTone(pipe.status)}>{humanize(pipe.status)}</StatusBadge>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">{formatNumber(pipe.flow_m3_day)} m³/day</td>
                    <td className="px-3 py-3 text-right font-mono">{formatNumber(pipe.capacity_m3_day)} m³/day</td>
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

      <Card>
        <CardHeader
          title="Attached sensors"
          description="Synthetic telemetry sensors reporting readings for this asset"
          action={<StatusBadge tone="info" dot={false}>{data.child_sensors.length} sensors</StatusBadge>}
        />
        {data.child_sensors.length === 0 ? (
          <EmptyState
            icon={Radio}
            title="No attached sensors"
            description="The seed dataset has no child sensors linked to this asset."
          />
        ) : (
          <ul className="divide-y divide-line">
            {data.child_sensors.map((sensor) => (
              <li key={sensor.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-sm font-medium">{sensor.name}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {sensor.id} · {humanize(sensor.sensor_type)} · readings in {sensor.unit ?? "—"}
                  </p>
                </div>
                <StatusBadge tone={statusTone(sensor.status)}>{humanize(sensor.status)}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function PipelineDetail({
  data,
}: {
  data: Extract<InfrastructureDetailResponse, { asset_type: "pipeline" }>;
}) {
  const pipe = data.pipeline;
  const state = data.state;
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link
        href="/infrastructure"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to infrastructure
      </Link>

      <PageHeader
        title={pipe.name}
        subtitle={`${pipe.id} · pipeline · ${pipe.source_node_id} → ${pipe.target_node_id} · ${formatNumber(pipe.length_km, 1)} km`}
        actions={
          <Link
            href="/gis-map"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
          >
            <MapPin className="size-3.5" aria-hidden />
            Locate on GIS map
          </Link>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label}.</span> Flow and status reflect
        context <span className="font-mono text-ink">{data.context.phase}</span>
        {data.context.scenario_name ? ` · ${data.context.scenario_name}` : ""}. Flow is a capacitated
        graph result, not a hydraulic simulation.
      </DataNotice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Current flow"
          value={formatNumber(state?.flow_m3_day ?? pipe.flow_m3_day)}
          unit="m³/day"
          hint={`Baseline capacity ${formatNumber(pipe.capacity_m3_day)} m³/day`}
          icon={Droplets}
          tone="info"
        />
        <StatCard
          label="Capacity utilisation"
          value={formatPct((state?.utilization ?? pipe.utilization) * 100, 1)}
          hint="Current flow ÷ current effective capacity"
          icon={Gauge}
          tone={
            (state?.utilization ?? pipe.utilization) > 0.95
              ? "warn"
              : (state?.utilization ?? pipe.utilization) > 0
                ? "info"
                : "neutral"
          }
        />
        <StatCard
          label="Link status"
          value={humanize(state?.status ?? pipe.current_status)}
          hint={`Seeded status ${humanize(pipe.current_status)}`}
          icon={Network}
          tone={statusTone(state?.status ?? pipe.current_status)}
        />
        <StatCard
          label="Condition"
          value={formatNumber(pipe.condition, 2)}
          hint="Used in the pressure-proxy heuristic"
          icon={Wrench}
          tone={pipe.condition >= 0.75 ? "ok" : pipe.condition >= 0.5 ? "warn" : "crit"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Link state"
            description="Current calculated values compared with the seeded pipeline record"
          />
          <dl className="grid gap-4 p-5 sm:grid-cols-3">
            <KeyValue label="Pipeline ID" mono>{pipe.id}</KeyValue>
            <KeyValue label="Source node" mono>{pipe.source_node_id}</KeyValue>
            <KeyValue label="Target node" mono>{pipe.target_node_id}</KeyValue>
            <KeyValue label="Zone" mono>{pipe.zone_id ?? "Trunk / shared"}</KeyValue>
            <KeyValue label="Length" mono>{formatNumber(pipe.length_km, 2)} km</KeyValue>
            <KeyValue label="Diameter" mono>{formatNumber(pipe.diameter_mm)} mm</KeyValue>
            <KeyValue label="Install year" mono>{pipe.install_year ?? "—"}</KeyValue>
            <KeyValue label="Condition" mono>{formatNumber(pipe.condition, 2)}</KeyValue>
            <KeyValue label="Seeded status" mono>{pipe.current_status}</KeyValue>
            <KeyValue label="Current status" mono>{state?.status ?? "—"}</KeyValue>
            <KeyValue label="Current flow" mono>{formatNumber(state?.flow_m3_day ?? 0)} m³/day</KeyValue>
            <KeyValue label="Baseline capacity" mono>
              {formatNumber(pipe.capacity_m3_day)} m³/day
            </KeyValue>
            <KeyValue label="Leak capacity effect" mono>
              {state?.status === "leaking"
                ? "Reduced by 0.6 × scenario severity"
                : "None active"}
            </KeyValue>
          </dl>
          <div className="border-t border-line px-5 py-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted">Utilisation</span>
              <span className="font-mono text-ink">
                {formatRatio(state?.utilization ?? 0)} ({formatPct((state?.utilization ?? 0) * 100, 1)})
              </span>
            </div>
            <ProgressBar
              value={state?.utilization ?? 0}
              tone={state?.status === "leaking" ? "crit" : (state?.utilization ?? 0) > 0.95 ? "warn" : "info"}
            />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Connected nodes"
            description="Network assets at each end of this pipeline"
          />
          {data.connected_assets.length === 0 ? (
            <EmptyState
              icon={Network}
              title="No connected node records"
              description="The endpoint assets are not present in the infrastructure table."
            />
          ) : (
            <ul className="divide-y divide-line">
              {data.connected_assets.map((asset) => (
                <li key={asset.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{asset.name}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {asset.id} · {humanize(asset.asset_type)}
                    </p>
                  </div>
                  <Link
                    href={`/infrastructure/${encodeURIComponent(asset.id)}`}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Inspect
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink, Layers3, Loader2, Map as MapIcon } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  ErrorPanel,
  KeyValue,
  LoadingPanel,
  PageHeader,
} from "@/components/shared/ui";
import { useApi } from "@/hooks/use-api";
import { statusTone } from "@/lib/status";
import {
  formatBar,
  formatNumber,
  formatPct,
  formatRatio,
  humanize,
} from "@/lib/utils";
import type { GeoFeature, NetworkGeoJSON } from "@/types/api";

import type { MapLayers } from "./gis-network-map";

const GisNetworkMap = dynamic(() => import("./gis-network-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-muted">
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
      Loading Leaflet map…
    </div>
  ),
});

const KIND_LABELS: Record<string, string> = {
  zone: "Demand zone",
  infrastructure: "Infrastructure",
  pipeline: "Pipeline",
};

function FeatureInspector({
  feature,
}: {
  feature: GeoFeature;
}) {
  const p = feature.properties;
  const kind = p.kind;
  return (
    <div className="space-y-4 border-b border-line p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-primary">{p.id}</p>
          <h3 className="truncate text-base font-semibold">{p.name}</h3>
          <p className="text-xs text-muted">{KIND_LABELS[kind] ?? humanize(kind)}</p>
        </div>
        <StatusBadge tone={statusTone(String(p.status ?? ""))}>
          {humanize(String(p.status ?? "unknown"))}
        </StatusBadge>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
        {kind === "zone" && (
          <>
            <KeyValue label="Zone type">{String(p.zone_type ?? "—")}</KeyValue>
            <KeyValue label="Supply ratio" mono>{formatRatio(Number(p.supply_ratio ?? 0))}</KeyValue>
            <KeyValue label="Demand" mono>{formatNumber(Number(p.demand_m3_day ?? 0))} m³/day</KeyValue>
            <KeyValue label="Supplied" mono>{formatNumber(Number(p.supplied_m3_day ?? 0))} m³/day</KeyValue>
            <KeyValue label="Pressure (proxy)" mono>{formatBar(Number(p.pressure_proxy_bar ?? 0))}</KeyValue>
            <KeyValue label="Status" mono>{String(p.status ?? "—")}</KeyValue>
          </>
        )}
        {kind === "infrastructure" && (
          <>
            <KeyValue label="Asset type">{humanize(String(p.asset_type ?? ""))}</KeyValue>
            <KeyValue label="Status" mono>{String(p.status ?? "—")}</KeyValue>
            <KeyValue label="Capacity" mono>
              {p.capacity_m3_day !== null && p.capacity_m3_day !== undefined
                ? `${formatNumber(Number(p.capacity_m3_day))} m³/day`
                : "—"}
            </KeyValue>
            <KeyValue label="Condition" mono>{formatNumber(Number(p.condition ?? 0), 2)}</KeyValue>
            <KeyValue label="Storage" mono>
              {p.storage_m3 !== null && p.storage_m3 !== undefined
                ? `${formatNumber(Number(p.storage_m3))} / ${formatNumber(Number(p.storage_capacity_m3 ?? 0))} m³`
                : "—"}
            </KeyValue>
          </>
        )}
        {kind === "pipeline" && (
          <>
            <KeyValue label="Status" mono>{String(p.status ?? "—")}</KeyValue>
            <KeyValue label="Route" mono>
              {String(p.source_node_id ?? "")} → {String(p.target_node_id ?? "")}
            </KeyValue>
            <KeyValue label="Flow" mono>{formatNumber(Number(p.flow_m3_day ?? 0))} m³/day</KeyValue>
            <KeyValue label="Capacity" mono>{formatNumber(Number(p.capacity_m3_day ?? 0))} m³/day</KeyValue>
            <KeyValue label="Utilisation" mono>{formatPct(Number(p.utilization ?? 0) * 100, 1)}</KeyValue>
            <KeyValue label="Condition" mono>{formatNumber(Number(p.condition ?? 0), 2)}</KeyValue>
            <KeyValue label="Length" mono>{formatNumber(Number(p.length_km ?? 0), 1)} km</KeyValue>
          </>
        )}
      </dl>

      {kind !== "zone" && (
        <Link
          href={`/infrastructure/${encodeURIComponent(p.id)}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          Open infrastructure detail
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

export function GisMapView() {
  const geojson = useApi<NetworkGeoJSON>("/network/geojson");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [layers, setLayers] = useState<MapLayers>({
    zones: true,
    infrastructure: true,
    pipelines: true,
  });

  const features = useMemo(() => geojson.data?.features ?? [], [geojson.data]);
  const selected = features.find((feature) => feature.properties.id === selectedId) ?? null;
  const counts = useMemo(
    () => ({
      zone: features.filter((feature) => feature.properties.kind === "zone").length,
      infrastructure: features.filter((feature) => feature.properties.kind === "infrastructure").length,
      pipeline: features.filter((feature) => feature.properties.kind === "pipeline").length,
    }),
    [features],
  );

  const grouped = useMemo(
    () => ({
      zones: features.filter((feature) => feature.properties.kind === "zone"),
      infrastructure: features.filter((feature) => feature.properties.kind === "infrastructure"),
      pipelines: features.filter((feature) => feature.properties.kind === "pipeline"),
    }),
    [features],
  );

  function toggleLayer(key: keyof MapLayers) {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  if (geojson.loading && !geojson.data) {
    return <LoadingPanel label="Loading AquaCity network geometry…" />;
  }
  if (geojson.error && !geojson.data) {
    return <ErrorPanel message={geojson.error} onRetry={geojson.reload} />;
  }
  if (!geojson.data) return <LoadingPanel />;

  const metadata = geojson.data.metadata;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="GIS Map"
        subtitle="Interactive Leaflet view of AquaCity's synthetic network — demand zones, facilities and pipelines from the same backend data used by the digital twin."
      />

      <DataNotice>
        <span className="font-medium text-ink">{metadata.data_label}.</span> Geometry is generated
        for the fictional AquaCity demo (coordinates near Karachi are a generic layout, not real
        municipal infrastructure). Showing context:{" "}
        <span className="font-mono text-ink">{metadata.context.phase}</span>
        {metadata.context.scenario_name ? ` · ${metadata.context.scenario_name}` : ""}. Basemap
        tiles © OpenStreetMap contributors / CARTO.
      </DataNotice>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Network map"
            description="Click a feature to inspect it; use the layer switches to filter"
            action={
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <MapIcon className="size-3.5" aria-hidden /> {features.length} features
                </span>
              </div>
            }
          />
          <div className="relative h-[560px] w-full overflow-hidden">
            {geojson.error && (
              <div className="px-5 pt-4">
                <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn">
                  {geojson.error}
                </p>
              </div>
            )}
            <GisNetworkMap
              data={geojson.data}
              layers={layers}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
            <div className="pointer-events-none absolute bottom-4 left-4 z-[500] rounded-lg border border-line bg-canvas/90 px-3 py-2 text-[11px] text-muted shadow-lg backdrop-blur">
              <p className="mb-1.5 font-medium text-ink">Legend</p>
              <div className="space-y-1">
                <p className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-ok" aria-hidden /> Healthy zone
                </p>
                <p className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-warn" aria-hidden /> Warning / standby
                </p>
                <p className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-crit" aria-hidden /> Critical / leaking / failed
                </p>
                <p className="flex items-center gap-2">
                  <span className="h-0.5 w-4 rounded bg-primary" aria-hidden /> Pipeline (thickness = utilisation)
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex max-h-[676px] flex-col overflow-hidden">
          <CardHeader
            title="Inspector"
            description={selected ? "Selected feature" : "Layers and feature list"}
            action={
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                disabled={!selected}
                className="rounded-lg border border-line bg-elevated px-2.5 py-1 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-40"
              >
                Clear
              </button>
            }
          />
          <div className="flex-1 overflow-y-auto">
            {selected ? (
              <FeatureInspector feature={selected} />
            ) : (
              <div className="space-y-4 border-b border-line p-5">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Layers3 className="size-4 text-primary" aria-hidden />
                  Layer visibility
                </div>
                <div className="space-y-2">
                  {(
                    [
                      ["zones", "Demand zones", counts.zone],
                      ["infrastructure", "Facilities & sensors", counts.infrastructure],
                      ["pipelines", "Pipelines", counts.pipeline],
                    ] as const
                  ).map(([key, label, count]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-elevated/40 px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={layers[key]}
                          onChange={() => toggleLayer(key)}
                          className="size-3.5 accent-cyan-400"
                        />
                        {label}
                      </span>
                      <span className="font-mono text-[11px] text-muted">{count}</span>
                    </label>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-muted">
                  Select any feature on the map or from the list below to view its calculated state.
                </p>
              </div>
            )}

            <div className="divide-y divide-line">
              <FeatureListGroup
                title="Demand zones"
                features={grouped.zones}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
              <FeatureListGroup
                title="Facilities & sensors"
                features={grouped.infrastructure}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
              <FeatureListGroup
                title="Pipelines"
                features={grouped.pipelines}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Data provenance"
          description="What feeds this map and what it does not represent"
        />
        <ul className="grid gap-2 px-5 py-4 text-xs leading-relaxed text-muted md:grid-cols-2">
          <li>• GeoJSON comes from <span className="font-mono text-ink">/api/v1/network/geojson</span>; zone status, flows and pressures come from the same calculated network state as the overview and digital twin.</li>
          <li>• Zone polygons are simple display boxes around zone coordinates, not cadastral or administrative boundaries.</li>
          <li>• Facility points and pipeline lines are synthetic demo geometry; no real municipal assets are depicted.</li>
          <li>• Pressure is a proxy estimate and pipeline status reflects the currently displayed scenario state.</li>
        </ul>
      </Card>
    </div>
  );
}

function FeatureListGroup({
  title,
  features,
  selectedId,
  onSelect,
}: {
  title: string;
  features: GeoFeature[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (features.length === 0) return null;
  return (
    <div className="px-3 py-3">
      <p className="px-2 pb-1.5 text-[10px] font-semibold tracking-wide text-muted uppercase">
        {title} · {features.length}
      </p>
      <ul className="space-y-0.5">
        {features.map((feature) => {
          const p = feature.properties;
          const active = p.id === selectedId;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                  active ? "bg-primary/10 text-primary" : "text-ink hover:bg-elevated"
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="font-mono text-[10px] text-muted">{p.id}</span>{" "}
                  {p.name}
                </span>
                <span
                  className={`size-2 shrink-0 rounded-full ${
                    p.status === "healthy" || p.status === "active"
                      ? "bg-ok"
                      : p.status === "warning" || p.status === "standby"
                        ? "bg-warn"
                        : p.status === "critical" || p.status === "leaking" || p.status === "failed"
                          ? "bg-crit"
                          : "bg-muted/50"
                  }`}
                  aria-label={String(p.status)}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

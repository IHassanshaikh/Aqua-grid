"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type { GeoFeature, NetworkGeoJSON } from "@/types/api";

export interface MapLayers {
  zones: boolean;
  infrastructure: boolean;
  pipelines: boolean;
}

interface LayerRegistryEntry {
  layer: L.Path;
  baseStyle: L.PathOptions;
  center: L.LatLng;
}

const KIND_COLORS: Record<string, string> = {
  healthy: "#22c55e",
  warning: "#f59e0b",
  critical: "#ef4444",
  active: "#22d3ee",
  leaking: "#ef4444",
  failed: "#ef4444",
  standby: "#f59e0b",
  idle: "#64748b",
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function statusColor(status: unknown): string {
  return KIND_COLORS[String(status ?? "").toLowerCase()] ?? "#22d3ee";
}

function farmTooltip(feature: GeoFeature): string {
  const p = feature.properties;
  const name = `<strong>${escapeHtml(p.name)}</strong>`;
  const id = `<span style="opacity:.65">${escapeHtml(p.id)}</span>`;
  if (p.kind === "zone") {
    return `${name} ${id}<br/>Status: ${escapeHtml(p.status)}<br/>Supplied ${Number(p.supplied_m3_day ?? 0).toLocaleString()} / ${Number(p.demand_m3_day ?? 0).toLocaleString()} m³/day`;
  }
  if (p.kind === "pipeline") {
    return `${name} ${id}<br/>Status: ${escapeHtml(p.status)}<br/>Flow ${Number(p.flow_m3_day ?? 0).toLocaleString()} / ${Number(p.capacity_m3_day ?? 0).toLocaleString()} m³/day`;
  }
  return `${name} ${id}<br/>${escapeHtml(p.asset_type)} · ${escapeHtml(p.status)}`;
}

export default function GisNetworkMap({
  data,
  layers,
  selectedId,
  onSelect,
}: {
  data: NetworkGeoJSON;
  layers: MapLayers;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupsRef = useRef<Record<string, L.LayerGroup> | null>(null);
  const registryRef = useRef<Record<string, LayerRegistryEntry>>({});
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Create the Leaflet map and feature layers when the dataset changes.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      zoomControl: true,
      attributionControl: true,
      minZoom: 9,
      maxZoom: 17,
      preferCanvas: true,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: "abcd",
      maxZoom: 20,
    }).addTo(map);

    const groups: Record<string, L.LayerGroup> = {
      zone: L.layerGroup(),
      infrastructure: L.layerGroup(),
      pipeline: L.layerGroup(),
    };
    groups.pipeline.addTo(map);
    groups.infrastructure.addTo(map);
    groups.zone.addTo(map);
    groupsRef.current = groups;

    const registry: Record<string, LayerRegistryEntry> = {};
    const bounds = L.latLngBounds([]);

    for (const feature of data.features) {
      const kind = feature.properties.kind;
      const group = groups[kind];
      if (!group) continue;

      let layer: L.Path;
      let baseStyle: L.PathOptions;
      let center: L.LatLng;

      if (feature.geometry.type === "Polygon") {
        const rings = feature.geometry.coordinates.map((ring) =>
          ring.map(([lon, lat]) => [lat, lon] as [number, number]),
        );
        const color = statusColor(feature.properties.status);
        baseStyle = {
          color,
          fillColor: color,
          fillOpacity: 0.26,
          weight: 2,
        };
        const polygon = L.polygon(rings, baseStyle);
        layer = polygon;
        const polyBounds = polygon.getBounds();
        center = polyBounds.getCenter();
        bounds.extend(polyBounds.getSouthWest());
        bounds.extend(polyBounds.getNorthEast());
      } else if (feature.geometry.type === "Point") {
        const [lon, lat] = feature.geometry.coordinates;
        const color = statusColor(feature.properties.status);
        const assetType = String(feature.properties.asset_type ?? "");
        baseStyle = {
          color,
          fillColor: color,
          fillOpacity: 0.85,
          weight: 2,
        };
        const marker = L.circleMarker([lat, lon], {
          ...baseStyle,
          radius: assetType === "treatment_plant" ? 11 : 8,
        });
        layer = marker;
        center = marker.getLatLng();
        bounds.extend(center);
      } else {
        const latlngs = feature.geometry.coordinates.map(
          ([lon, lat]) => [lat, lon] as [number, number],
        );
        const color = statusColor(feature.properties.status);
        const utilization = Number(feature.properties.utilization ?? 0);
        baseStyle = {
          color,
          weight: 2 + Math.max(0, Math.min(1, utilization)) * 4.5,
          opacity: feature.properties.status === "idle" ? 0.45 : 0.85,
          lineCap: "round",
        };
        const line = L.polyline(latlngs, baseStyle);
        layer = line;
        const lineBounds = line.getBounds();
        center = lineBounds.getCenter();
        bounds.extend(lineBounds.getSouthWest());
        bounds.extend(lineBounds.getNorthEast());
      }

      layer.bindTooltip(farmTooltip(feature), {
        sticky: true,
        className: "aquagrid-tooltip",
        direction: "top",
        opacity: 1,
      });
      layer.on("click", () => onSelectRef.current(feature.properties.id));
      group.addLayer(layer);
      registry[feature.properties.id] = { layer, baseStyle, center };
    }

    registryRef.current = registry;
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36] });
    } else {
      map.setView([24.9, 67.05], 12);
    }

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      groupsRef.current = null;
      registryRef.current = {};
    };
  }, [data]);

  // Apply layer visibility filters.
  useEffect(() => {
    const map = mapRef.current;
    const groups = groupsRef.current;
    if (!map || !groups) return;
    const visibility: Record<string, boolean> = {
      zone: layers.zones,
      infrastructure: layers.infrastructure,
      pipeline: layers.pipelines,
    };
    for (const [kind, visible] of Object.entries(visibility)) {
      const group = groups[kind];
      if (!group) continue;
      if (visible && !map.hasLayer(group)) group.addTo(map);
      if (!visible && map.hasLayer(group)) map.removeLayer(group);
    }
  }, [layers, data]);

  // Highlight the selected feature.
  useEffect(() => {
    const map = mapRef.current;
    const registry = registryRef.current;
    for (const [id, entry] of Object.entries(registry)) {
      if (id === selectedId) {
        entry.layer.setStyle({
          ...entry.baseStyle,
          color: "#f8fafc",
          fillColor: "#22d3ee",
          weight: (entry.baseStyle.weight ?? 2) + 2.5,
          fillOpacity: entry.baseStyle.fillOpacity !== undefined ? 0.5 : undefined,
          opacity: 1,
        });
        entry.layer.bringToFront();
      } else {
        entry.layer.setStyle(entry.baseStyle);
      }
    }
    if (selectedId && registry[selectedId] && map) {
      map.panTo(registry[selectedId].center, { animate: true, duration: 0.35 });
    }
  }, [selectedId, data]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full bg-canvas"
      role="application"
      aria-label="AquaCity network map"
    />
  );
}

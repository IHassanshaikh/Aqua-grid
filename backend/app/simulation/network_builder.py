"""Build directed water-network graphs from AquaCity data.

Nodes are treatment plants, reservoirs, pumps, junctions and demand zones.
Edges are pipelines with a daily capacity in m3/day. This is a capacitated
graph model, not a hydraulic solver (no Hazen-Williams / EPANET headloss).
"""

from __future__ import annotations

from typing import Any, Iterable

import networkx as nx

NETWORK_ASSET_TYPES = {"reservoir", "treatment_plant", "pump", "junction"}


def build_network(
    zones: Iterable[Any],
    assets: Iterable[Any],
    pipelines: Iterable[Any],
    *,
    include_standby: bool = False,
    failed_asset_ids: Iterable[str] = (),
    capacity_overrides: dict[str, float] | None = None,
) -> nx.DiGraph:
    failed = set(failed_asset_ids)
    overrides = capacity_overrides or {}
    graph = nx.DiGraph()

    for zone in zones:
        graph.add_node(
            zone["id"],
            node_type="zone",
            name=zone["name"],
            demand=float(zone["demand_m3_day"]),
            priority=float(zone.get("priority_weight", 0.8)),
        )

    for asset in assets:
        if asset["asset_type"] not in NETWORK_ASSET_TYPES:
            continue
        asset_id = asset["id"]
        status = asset.get("status", "active")
        available = asset_id not in failed and not (
            status == "standby" and not include_standby
        )
        graph.add_node(
            asset_id,
            node_type=asset["asset_type"],
            name=asset["name"],
            capacity=float(asset["capacity_m3_day"]) if asset.get("capacity_m3_day") else None,
            storage=float(asset["storage_m3"]) if asset.get("storage_m3") else None,
            available=available,
            original_status=status,
        )

    for pipe in pipelines:
        source = pipe["source_node_id"]
        target = pipe["target_node_id"]
        if source not in graph or target not in graph:
            continue
        capacity = float(overrides.get(pipe["id"], pipe["capacity_m3_day"]))
        if pipe.get("status", "active") != "active":
            capacity = 0.0
        if not graph.nodes[source].get("available", True) or not graph.nodes[target].get(
            "available", True
        ):
            capacity = 0.0
        if capacity <= 0:
            continue
        graph.add_edge(
            source,
            target,
            pipeline_id=pipe["id"],
            name=pipe["name"],
            capacity=capacity,
            original_capacity=float(pipe["capacity_m3_day"]),
            condition=float(pipe.get("condition", 0.8)),
            length_km=float(pipe.get("length_km", 0)),
            diameter_mm=float(pipe.get("diameter_mm", 0)),
        )

    return graph


def find_source_node(graph: nx.DiGraph) -> str | None:
    for node_id, data in graph.nodes(data=True):
        if data.get("node_type") == "treatment_plant" and data.get("available", True):
            return node_id
    return None

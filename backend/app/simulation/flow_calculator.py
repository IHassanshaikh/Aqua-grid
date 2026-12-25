"""Capacitated flow allocation and pressure-proxy calculation."""

from __future__ import annotations

from typing import Any, Iterable

import networkx as nx

try:  # OR-Tools 10+
    from ortools.linear_solver.python import pywraplp
except ImportError:  # OR-Tools 9.x
    from ortools.linear_solver import pywraplp

from app.simulation.network_builder import find_source_node

SUPER_SOURCE = "__SUPER_SOURCE__"
SUPER_SINK = "__SUPER_SINK__"
NOMINAL_PRESSURE_BAR = 3.6
FRICTION_FACTOR = 0.55


def calc_pressure_proxy(supply_ratio: float, utilization: float, condition: float) -> float:
    """Heuristic pressure proxy in bar. NOT a hydraulic headloss calculation."""
    if supply_ratio <= 0:
        return 0.0
    value = NOMINAL_PRESSURE_BAR * supply_ratio - FRICTION_FACTOR * utilization / max(condition, 0.2)
    return round(max(0.0, min(NOMINAL_PRESSURE_BAR, value)), 2)


def zone_status(supply_ratio: float, pressure_bar: float) -> str:
    if supply_ratio >= 0.98 and pressure_bar >= 2.2:
        return "healthy"
    if supply_ratio >= 0.75 and pressure_bar >= 1.5:
        return "warning"
    return "critical"


def compute_max_flow(
    graph: nx.DiGraph,
    zone_demands: dict[str, float],
    source_limit: float,
) -> tuple[dict[str, float], dict[str, float], float]:
    source_id = find_source_node(graph)
    if source_id is None or source_limit <= 0:
        return {zone_id: 0.0 for zone_id in zone_demands}, {}, 0.0

    flow_graph = graph.copy()
    flow_graph.add_node(SUPER_SOURCE)
    flow_graph.add_node(SUPER_SINK)
    flow_graph.add_edge(SUPER_SOURCE, source_id, capacity=float(max(0.0, source_limit)))
    for zone_id, demand in zone_demands.items():
        if zone_id in flow_graph:
            flow_graph.add_edge(zone_id, SUPER_SINK, capacity=float(max(0.0, demand)))

    try:
        _, flow_dict = nx.maximum_flow(flow_graph, SUPER_SOURCE, SUPER_SINK)
    except nx.NetworkXError:
        return {zone_id: 0.0 for zone_id in zone_demands}, {}, 0.0

    supplied = {
        zone_id: round(float(flow_dict.get(zone_id, {}).get(SUPER_SINK, 0.0)), 1)
        for zone_id in zone_demands
    }
    edge_flows = {}
    for u, v, data in graph.edges(data=True):
        edge_flows[data["pipeline_id"]] = round(float(flow_dict.get(u, {}).get(v, 0.0)), 1)
    return supplied, edge_flows, round(sum(supplied.values()), 1)


def build_state(
    graph: nx.DiGraph,
    zones: Iterable[Any],
    assets: Iterable[Any],
    pipelines: Iterable[Any],
    zone_demands: dict[str, float],
    supplied: dict[str, float],
    edge_flows: dict[str, float],
    source_limit: float,
    *,
    label: str,
    pipeline_status_overrides: dict[str, str] | None = None,
    asset_status_overrides: dict[str, str] | None = None,
) -> dict:
    zones = list(zones)
    assets = list(assets)
    pipelines = list(pipelines)
    pipe_over = pipeline_status_overrides or {}
    asset_over = asset_status_overrides or {}

    zone_rows = []
    for zone in zones:
        zone_id = zone["id"]
        demand = float(zone_demands.get(zone_id, zone["demand_m3_day"]))
        got = float(supplied.get(zone_id, 0.0))
        ratio = round(got / demand, 3) if demand > 0 else 1.0
        intake_edges = [
            data for _, _, data in graph.in_edges(zone_id, data=True)
            if data.get("pipeline_id")
        ]
        intake_flow = sum(edge_flows.get(e["pipeline_id"], 0.0) for e in intake_edges)
        intake_capacity = sum(e.get("original_capacity", 0.0) for e in intake_edges)
        utilization = intake_flow / intake_capacity if intake_capacity > 0 else 0.0
        condition = max((e.get("condition", 0.8) for e in intake_edges), default=0.8)
        pressure = calc_pressure_proxy(ratio, utilization, condition)
        zone_rows.append(
            {
                "zone_id": zone_id,
                "name": zone["name"],
                "zone_type": zone["zone_type"],
                "demand_m3_day": round(demand, 1),
                "supplied_m3_day": round(got, 1),
                "unmet_m3_day": round(max(0.0, demand - got), 1),
                "supply_ratio": ratio,
                "pressure_proxy_bar": pressure,
                "priority_weight": float(zone.get("priority_weight", 0.8)),
                "status": zone_status(ratio, pressure),
            }
        )

    pipeline_rows = []
    for pipe in pipelines:
        flow = float(edge_flows.get(pipe["id"], 0.0))
        capacity = float(pipe["capacity_m3_day"])
        status = pipe_over.get(pipe["id"])
        if status is None:
            status = "active" if flow > 0 else "idle"
        pipeline_rows.append(
            {
                "id": pipe["id"],
                "name": pipe["name"],
                "source_node_id": pipe["source_node_id"],
                "target_node_id": pipe["target_node_id"],
                "flow_m3_day": round(flow, 1),
                "capacity_m3_day": capacity,
                "utilization": round(flow / capacity, 3) if capacity > 0 else 0.0,
                "condition": float(pipe.get("condition", 0.8)),
                "status": status,
            }
        )

    asset_rows = []
    pump_throughput: dict[str, float] = {}
    for asset in assets:
        if asset["asset_type"] not in {
            "reservoir", "treatment_plant", "pump", "junction"
        }:
            continue
        asset_id = asset["id"]
        status = asset_over.get(asset_id, asset.get("status", "active"))
        outflow = 0.0
        if asset["asset_type"] == "pump":
            if asset_id in graph:
                for _, _, data in graph.out_edges(asset_id, data=True):
                    outflow += float(edge_flows.get(data.get("pipeline_id", ""), 0.0))
            pump_throughput[asset_id] = round(outflow, 1)
            if asset.get("status") == "standby" and status == "standby" and outflow > 0:
                status = "active"
        asset_rows.append(
            {
                "id": asset_id,
                "name": asset["name"],
                "asset_type": asset["asset_type"],
                "status": status,
                "capacity_m3_day": float(asset["capacity_m3_day"]) if asset.get("capacity_m3_day") else None,
                "storage_m3": float(asset["storage_m3"]) if asset.get("storage_m3") else None,
                "storage_capacity_m3": float(asset["storage_capacity_m3"]) if asset.get("storage_capacity_m3") else None,
                "condition": float(asset["condition"]) if asset.get("condition") is not None else None,
            }
        )

    total_demand = round(sum(z["demand_m3_day"] for z in zone_rows), 1)
    total_supplied = round(sum(z["supplied_m3_day"] for z in zone_rows), 1)
    avg_pressure = round(
        sum(z["pressure_proxy_bar"] for z in zone_rows) / len(zone_rows), 2
    ) if zone_rows else 0.0
    storage_total = sum(
        float(a.get("storage_m3") or 0) for a in assets if a["asset_type"] == "reservoir"
    )
    storage_capacity = sum(
        float(a.get("storage_capacity_m3") or 0) for a in assets if a["asset_type"] == "reservoir"
    )

    return {
        "label": label,
        "zones": zone_rows,
        "pipelines": pipeline_rows,
        "assets": asset_rows,
        "pump_throughput_m3_day": pump_throughput,
        "totals": {
            "demand_m3_day": total_demand,
            "supplied_m3_day": total_supplied,
            "unmet_m3_day": round(max(0.0, total_demand - total_supplied), 1),
            "supply_ratio": round(total_supplied / total_demand, 3) if total_demand else 1.0,
            "average_pressure_bar": avg_pressure,
            "storage_m3": storage_total,
            "storage_capacity_m3": storage_capacity,
            "source_limit_m3_day": round(float(source_limit), 1),
        },
    }


def _new_flow_lp(graph: nx.DiGraph, zone_demands: dict[str, float], source_limit: float):
    source_node = find_source_node(graph)
    if source_node is None:
        return None
    solver = pywraplp.Solver.CreateSolver("GLOP") or pywraplp.Solver.CreateSolver("CBC")
    if solver is None:
        return None
    edge_vars = {
        data["pipeline_id"]: solver.NumVar(0.0, float(data["capacity"]), data["pipeline_id"])
        for _, _, data in graph.edges(data=True)
    }
    zone_ids = [z for z in zone_demands if z in graph]
    supply_vars = {
        z: solver.NumVar(0.0, float(max(0.0, zone_demands[z])), f"sup_{z}") for z in zone_ids
    }
    for node in graph.nodes:
        if node == source_node:
            outgoing = [
                edge_vars[data["pipeline_id"]] for _, _, data in graph.out_edges(node, data=True)
            ]
            solver.Add(solver.Sum(outgoing) <= float(max(0.0, source_limit)))
            continue
        inflow = [
            edge_vars[data["pipeline_id"]] for _, _, data in graph.in_edges(node, data=True)
        ]
        outflow = [
            edge_vars[data["pipeline_id"]] for _, _, data in graph.out_edges(node, data=True)
        ]
        in_expr = sum(inflow) if inflow else 0.0
        out_expr = sum(outflow) if outflow else 0.0
        if node in supply_vars:
            solver.Add(in_expr - out_expr == supply_vars[node])
        else:
            solver.Add(in_expr == out_expr)
    return solver, edge_vars, supply_vars, zone_ids


def _solved(solver) -> bool:
    return solver.Solve() in (pywraplp.Solver.OPTIMAL, pywraplp.Solver.FEASIBLE)


def compute_lifeline_fraction(
    graph: nx.DiGraph, zone_demands: dict[str, float], source_limit: float
) -> float:
    """Maximum fraction of every zone's demand that the network can jointly guarantee, capped at 0.5."""
    built = _new_flow_lp(graph, zone_demands, source_limit)
    if built is None:
        return 0.0
    solver, _, supply_vars, zone_ids = built
    if not zone_ids:
        return 0.0
    t = solver.NumVar(0.0, 1.0, "t")
    for z in zone_ids:
        solver.Add(supply_vars[z] >= t * float(zone_demands[z]))
    solver.Maximize(t)
    if not _solved(solver):
        return 0.0
    return min(0.5, max(0.0, float(t.solution_value())))


def _max_zone_supply(
    graph,
    demands,
    source_limit,
    target,
    lower,
    fixed,
) -> float | None:
    built = _new_flow_lp(graph, demands, source_limit)
    if built is None:
        return None
    solver, _, supply_vars, _ = built
    for z, value in fixed.items():
        if z in supply_vars:
            solver.Add(supply_vars[z] == value)
    for z, frac in lower.items():
        if z in supply_vars and z not in fixed:
            solver.Add(supply_vars[z] >= frac * demands[z] - 1e-3)
    if target not in supply_vars:
        return 0.0
    solver.Maximize(supply_vars[target])
    if not _solved(solver):
        return None
    return max(0.0, float(supply_vars[target].solution_value()))


def compute_fair_supply(
    graph: nx.DiGraph,
    zone_demands: dict[str, float],
    source_limit: float,
) -> tuple[dict[str, float], dict[str, float]]:
    """Max-min fair supply allocation for unoptimized (default) network operation.

    If every zone can be fully supplied, simple max flow is enough (fast path).
    Otherwise an LP water-filling procedure raises every zone's supply fraction
    together, freezes bottlenecked zones, and continues until all zones are fixed.
    Falls back to NetworkX max flow if the LP fails.
    """
    supplied_mf, flows_mf, total_mf = compute_max_flow(graph, zone_demands, source_limit)
    total_demand = sum(max(0.0, float(d)) for d in zone_demands.values())
    if total_mf >= total_demand - 1e-4:
        return supplied_mf, flows_mf

    demands = {z: float(max(0.0, d)) for z, d in zone_demands.items()}
    zero = {z: 0.0 for z in zone_demands}
    zones = [z for z in demands if z in graph and demands[z] > 0]
    if not zones or find_source_node(graph) is None:
        return zero, {}

    lower = {z: 0.0 for z in zones}
    fixed: dict[str, float] = {}
    active = set(zones)
    try:
        for _ in range(40):
            if not active:
                break
            built = _new_flow_lp(graph, demands, source_limit)
            if built is None:
                raise RuntimeError("LP unavailable")
            solver, _, supply_vars, _ = built
            for z, value in fixed.items():
                if z in supply_vars:
                    solver.Add(supply_vars[z] == value)
            t = solver.NumVar(0.0, 1.0, "t")
            for z in active:
                if z in supply_vars:
                    solver.Add(
                        supply_vars[z] >= (lower[z] + t) * demands[z] - 1e-3
                    )
            solver.Maximize(t)
            if not _solved(solver):
                raise RuntimeError("water-filling LP failed")
            t_inc = max(0.0, float(t.solution_value()))
            for z in active:
                lower[z] = min(1.0, lower[z] + t_inc)

            froze = False
            for z in list(active):
                if lower[z] >= 1.0 - 1e-6:
                    fixed[z] = demands[z]
                    active.discard(z)
                    froze = True
            for z in list(active):
                max_z = _max_zone_supply(graph, demands, source_limit, z, lower, fixed)
                floor_value = min(demands[z], lower[z] * demands[z])
                if max_z is None:
                    raise RuntimeError("tightness LP failed")
                if max_z <= floor_value + 0.05:
                    # Freeze at the maximum actually achievable at this floor, not at
                    # the tolerance-inflated floor (which can exceed a pipe capacity).
                    fixed[z] = max(0.0, min(demands[z], max_z))
                    active.discard(z)
                    froze = True
            if not active:
                break
            if not froze and t_inc <= 1e-8:
                for z in list(active):
                    fixed[z] = min(demands[z], lower[z] * demands[z])
                    active.discard(z)
                break

        built = _new_flow_lp(graph, demands, source_limit)
        if built is None:
            raise RuntimeError("final LP unavailable")
        solver, edge_vars, supply_vars, _ = built
        for z, value in fixed.items():
            if z in supply_vars:
                solver.Add(supply_vars[z] >= value - 0.05)
                solver.Add(supply_vars[z] <= value + 0.05)
        solver.Maximize(0.0)
        if not _solved(solver):
            raise RuntimeError("final feasibility LP failed")
        supplied = {z: 0.0 for z in zone_demands}
        for z, var in supply_vars.items():
            supplied[z] = round(min(demands[z], max(0.0, float(var.solution_value()))), 1)
        flows = {
            pid: round(max(0.0, float(var.solution_value())), 1)
            for pid, var in edge_vars.items()
        }
        return supplied, flows
    except Exception:
        return supplied_mf, flows_mf


def evaluate_supply(
    graph: nx.DiGraph,
    zones: Iterable[Any],
    assets: Iterable[Any],
    pipelines: Iterable[Any],
    zone_demands: dict[str, float],
    source_limit: float,
    *,
    label: str,
    pipeline_status_overrides: dict[str, str] | None = None,
    asset_status_overrides: dict[str, str] | None = None,
) -> tuple[dict, dict[str, float]]:
    supplied, edge_flows = compute_fair_supply(graph, zone_demands, source_limit)
    state = build_state(
        graph,
        zones,
        assets,
        pipelines,
        zone_demands,
        supplied,
        edge_flows,
        source_limit,
        label=label,
        pipeline_status_overrides=pipeline_status_overrides,
        asset_status_overrides=asset_status_overrides,
    )
    return state, edge_flows

"""OR-Tools linear program for priority-aware water allocation.

Decision variables
  * flow_e >= 0 for every available pipeline edge e (bounded by capacity)
  * supplied_z >= 0 for every zone z (bounded by its demand)

Constraints
  * flow conservation at every non-source node (inflow - outflow = consumption for zones)
  * total outflow from the treatment plant <= available source supply
  * standby pumps are available to the optimizer
  * failed pumps remain unavailable; leaking pipes keep their reduced capacity

Objective
  maximise sum(priority_z * supplied_z / demand_z)"""

from __future__ import annotations

try:  # OR-Tools 10+
    from ortools.linear_solver.python import pywraplp
except ImportError:  # OR-Tools 9.x
    from ortools.linear_solver import pywraplp

from app.optimization.comparison import compare_states
from app.optimization.constraints import add_flow_constraints
from app.optimization.objective import build_objective
from app.simulation.flow_calculator import build_state, compute_lifeline_fraction
from app.simulation.leakage_model import leak_loss_m3
from app.simulation.network_builder import build_network, find_source_node

OPTIMIZATION_ASSUMPTIONS = [
    "Allocation is solved with an OR-Tools linear program on the same capacitated graph.",
    "Zone priority weights define the objective: maximise sum(priority * supplied_fraction).",
    "Standby pumps may be activated by the optimizer; failed pumps remain unavailable.",
    "Leak loss after optimization is recomputed from the optimized flow through the leaking pipe.",
]


def optimize_allocation(
    zones: list[dict],
    assets: list[dict],
    pipelines: list[dict],
    baseline_state: dict,
    impacted_state: dict,
    context: dict,
) -> dict:
    demands = {z["id"]: float(context["demands"].get(z["id"], z["demand_m3_day"])) for z in zones}
    priorities = {z["id"]: float(z.get("priority_weight", 0.8)) for z in zones}
    source_limit = float(context["source_limit"])

    graph = build_network(
        zones,
        assets,
        pipelines,
        include_standby=True,
        failed_asset_ids=context["failed_assets"],
        capacity_overrides=context["capacity_overrides"],
    )
    source_id = find_source_node(graph)

    solver = pywraplp.Solver.CreateSolver("GLOP") or pywraplp.Solver.CreateSolver("CBC")
    if solver is None:
        raise RuntimeError("OR-Tools solver is unavailable")

    edge_vars = {}
    for _, _, data in graph.edges(data=True):
        edge_vars[data["pipeline_id"]] = solver.NumVar(
            0.0, float(data["capacity"]), data["pipeline_id"]
        )

    zone_ids = [z["id"] for z in zones if z["id"] in graph]
    supply_vars = {
        zone_id: solver.NumVar(0.0, float(demands[zone_id]), f"supplied_{zone_id}")
        for zone_id in zone_ids
    }

    if source_id is None:
        optimized_flows = {pid: 0.0 for pid in edge_vars}
        optimized_supplied = {zone_id: 0.0 for zone_id in demands}
    else:
        lifeline_fraction = compute_lifeline_fraction(graph, demands, source_limit)
        for zone_id, var in supply_vars.items():
            solver.Add(var >= lifeline_fraction * demands[zone_id])
        add_flow_constraints(solver, graph, edge_vars, supply_vars, source_id, source_limit)
        build_objective(solver, zone_ids, demands, priorities, supply_vars)
        status = solver.Solve()
        if status not in (pywraplp.Solver.OPTIMAL, pywraplp.Solver.FEASIBLE):
            raise RuntimeError("Allocation optimizer failed to find a feasible solution")
        optimized_flows = {
            pid: round(max(0.0, var.solution_value()), 1) for pid, var in edge_vars.items()
        }
        optimized_supplied = {
            zone_id: round(max(0.0, var.solution_value()), 1)
            for zone_id, var in supply_vars.items()
        }

    optimized_state = build_state(
        graph,
        zones,
        assets,
        pipelines,
        demands,
        optimized_supplied,
        optimized_flows,
        source_limit,
        label="optimized",
        pipeline_status_overrides=context.get("pipeline_status_overrides"),
        asset_status_overrides=context.get("asset_status_overrides"),
    )

    leak_pipe = context.get("leak_pipeline_id")
    optimized_leak_loss = 0.0
    if leak_pipe:
        optimized_leak_loss = leak_loss_m3(
            optimized_flows.get(leak_pipe, 0.0),
            context["severity"],
            context["duration_hours"],
        )

    summary = compare_states(
        baseline_state,
        impacted_state,
        optimized_state,
        duration_hours=float(context["duration_hours"]),
        initial_leak_loss_m3=float(context.get("initial_leak_loss_m3", 0.0)),
        optimized_leak_loss_m3=optimized_leak_loss,
    )

    allocations = _build_allocations(zones, baseline_state, impacted_state, optimized_state)
    actions = _build_actions(
        assets, baseline_state, impacted_state, optimized_state, context, optimized_flows
    )

    return {
        "optimized_state": optimized_state,
        "optimized_flows": optimized_flows,
        "allocations": allocations,
        "summary": {
            **summary,
            "actions": actions,
            "assumptions": OPTIMIZATION_ASSUMPTIONS,
        },
    }


def _build_allocations(
    zones: list[dict], baseline_state: dict, impacted_state: dict, optimized_state: dict
) -> list[dict]:
    base = {z["zone_id"]: z for z in baseline_state["zones"]}
    imp = {z["zone_id"]: z for z in impacted_state["zones"]}
    opt = {z["zone_id"]: z for z in optimized_state["zones"]}
    rows = []
    for zone in zones:
        zone_id = zone["id"]
        b = base.get(zone_id, {})
        i = imp.get(zone_id, {})
        o = opt.get(zone_id, {})
        demand = float(o.get("demand_m3_day", zone["demand_m3_day"]))
        rows.append(
            {
                "zone_id": zone_id,
                "name": zone["name"],
                "zone_type": zone["zone_type"],
                "demand_m3_day": round(demand, 1),
                "baseline_supply_m3_day": round(float(b.get("supplied_m3_day", 0.0)), 1),
                "impacted_supply_m3_day": round(float(i.get("supplied_m3_day", 0.0)), 1),
                "optimized_supply_m3_day": round(float(o.get("supplied_m3_day", 0.0)), 1),
                "priority_weight": float(zone.get("priority_weight", 0.8)),
                "unmet_before_m3_day": round(max(0.0, demand - float(i.get("supplied_m3_day", 0.0))), 1),
                "unmet_after_m3_day": round(max(0.0, demand - float(o.get("supplied_m3_day", 0.0))), 1),
                "supply_ratio_before": round(float(i.get("supply_ratio", 0.0)), 3),
                "supply_ratio_after": round(float(o.get("supply_ratio", 0.0)), 3),
                "pressure_bar_before": float(i.get("pressure_proxy_bar", 0.0)),
                "pressure_bar_after": float(o.get("pressure_proxy_bar", 0.0)),
            }
        )
    return rows


def _build_actions(
    assets, baseline_state, impacted_state, optimized_state, context, optimized_flows
) -> list[str]:
    actions: list[str] = []

    for asset in assets:
        if asset["asset_type"] != "pump" or asset.get("status") != "standby":
            continue
        before = next((a for a in impacted_state["assets"] if a["id"] == asset["id"]), None)
        after = next((a for a in optimized_state["assets"] if a["id"] == asset["id"]), None)
        flow = optimized_state.get("pump_throughput_m3_day", {}).get(asset["id"], 0.0)
        if flow > 0.5 and (before is None or before["status"] == "standby"):
            actions.append(
                f"Activate standby pump {asset['id']} ({asset['name']}) to add {flow:,.0f} m3/day of supply capacity."
            )

    leak_pipe = context.get("leak_pipeline_id")
    if leak_pipe:
        imp_flow = next(
            (p["flow_m3_day"] for p in impacted_state["pipelines"] if p["id"] == leak_pipe), 0.0
        )
        opt_flow = optimized_flows.get(leak_pipe, 0.0)
        if opt_flow < imp_flow - 0.5:
            actions.append(
                f"Reroute flow away from leaking {leak_pipe}: flow reduced from {imp_flow:,.0f} to {opt_flow:,.0f} m3/day."
            )

    imp = {z["zone_id"]: z for z in impacted_state["zones"]}
    opt = {z["zone_id"]: z for z in optimized_state["zones"]}
    for zone_id, zone_after in opt.items():
        gain = zone_after["supplied_m3_day"] - imp.get(zone_id, {}).get("supplied_m3_day", 0.0)
        if gain > 0.5:
            actions.append(
                f"Increase {zone_after['name']} supply from {imp.get(zone_id, {}).get('supplied_m3_day', 0.0):,.0f} to {zone_after['supplied_m3_day']:,.0f} m3/day (+{gain:,.0f})."
            )

    if context["scenario_type"] in {"water_shortage", "pump_failure", "demand_surge"}:
        actions.append(
            "Allocate scarce supply using zone priority weights so critical demand is served first."
        )
    if not actions:
        actions.append("No reallocation required; baseline flow is already optimal.")
    return actions

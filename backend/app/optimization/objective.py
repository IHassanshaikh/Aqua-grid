"""Objective: maximise priority-weighted served volume above the lifeline floor."""

from __future__ import annotations


def build_objective(solver, zone_ids, demands, priorities, supply_vars):
    objective = solver.Objective()
    for zone_id in zone_ids:
        demand = float(demands.get(zone_id, 0.0))
        if demand <= 0:
            continue
        # Priority-weighted fraction of demand served.
        objective.SetCoefficient(
            supply_vars[zone_id], float(priorities.get(zone_id, 0.8)) / demand
        )
    objective.SetMaximization()
    return objective

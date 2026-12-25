"""Flow-conservation and capacity constraints for the allocation LP."""

from __future__ import annotations

import networkx as nx


def add_flow_constraints(solver, graph, edge_vars, supply_vars, source_node, source_limit):
    for node in graph.nodes:
        if node == source_node:
            outgoing = [edge_vars[data["pipeline_id"]] for _, _, data in graph.out_edges(node, data=True)]
            solver.Add(solver.Sum(outgoing) <= float(max(0.0, source_limit)))
            continue

        inflow = [
            edge_vars[data["pipeline_id"]]
            for _, _, data in graph.in_edges(node, data=True)
        ]
        outflow = [
            edge_vars[data["pipeline_id"]]
            for _, _, data in graph.out_edges(node, data=True)
        ]
        in_expr = sum(inflow) if inflow else 0.0
        out_expr = sum(outflow) if outflow else 0.0
        if node in supply_vars:
            solver.Add(in_expr - out_expr == supply_vars[node])
        else:
            solver.Add(in_expr == out_expr)

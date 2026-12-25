"""Deterministic, local explanations generated from calculated results.

No LLM is called by default (AI_PROVIDER=local). Text is assembled from
template sentences using the numbers produced by the simulation/optimization engines.
"""

from __future__ import annotations


def explain_simulation(
    scenario: dict,
    result: dict,
    zones: list[dict],
) -> dict:
    baseline = result["baseline_state"]
    impacted = result["impacted_state"]
    optimized = result.get("optimized_state")
    optimization = result.get("optimization_summary") or {}
    zone_names = {z["zone_id"]: z["name"] for z in impacted["zones"]}
    affected = [zone_names.get(z, z) for z in result.get("affected_zones", [])]
    scenario_type = scenario["scenario_type"]

    paragraphs = []
    paragraphs.append(
        f"Scenario '{scenario['name']}' simulated a {scenario_type.replace('_', ' ')} at severity "
        f"{scenario['severity']:.2f} for {scenario['duration_hours']:g} hours. "
        f"{result.get('details', {}).get('event_description', '')}"
    )

    if affected:
        supplied_after = impacted["totals"]["supplied_m3_day"]
        demand_after = impacted["totals"]["demand_m3_day"]
        paragraphs.append(
            f"Impact: total supply falls from {baseline['totals']['supplied_m3_day']:,.0f} to "
            f"{supplied_after:,.0f} m3/day against {demand_after:,.0f} m3/day of demand. "
            f"Affected zones: {', '.join(affected)}. Estimated leak loss is "
            f"{result.get('estimated_water_loss_m3', 0):,.0f} m3 and the volume deficit is "
            f"{result.get('estimated_deficit_m3', 0):,.0f} m3 over the event window."
        )
    else:
        paragraphs.append(
            f"No zone loses supply or pressure in this scenario; supply remains "
            f"{baseline['totals']['supplied_m3_day']:,.0f} m3/day."
        )

    if optimized and optimization:
        paragraphs.append(
            f"Optimized response: priority-aware allocation recovers "
            f"{optimization.get('recovered_supply_m3_day', 0):,.0f} m3/day of supply "
            f"({optimization.get('unmet_reduction_pct', 0):.0f}% reduction in unmet demand) and avoids "
            f"{optimization.get('leak_loss_avoided_m3', 0):,.0f} m3 of leak loss. "
            f"Total estimated water saved: {optimization.get('water_saved_m3', 0):,.0f} m3. "
            f"Demand served improves from {optimization.get('supply_efficiency_before_pct', 0):.1f}% "
            f"to {optimization.get('supply_efficiency_after_pct', 0):.1f}%."
        )
        actions = optimization.get("actions") or []
        if actions:
            paragraphs.append("Recommended actions: " + " ".join(actions))
    else:
        paragraphs.append(
            "Run the allocation optimizer to calculate a priority-aware response and compare it with the impacted state."
        )

    paragraphs.append(
        "Model note: results come from a deterministic capacitated-flow model and, where run, "
        "an OR-Tools linear program. Pressure is a proxy estimate, not a hydraulic simulation."
    )

    return {
        "provider": "local",
        "generator": "deterministic template from calculated results",
        "text": "\n\n".join(p for p in paragraphs if p),
    }


def summarize_dashboard(summary: dict) -> str:
    totals = summary.get("metrics", {})
    context = summary.get("context", {})
    alerts = summary.get("active_alerts", [])
    zone_health = summary.get("zone_health", [])
    at_risk = [z["name"] for z in zone_health if z["status"] != "healthy"]

    parts = [
        f"Current state ({context.get('phase', 'baseline')}): supply {totals.get('total_supply_m3_day', 0):,.0f} m3/day "
        f"against demand {totals.get('total_demand_m3_day', 0):,.0f} m3/day, serving "
        f"{totals.get('supply_efficiency_pct', 0):.1f}% of demand."
    ]
    if at_risk:
        parts.append(f"Zones needing attention: {', '.join(at_risk)}.")
    else:
        parts.append("All five AquaCity zones are currently within healthy supply and pressure thresholds.")
    if totals.get("estimated_leakage_m3", 0) > 0:
        parts.append(f"Estimated active leakage: {totals['estimated_leakage_m3']:,.0f} m3 over the event window.")
    if alerts:
        parts.append(f"{len(alerts)} active alert(s); review the alerts panel for details.")
    if context.get("scenario_name"):
        parts.append(f"Displayed state comes from scenario '{context['scenario_name']}'.")
    else:
        parts.append("No simulation is active; baseline AquaCity network state is shown.")
    parts.append("Automated rule-based summary generated from calculated network state.")
    return " ".join(parts)

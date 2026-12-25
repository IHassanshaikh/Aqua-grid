"""Sustainability analytics calculated from recorded optimized scenarios."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import SimulationResult, SimulationScenario

ASSUMPTIONS = [
    "All figures are calculated from recorded simulation and optimization results in the AquaCity database.",
    "Estimated water saved = recovered supply volume + avoided leak loss over the scenario duration.",
    "Recovered supply volume = (optimized served - impacted served) x duration_hours / 24.",
    "Leakage reduction compares modelled leak loss before and after optimized routing.",
    "Supply efficiency = supplied volume / demand (%). Allocation efficiency = priority-weighted demand served (%).",
    "Energy is estimated at 0.45 kWh per m3 pumped; it is an assumption, not metered consumption.",
    "Values are scenario-based estimates for a synthetic city, not audited utility savings.",
]


def get_sustainability(db: Session) -> dict:
    rows = (
        db.query(SimulationResult, SimulationScenario)
        .join(SimulationScenario, SimulationScenario.id == SimulationResult.scenario_id)
        .filter(SimulationResult.optimized_state.isnot(None))
        .filter(SimulationScenario.status == "optimized")
        .order_by(SimulationScenario.updated_at.desc())
        .all()
    )

    scenarios = []
    for result, scenario in rows:
        summary = result.optimization_summary or {}
        scenarios.append(
            {
                "scenario_id": scenario.id,
                "name": scenario.name,
                "scenario_type": scenario.scenario_type,
                "duration_hours": scenario.duration_hours,
                "water_saved_m3": float(summary.get("water_saved_m3", 0.0)),
                "recovered_supply_volume_m3": float(summary.get("recovered_supply_volume_m3", 0.0)),
                "leak_loss_before_m3": float(summary.get("leak_loss_before_m3", 0.0)),
                "leak_loss_after_m3": float(summary.get("leak_loss_after_m3", 0.0)),
                "leak_loss_avoided_m3": float(summary.get("leak_loss_avoided_m3", 0.0)),
                "shortage_reduction_m3": float(summary.get("shortage_reduction_m3", 0.0)),
                "unmet_before_m3_day": float(summary.get("unmet_before_m3_day", 0.0)),
                "unmet_after_m3_day": float(summary.get("unmet_after_m3_day", 0.0)),
                "unmet_reduction_pct": float(summary.get("unmet_reduction_pct", 0.0)),
                "supply_efficiency_before_pct": float(summary.get("supply_efficiency_before_pct", 0.0)),
                "supply_efficiency_after_pct": float(summary.get("supply_efficiency_after_pct", 0.0)),
                "allocation_efficiency_before_pct": float(summary.get("allocation_efficiency_before_pct", 0.0)),
                "allocation_efficiency_after_pct": float(summary.get("allocation_efficiency_after_pct", 0.0)),
                "energy_before_kwh_day": float(summary.get("energy", {}).get("impacted_kwh_day", 0.0)),
                "energy_after_kwh_day": float(summary.get("energy", {}).get("optimized_kwh_day", 0.0)),
                "created_at": scenario.updated_at.isoformat() if scenario.updated_at else None,
            }
        )

    count = len(scenarios)
    total_saved = sum(s["water_saved_m3"] for s in scenarios)
    total_leak_before = sum(s["leak_loss_before_m3"] for s in scenarios)
    total_leak_after = sum(s["leak_loss_after_m3"] for s in scenarios)
    total_leak_avoided = sum(s["leak_loss_avoided_m3"] for s in scenarios)
    total_shortage_reduction = sum(s["shortage_reduction_m3"] for s in scenarios)
    total_recovered = sum(s["recovered_supply_volume_m3"] for s in scenarios)

    def mean(key: str) -> float:
        return round(sum(s[key] for s in scenarios) / count, 1) if count else 0.0

    leakage_reduction_pct = (
        round(total_leak_avoided / total_leak_before * 100.0, 1) if total_leak_before > 0 else 0.0
    )

    return {
        "recorded_optimized_scenarios": count,
        "data_label": "Calculated from recorded AquaCity scenarios; synthetic demo values",
        "summary": {
            "estimated_water_saved_m3": round(total_saved, 1),
            "recovered_supply_volume_m3": round(total_recovered, 1),
            "leakage_reduction_pct": leakage_reduction_pct,
            "leak_loss_avoided_m3": round(total_leak_avoided, 1),
            "leak_loss_before_m3": round(total_leak_before, 1),
            "leak_loss_after_m3": round(total_leak_after, 1),
            "shortage_reduction_m3": round(total_shortage_reduction, 1),
            "supply_efficiency_before_pct": mean("supply_efficiency_before_pct"),
            "supply_efficiency_after_pct": mean("supply_efficiency_after_pct"),
            "allocation_efficiency_before_pct": mean("allocation_efficiency_before_pct"),
            "allocation_efficiency_after_pct": mean("allocation_efficiency_after_pct"),
            "energy_before_kwh_day": round(sum(s["energy_before_kwh_day"] for s in scenarios), 1),
            "energy_after_kwh_day": round(sum(s["energy_after_kwh_day"] for s in scenarios), 1),
            "energy_note": "Estimated at 0.45 kWh per m3 pumped (assumption)",
        },
        "scenarios": scenarios,
        "assumptions": ASSUMPTIONS,
    }

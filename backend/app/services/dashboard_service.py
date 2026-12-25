"""Current network state and overview dashboard aggregation."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.ai import explanation_service
from app.models import (
    Alert,
    Infrastructure,
    Pipeline,
    SimulationEvent,
    SimulationResult,
    SimulationScenario,
    WaterZone,
)
from app.services import serialization
from app.simulation.flow_calculator import evaluate_supply
from app.simulation.network_builder import build_network

CURRENT_STATUSES = ("completed", "optimized")


def _rows(db: Session):
    zones = [serialization.zone_dict(z) for z in db.query(WaterZone).order_by(WaterZone.id)]
    assets = [serialization.asset_dict(a) for a in db.query(Infrastructure).order_by(Infrastructure.id)]
    pipelines = [serialization.pipeline_dict(p) for p in db.query(Pipeline).order_by(Pipeline.id)]
    return zones, assets, pipelines


def compute_baseline(zones, assets, pipelines) -> dict:
    graph = build_network(zones, assets, pipelines)
    demands = {z["id"]: float(z["demand_m3_day"]) for z in zones}
    source_limit = sum(
        float(a.get("capacity_m3_day") or 0)
        for a in assets
        if a["asset_type"] == "treatment_plant" and a.get("status") == "active"
    )
    state, _ = evaluate_supply(
        graph, zones, assets, pipelines, demands, source_limit, label="baseline"
    )
    return state


def get_current_state(db: Session) -> tuple[dict, dict]:
    """Returns (state, meta). Uses latest active/completed scenario or live baseline."""
    latest = (
        db.query(SimulationScenario)
        .filter(SimulationScenario.status.in_(CURRENT_STATUSES))
        .order_by(SimulationScenario.updated_at.desc())
        .first()
    )
    if latest is not None:
        result = (
            db.query(SimulationResult)
            .filter(SimulationResult.scenario_id == latest.id)
            .first()
        )
        if result is not None:
            optimized = latest.status == "optimized" and result.optimized_state is not None
            state = result.optimized_state if optimized else result.impacted_state
            summary = result.optimization_summary or {}
            leak_loss = (
                summary.get("leak_loss_after_m3", 0.0)
                if optimized
                else result.estimated_water_loss_m3
            )
            deficit = (
                summary.get("unmet_after_m3_day", 0.0) * latest.duration_hours / 24.0
                if optimized
                else result.estimated_deficit_m3
            )
            meta = {
                "phase": "optimized" if optimized else "impacted",
                "scenario_id": latest.id,
                "scenario_name": latest.name,
                "scenario_type": latest.scenario_type,
                "estimated_leakage_m3": round(float(leak_loss or 0.0), 1),
                "estimated_deficit_m3": round(float(deficit or 0.0), 1),
                "result": result,
                "scenario": latest,
            }
            return state, meta

    zones, assets, pipelines = _rows(db)
    state = compute_baseline(zones, assets, pipelines)
    meta = {
        "phase": "baseline",
        "scenario_id": None,
        "scenario_name": None,
        "scenario_type": None,
        "estimated_leakage_m3": 0.0,
        "estimated_deficit_m3": 0.0,
        "result": None,
        "scenario": None,
    }
    return state, meta


def get_zone_states(db: Session) -> dict[str, dict]:
    state, _ = get_current_state(db)
    return {z["zone_id"]: z for z in state.get("zones", [])}


def list_zones(db: Session) -> dict:
    from app.models import WaterZone

    state, meta = get_current_state(db)
    state_zones = {z["zone_id"]: z for z in state["zones"]}
    zones = []
    for zone in db.query(WaterZone).order_by(WaterZone.id).all():
        row = serialization.zone_dict(zone)
        st = state_zones.get(zone.id, {})
        row["current"] = st
        zones.append(row)
    return {
        "zones": zones,
        "context": {
            "phase": meta["phase"],
            "scenario_id": meta["scenario_id"],
            "scenario_name": meta["scenario_name"],
        },
        "data_label": "AquaCity synthetic demand zones",
    }


def serialize_alert(alert: Alert) -> dict:
    return {
        "id": alert.id,
        "scenario_id": alert.scenario_id,
        "zone_id": alert.zone_id,
        "asset_id": alert.asset_id,
        "severity": alert.severity,
        "title": alert.title,
        "message": alert.message,
        "status": alert.status,
        "created_at": serialization.iso(alert.created_at),
        "resolved_at": serialization.iso(alert.resolved_at),
    }


def get_dashboard_summary(db: Session) -> dict:
    state, meta = get_current_state(db)
    totals = state["totals"]
    zones = state["zones"]

    active_alerts = (
        db.query(Alert)
        .filter(Alert.status == "active")
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .limit(10)
        .all()
    )
    active_alert_dicts = [serialize_alert(a) for a in active_alerts]

    scenarios = (
        db.query(SimulationScenario)
        .order_by(SimulationScenario.updated_at.desc(), SimulationScenario.created_at.desc())
        .limit(6)
        .all()
    )
    results = {r.scenario_id: r for r in db.query(SimulationResult).all()}
    recent_scenarios = []
    for scenario in scenarios:
        row = serialization.scenario_dict(scenario)
        result = results.get(scenario.id)
        if result:
            row["estimated_water_loss_m3"] = result.estimated_water_loss_m3
            row["affected_zones"] = result.affected_zones
            row["optimized"] = scenario.status == "optimized"
        recent_scenarios.append(row)

    events = (
        db.query(SimulationEvent)
        .order_by(SimulationEvent.created_at.desc(), SimulationEvent.id.desc())
        .limit(5)
        .all()
    )
    recent_events = [
        {
            "id": e.id,
            "scenario_id": e.scenario_id,
            "event_type": e.event_type,
            "target_asset_id": e.target_asset_id,
            "description": e.description,
            "created_at": serialization.iso(e.created_at),
        }
        for e in events
    ]

    summary = {
        "city": "AquaCity",
        "data_label": "Simulated AquaCity network — not real municipal data",
        "context": {
            "phase": meta["phase"],
            "scenario_id": meta["scenario_id"],
            "scenario_name": meta["scenario_name"],
            "scenario_type": meta["scenario_type"],
            "estimated_leakage_m3": meta["estimated_leakage_m3"],
            "estimated_deficit_m3": meta["estimated_deficit_m3"],
        },
        "metrics": {
            "total_supply_m3_day": totals["supplied_m3_day"],
            "total_demand_m3_day": totals["demand_m3_day"],
            "total_unmet_m3_day": totals["unmet_m3_day"],
            "storage_m3": totals["storage_m3"],
            "storage_capacity_m3": totals["storage_capacity_m3"],
            "estimated_leakage_m3": meta["estimated_leakage_m3"],
            "average_pressure_bar": totals["average_pressure_bar"],
            "supply_efficiency_pct": round(totals["supply_ratio"] * 100.0, 1),
            "source_limit_m3_day": totals["source_limit_m3_day"],
            "active_alert_count": len(active_alert_dicts),
        },
        "zone_health": zones,
        "supply_vs_demand": [
            {
                "zone_id": z["zone_id"],
                "name": z["name"],
                "demand_m3_day": z["demand_m3_day"],
                "supplied_m3_day": z["supplied_m3_day"],
                "unmet_m3_day": z["unmet_m3_day"],
            }
            for z in zones
        ],
        "active_alerts": active_alert_dicts,
        "recent_scenarios": recent_scenarios,
        "recent_events": recent_events,
        "assumptions": [
            "All values are calculated from the simulated AquaCity network database.",
            "Pressure is a proxy estimate in bar, not a hydraulic simulation.",
            "Leakage is zero when no leak scenario is active.",
        ],
    }
    summary["operational_summary"] = explanation_service.summarize_dashboard(summary)
    return summary

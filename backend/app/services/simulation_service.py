"""Scenario CRUD, simulation runs, optimization runs and result retrieval."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.ai import explanation_service
from app.models import (
    Alert,
    AllocationResult,
    AuditLog,
    Infrastructure,
    Pipeline,
    SimulationEvent,
    SimulationResult,
    SimulationScenario,
    WaterZone,
)
from app.optimization.allocator import optimize_allocation
from app.services import serialization
from app.services.errors import DomainError, NotFoundError
from app.simulation import impact_analyzer, scenario_runner


def _rows(db: Session) -> tuple[list[dict], list[dict], list[dict]]:
    zones = [serialization.zone_dict(z) for z in db.query(WaterZone).order_by(WaterZone.id)]
    assets = [
        serialization.asset_dict(a)
        for a in db.query(Infrastructure).order_by(Infrastructure.id)
    ]
    pipelines = [serialization.pipeline_dict(p) for p in db.query(Pipeline).order_by(Pipeline.id)]
    return zones, assets, pipelines


def _next_scenario_id(db: Session) -> str:
    ids = [row[0] for row in db.query(SimulationScenario.id).all()]
    highest = 0
    for scenario_id in ids:
        try:
            highest = max(highest, int(str(scenario_id).split("-")[-1]))
        except ValueError:
            continue
    return f"SIM-{highest + 1:03d}"


def _validate_target(db: Session, scenario_type: str, target: str | None) -> str | None:
    if scenario_type == "pipeline_leak":
        if not target or db.get(Pipeline, target) is None:
            raise NotFoundError(f"Pipeline not found: {target}")
        return target
    if scenario_type == "pump_failure":
        asset = db.get(Infrastructure, target or "")
        if asset is None or asset.asset_type != "pump":
            raise NotFoundError(f"Pump not found: {target}")
        return target
    if scenario_type == "demand_surge":
        if not target or db.get(WaterZone, target) is None:
            raise NotFoundError(f"Zone not found: {target}")
        return target
    if scenario_type == "water_shortage":
        return None
    raise DomainError(f"Unknown scenario type: {scenario_type}")


def _audit(db: Session, action: str, entity_id: str, details: dict | None = None) -> None:
    db.add(
        AuditLog(
            action=action,
            entity_type="simulation_scenario",
            entity_id=entity_id,
            details=details,
        )
    )


def _resolve_active_alerts(db: Session) -> int:
    now = datetime.now(timezone.utc)
    active = db.query(Alert).filter(Alert.status == "active").all()
    for alert in active:
        alert.status = "resolved"
        alert.resolved_at = now
    return len(active)


def create_scenario(db: Session, payload) -> dict:
    target = _validate_target(db, payload.scenario_type, payload.target_asset_id)
    scenario_id = _next_scenario_id(db)
    scenario = SimulationScenario(
        id=scenario_id,
        name=payload.name.strip(),
        scenario_type=payload.scenario_type,
        target_asset_id=target,
        severity=float(payload.severity),
        duration_hours=float(payload.duration_hours),
        status="created",
        created_by="operator",
    )
    db.add(scenario)
    db.add(
        SimulationEvent(
            scenario_id=scenario_id,
            event_type=f"{payload.scenario_type}_configured",
            target_asset_id=target,
            description=(
                f"Configured {payload.scenario_type.replace('_', ' ')}"
                f"{f' on {target}' if target else ''} at severity {payload.severity:.2f} "
                f"for {payload.duration_hours:g} hours."
            ),
            severity=float(payload.severity),
        )
    )
    _audit(db, "create_simulation", scenario_id, {"scenario_type": payload.scenario_type})
    db.commit()
    db.refresh(scenario)
    return serialization.scenario_dict(scenario)


def list_scenarios(db: Session) -> list[dict]:
    scenarios = (
        db.query(SimulationScenario)
        .order_by(SimulationScenario.updated_at.desc(), SimulationScenario.created_at.desc())
        .all()
    )
    results = {r.scenario_id: r for r in db.query(SimulationResult).all()}
    items = []
    for scenario in scenarios:
        row = serialization.scenario_dict(scenario)
        result = results.get(scenario.id)
        if result:
            row["estimated_water_loss_m3"] = result.estimated_water_loss_m3
            row["estimated_deficit_m3"] = result.estimated_deficit_m3
            row["affected_zones"] = result.affected_zones
            row["supply_before_m3_day"] = result.supply_before_m3_day
            row["supply_after_m3_day"] = result.supply_after_m3_day
            row["optimization_available"] = result.optimized_state is not None
            if result.optimized_state:
                row["optimized_total_supplied_m3_day"] = result.optimized_state["totals"][
                    "supplied_m3_day"
                ]
        items.append(row)
    return items


def get_scenario(db: Session, scenario_id: str) -> dict:
    scenario = db.get(SimulationScenario, scenario_id)
    if scenario is None:
        raise NotFoundError(f"Scenario not found: {scenario_id}")
    row = serialization.scenario_dict(scenario)
    result = (
        db.query(SimulationResult)
        .filter(SimulationResult.scenario_id == scenario_id)
        .first()
    )
    row["has_results"] = result is not None
    if result:
        row["estimated_water_loss_m3"] = result.estimated_water_loss_m3
        row["estimated_deficit_m3"] = result.estimated_deficit_m3
        row["optimization_available"] = result.optimized_state is not None
    return row


def run_scenario(db: Session, scenario_id: str) -> dict:
    scenario = db.get(SimulationScenario, scenario_id)
    if scenario is None:
        raise NotFoundError(f"Scenario not found: {scenario_id}")
    zones, assets, pipelines = _rows(db)
    try:
        outcome = scenario_runner.run_scenario(
            serialization.scenario_dict(scenario), zones, assets, pipelines
        )
    except ValueError as exc:
        raise DomainError(str(exc)) from exc

    db.query(AllocationResult).filter(AllocationResult.scenario_id == scenario_id).delete()
    db.query(SimulationResult).filter(SimulationResult.scenario_id == scenario_id).delete()
    db.flush()
    _resolve_active_alerts(db)

    baseline = outcome["baseline_state"]
    impacted = outcome["impacted_state"]
    details = {**outcome["details"], "context": outcome["context"]}
    result = SimulationResult(
        scenario_id=scenario_id,
        baseline_state=baseline,
        impacted_state=impacted,
        affected_zones=outcome["affected_zones"],
        affected_assets=outcome["affected_assets"],
        estimated_water_loss_m3=outcome["estimated_water_loss_m3"],
        estimated_deficit_m3=outcome["estimated_deficit_m3"],
        supply_before_m3_day=baseline["totals"]["supplied_m3_day"],
        supply_after_m3_day=impacted["totals"]["supplied_m3_day"],
        demand_before_m3_day=baseline["totals"]["demand_m3_day"],
        demand_after_m3_day=impacted["totals"]["demand_m3_day"],
        average_pressure_before=baseline["totals"]["average_pressure_bar"],
        average_pressure_after=impacted["totals"]["average_pressure_bar"],
        details=details,
    )
    db.add(result)

    for alert in outcome["alerts"]:
        db.add(
            Alert(
                scenario_id=scenario_id,
                zone_id=alert.get("zone_id"),
                asset_id=alert.get("asset_id"),
                severity=alert["severity"],
                title=alert["title"],
                message=alert["message"],
                status="active",
            )
        )

    scenario.status = "completed"
    scenario.parameters = outcome["context"]
    _audit(
        db,
        "run_simulation",
        scenario_id,
        {"affected_zones": outcome["affected_zones"]},
    )
    db.commit()
    return get_results(db, scenario_id)


def optimize_scenario(db: Session, scenario_id: str) -> dict:
    scenario = db.get(SimulationScenario, scenario_id)
    if scenario is None:
        raise NotFoundError(f"Scenario not found: {scenario_id}")
    result = (
        db.query(SimulationResult)
        .filter(SimulationResult.scenario_id == scenario_id)
        .first()
    )
    if result is None:
        raise DomainError("Run the simulation before calculating an optimized allocation")
    context = (result.details or {}).get("context")
    if not context:
        raise DomainError("Simulation result is missing its calculation context; re-run it")

    zones, assets, pipelines = _rows(db)
    outcome = optimize_allocation(
        zones, assets, pipelines, result.baseline_state, result.impacted_state, context
    )

    db.query(AllocationResult).filter(AllocationResult.scenario_id == scenario_id).delete()
    db.flush()
    for row in outcome["allocations"]:
        db.add(
            AllocationResult(
                scenario_id=scenario_id,
                zone_id=row["zone_id"],
                demand_m3_day=row["demand_m3_day"],
                baseline_supply_m3_day=row["baseline_supply_m3_day"],
                impacted_supply_m3_day=row["impacted_supply_m3_day"],
                optimized_supply_m3_day=row["optimized_supply_m3_day"],
                priority_weight=row["priority_weight"],
                unmet_before_m3_day=row["unmet_before_m3_day"],
                unmet_after_m3_day=row["unmet_after_m3_day"],
            )
        )
    result.optimized_state = outcome["optimized_state"]
    result.optimization_summary = outcome["summary"]
    scenario.status = "optimized"
    _audit(
        db,
        "optimize_simulation",
        scenario_id,
        {"water_saved_m3": outcome["summary"].get("water_saved_m3")},
    )
    db.commit()
    return get_results(db, scenario_id)


def reset_network(db: Session) -> dict:
    resolved = _resolve_active_alerts(db)
    scenarios = (
        db.query(SimulationScenario)
        .filter(SimulationScenario.status.in_(["completed", "optimized"]))
        .all()
    )
    for scenario in scenarios:
        scenario.status = "reset"
    db.add(
        AuditLog(
            action="reset_to_baseline",
            entity_type="network",
            entity_id="AquaCity",
            details={"resolved_alerts": resolved, "reset_scenarios": len(scenarios)},
        )
    )
    db.commit()
    return {"status": "reset", "resolved_alerts": resolved, "reset_scenarios": len(scenarios)}


def get_results(db: Session, scenario_id: str) -> dict:
    scenario = db.get(SimulationScenario, scenario_id)
    if scenario is None:
        raise NotFoundError(f"Scenario not found: {scenario_id}")
    result = (
        db.query(SimulationResult)
        .filter(SimulationResult.scenario_id == scenario_id)
        .first()
    )
    if result is None:
        raise NotFoundError(f"No results recorded for scenario: {scenario_id}")

    zones, _, _ = _rows(db)
    scenario_row = serialization.scenario_dict(scenario)
    baseline = result.baseline_state
    impacted = result.impacted_state
    optimized = result.optimized_state
    summary = result.optimization_summary
    details = result.details or {}

    explanation = explanation_service.explain_simulation(
        scenario_row,
        {
            "baseline_state": baseline,
            "impacted_state": impacted,
            "optimized_state": optimized,
            "optimization_summary": summary,
            "affected_zones": result.affected_zones,
            "estimated_water_loss_m3": result.estimated_water_loss_m3,
            "estimated_deficit_m3": result.estimated_deficit_m3,
            "details": details,
        },
        zones,
    )

    allocations = [
        {
            "zone_id": row.zone_id,
            "demand_m3_day": row.demand_m3_day,
            "baseline_supply_m3_day": row.baseline_supply_m3_day,
            "impacted_supply_m3_day": row.impacted_supply_m3_day,
            "optimized_supply_m3_day": row.optimized_supply_m3_day,
            "priority_weight": row.priority_weight,
            "unmet_before_m3_day": row.unmet_before_m3_day,
            "unmet_after_m3_day": row.unmet_after_m3_day,
        }
        for row in db.query(AllocationResult)
        .filter(AllocationResult.scenario_id == scenario_id)
        .order_by(AllocationResult.zone_id)
        .all()
    ]

    alerts = [
        {
            "id": a.id,
            "scenario_id": a.scenario_id,
            "zone_id": a.zone_id,
            "asset_id": a.asset_id,
            "severity": a.severity,
            "title": a.title,
            "message": a.message,
            "status": a.status,
            "created_at": serialization.iso(a.created_at),
        }
        for a in db.query(Alert)
        .filter(Alert.scenario_id == scenario_id)
        .order_by(Alert.id)
        .all()
    ]

    return {
        "scenario_id": scenario.id,
        "name": scenario.name,
        "status": scenario.status,
        "scenario": scenario_row,
        "affected_zones": result.affected_zones,
        "affected_assets": result.affected_assets,
        "estimated_water_loss_m3": result.estimated_water_loss_m3,
        "estimated_deficit_m3": result.estimated_deficit_m3,
        "supply_before_m3_day": result.supply_before_m3_day,
        "supply_after_m3_day": result.supply_after_m3_day,
        "demand_before_m3_day": result.demand_before_m3_day,
        "demand_after_m3_day": result.demand_after_m3_day,
        "average_pressure_before": result.average_pressure_before,
        "average_pressure_after": result.average_pressure_after,
        "optimization_available": optimized is not None,
        "baseline": baseline,
        "impacted": impacted,
        "optimized": optimized,
        "optimization": summary,
        "allocations": allocations,
        "comparison": impact_analyzer.summarize_flows(baseline, impacted, optimized),
        "explanation": explanation,
        "assumptions": details.get("assumptions", scenario_runner.ASSUMPTIONS),
        "event": details.get("event_description"),
        "leak": details.get("leak"),
        "pump": details.get("pump"),
        "duration_hours": details.get("duration_hours", scenario.duration_hours),
        "alerts": alerts,
        "created_at": serialization.iso(result.created_at),
    }


def get_explanation(db: Session, scenario_id: str) -> dict:
    data = get_results(db, scenario_id)
    return {"scenario_id": scenario_id, **data["explanation"]}

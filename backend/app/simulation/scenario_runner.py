"""Runs one deterministic scenario on the AquaCity network model."""

from __future__ import annotations

from app.simulation import impact_analyzer
from app.simulation.flow_calculator import evaluate_supply
from app.simulation.leakage_model import (
    clamp_severity,
    leak_loss_m3,
    model_pipeline_leak,
)
from app.simulation.network_builder import build_network
from app.simulation.pump_failure_model import model_pump_failure

SCENARIO_TYPES = ("pipeline_leak", "pump_failure", "water_shortage", "demand_surge")

ASSUMPTIONS = [
    "AquaCity is a synthetic city; all network, demand and sensor data are simulated.",
    "Network flows use a capacitated graph (NetworkX max flow), not a hydraulic solver.",
    "Pressure values are proxy estimates in bar derived from supply ratio, pipe utilisation and condition — not EPANET headloss results.",
    "Leak loss = baseline pipe flow x severity x 0.25 x (duration_hours / 24), assuming a constant leak rate over the event window.",
    "Supply and demand totals are daily rates (m3/day); cumulative volumes use duration_hours.",
]


def _treatment_capacity(assets: list[dict]) -> float:
    return sum(
        float(a.get("capacity_m3_day") or 0)
        for a in assets
        if a["asset_type"] == "treatment_plant" and a.get("status") == "active"
    )


def _zone_map(state: dict) -> dict[str, dict]:
    return {z["zone_id"]: z for z in state["zones"]}


def run_scenario(scenario: dict, zones: list[dict], assets: list[dict], pipelines: list[dict]) -> dict:
    scenario_type = scenario["scenario_type"]
    if scenario_type not in SCENARIO_TYPES:
        raise ValueError(f"Unknown scenario type: {scenario_type}")

    target_id = scenario.get("target_asset_id")
    severity = clamp_severity(scenario.get("severity", 0.5))
    duration_hours = float(scenario.get("duration_hours", 12))
    zone_by_id = {z["id"]: z for z in zones}
    asset_by_id = {a["id"]: a for a in assets}
    pipe_by_id = {p["id"]: p for p in pipelines}

    base_demands = {z["id"]: float(z["demand_m3_day"]) for z in zones}
    source_limit = _treatment_capacity(assets)

    baseline_graph = build_network(zones, assets, pipelines)
    baseline_state, baseline_flows = evaluate_supply(
        baseline_graph,
        zones,
        assets,
        pipelines,
        base_demands,
        source_limit,
        label="baseline",
    )

    scenario_demands = dict(base_demands)
    capacity_overrides: dict[str, float] = {}
    failed_assets: list[str] = []
    pipeline_status_overrides: dict[str, str] = {}
    asset_status_overrides: dict[str, str] = {}
    scenario_source_limit = source_limit
    leak_info: dict | None = None
    pump_info: dict | None = None
    event_description = ""
    estimated_loss_m3 = 0.0

    if scenario_type == "pipeline_leak":
        pipe = pipe_by_id.get(target_id or "")
        if pipe is None:
            raise ValueError(f"Pipeline not found: {target_id}")
        baseline_flow = float(baseline_flows.get(pipe["id"], 0.0))
        leak_info = model_pipeline_leak(pipe, baseline_flow, severity, duration_hours)
        capacity_overrides[pipe["id"]] = leak_info["effective_capacity_m3_day"]
        pipeline_status_overrides[pipe["id"]] = "leaking"
        estimated_loss_m3 = leak_info["estimated_loss_m3"]
        event_description = (
            f"{pipe['name']} ({pipe['id']}) developed a leak at severity {severity:.2f} "
            f"for {duration_hours:g} hours."
        )
    elif scenario_type == "pump_failure":
        pump = asset_by_id.get(target_id or "")
        if pump is None or pump["asset_type"] != "pump":
            raise ValueError(f"Pump not found: {target_id}")
        pump_info = model_pump_failure(pump, duration_hours)
        failed_assets.append(pump["id"])
        asset_status_overrides[pump["id"]] = "failed"
        event_description = (
            f"{pump['name']} ({pump['id']}) failed and its {pump['capacity_m3_day']:,.0f} m3/day "
            f"capacity was removed for {duration_hours:g} hours."
        )
    elif scenario_type == "water_shortage":
        scenario_source_limit = source_limit * (1.0 - severity)
        event_description = (
            f"Available source supply was reduced by {severity * 100:.0f}% "
            f"(from {source_limit:,.0f} to {scenario_source_limit:,.0f} m3/day) for {duration_hours:g} hours."
        )
    elif scenario_type == "demand_surge":
        zone = zone_by_id.get(target_id or "")
        if zone is None:
            raise ValueError(f"Zone not found: {target_id}")
        scenario_demands[zone["id"]] = scenario_demands[zone["id"]] * (1.0 + severity)
        event_description = (
            f"{zone['name']} ({zone['id']}) demand rose {severity * 100:.0f}% "
            f"from {zone['demand_m3_day']:,.0f} to {scenario_demands[zone['id']]:,.0f} m3/day "
            f"for {duration_hours:g} hours."
        )

    impacted_graph = build_network(
        zones,
        assets,
        pipelines,
        include_standby=False,
        failed_asset_ids=failed_assets,
        capacity_overrides=capacity_overrides,
    )
    impacted_state, impacted_flows = evaluate_supply(
        impacted_graph,
        zones,
        assets,
        pipelines,
        scenario_demands,
        scenario_source_limit,
        label="impacted",
        pipeline_status_overrides=pipeline_status_overrides,
        asset_status_overrides=asset_status_overrides,
    )

    affected_zones = impact_analyzer.affected_zones(baseline_state, impacted_state)
    changed_pipes = impact_analyzer.changed_pipelines(
        baseline_state, impacted_state, target_id if scenario_type == "pipeline_leak" else None
    )
    affected_assets: list[str] = []
    if target_id:
        affected_assets.append(target_id)
    for pipe_id in changed_pipes:
        if pipe_id not in affected_assets:
            affected_assets.append(pipe_id)
    for asset in assets:
        if asset["asset_type"] == "pump":
            before = next((a for a in baseline_state["assets"] if a["id"] == asset["id"]), None)
            after = next((a for a in impacted_state["assets"] if a["id"] == asset["id"]), None)
            if before and after and (
                before["status"] != after["status"]
                or abs(before.get("capacity_m3_day", 0) - after.get("capacity_m3_day", 0)) > 0
            ):
                if asset["id"] not in affected_assets:
                    affected_assets.append(asset["id"])

    unmet_after = impacted_state["totals"]["unmet_m3_day"]
    estimated_deficit_m3 = round(unmet_after * duration_hours / 24.0, 1)

    alerts = _build_alerts(
        scenario_type,
        severity,
        target_id,
        event_description,
        baseline_state,
        impacted_state,
        affected_zones,
        leak_info,
    )

    details: dict = {
        "event_description": event_description,
        "assumptions": ASSUMPTIONS,
        "leak": leak_info,
        "pump": pump_info,
        "scenario_source_limit_m3_day": round(scenario_source_limit, 1),
        "duration_hours": duration_hours,
        "severity": severity,
    }

    context = {
        "scenario_type": scenario_type,
        "target_asset_id": target_id,
        "severity": severity,
        "duration_hours": duration_hours,
        "demands": scenario_demands,
        "source_limit": scenario_source_limit,
        "capacity_overrides": capacity_overrides,
        "failed_assets": failed_assets,
        "pipeline_status_overrides": pipeline_status_overrides,
        "asset_status_overrides": asset_status_overrides,
        "leak_pipeline_id": leak_info["pipeline_id"] if leak_info else None,
        "initial_leak_loss_m3": estimated_loss_m3,
    }

    return {
        "baseline_state": baseline_state,
        "impacted_state": impacted_state,
        "baseline_flows": baseline_flows,
        "impacted_flows": impacted_flows,
        "affected_zones": affected_zones,
        "affected_assets": affected_assets,
        "estimated_water_loss_m3": round(estimated_loss_m3, 1),
        "estimated_deficit_m3": estimated_deficit_m3,
        "event_description": event_description,
        "details": details,
        "alerts": alerts,
        "context": context,
        "leak_info": leak_info,
    }


def _build_alerts(
    scenario_type: str,
    severity: float,
    target_id: str | None,
    event_description: str,
    baseline_state: dict,
    impacted_state: dict,
    affected_zones: list[str],
    leak_info: dict | None,
) -> list[dict]:
    alerts: list[dict] = []
    if scenario_type == "pipeline_leak":
        alerts.append(
            {
                "severity": "critical" if severity >= 0.5 else "warning",
                "asset_id": target_id,
                "zone_id": None,
                "title": f"Pipeline leak · {target_id}",
                "message": f"{event_description} Estimated loss {leak_info['estimated_loss_m3']:,.0f} m3 over the event window.",
            }
        )
    elif scenario_type == "pump_failure":
        alerts.append(
            {
                "severity": "critical",
                "asset_id": target_id,
                "zone_id": None,
                "title": f"Pump failure · {target_id}",
                "message": event_description,
            }
        )
    elif scenario_type == "water_shortage":
        alerts.append(
            {
                "severity": "critical" if severity >= 0.2 else "warning",
                "asset_id": None,
                "zone_id": None,
                "title": "Water shortage scenario",
                "message": event_description,
            }
        )
    elif scenario_type == "demand_surge":
        alerts.append(
            {
                "severity": "warning",
                "asset_id": None,
                "zone_id": target_id,
                "title": f"Demand surge · {target_id}",
                "message": event_description,
            }
        )

    zones_after = {z["zone_id"]: z for z in impacted_state["zones"]}
    for zone_id in affected_zones:
        zone = zones_after[zone_id]
        if zone["status"] == "critical" or zone["unmet_m3_day"] > 0:
            alerts.append(
                {
                    "severity": "critical"
                    if zone["supply_ratio"] < 0.75 or zone["pressure_proxy_bar"] < 1.5
                    else "warning",
                    "asset_id": None,
                    "zone_id": zone_id,
                    "title": f"Supply impact · {zone['name']}",
                    "message": (
                        f"{zone['name']} ({zone_id}) receives {zone['supplied_m3_day']:,.0f} of "
                        f"{zone['demand_m3_day']:,.0f} m3/day demand; estimated pressure proxy "
                        f"{zone['pressure_proxy_bar']:.2f} bar."
                    ),
                }
            )
    return alerts

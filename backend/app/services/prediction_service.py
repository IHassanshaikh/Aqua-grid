"""AI-layer orchestration: forecasting, anomaly detection and risk scoring."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.ai import demand_forecaster
from app.ai.anomaly_detector import detect_anomalies
from app.ai.risk_analyzer import analyze_infrastructure_risk
from app.ai.shortage_predictor import assess_shortage_risk
from app.models import (
    Infrastructure,
    Pipeline,
    Prediction,
    SensorReading,
    SimulationEvent,
    SimulationResult,
    WaterZone,
)
from app.services import serialization
from app.services.dashboard_service import get_current_state
from app.services.errors import NotFoundError

BASELINE_WINDOW = 48
RECENT_WINDOW = 3


def _zone_dicts(db: Session) -> list[dict]:
    return [serialization.zone_dict(z) for z in db.query(WaterZone).order_by(WaterZone.id)]


def _zone_names(db: Session) -> dict[str, str]:
    return {z.id: z.name for z in db.query(WaterZone).all()}


def get_demand_forecast(db: Session, zone_id: str | None = None) -> dict:
    forecast = demand_forecaster.forecast_next_24h(_zone_names(db))
    if zone_id:
        matched = [z for z in forecast["zones"] if z["zone_id"] == zone_id]
        if not matched:
            raise NotFoundError(f"Zone not found: {zone_id}")
        forecast = {**forecast, "zones": matched, "total_next_24h_m3": matched[0]["next_24h_total_m3"]}

    for zone in forecast["zones"]:
        db.add(
            Prediction(
                prediction_type="demand_forecast",
                zone_id=zone["zone_id"],
                value=zone["next_24h_total_m3"],
                payload={
                    "peak_hourly_m3_h": zone["peak_hourly_m3_h"],
                    "metrics": forecast["metrics"],
                },
                model_version=forecast["model_version"],
            )
        )
    db.commit()
    return forecast


def get_shortage_risk(db: Session) -> dict:
    forecast = demand_forecaster.forecast_next_24h(_zone_names(db))
    zones = _zone_dicts(db)
    state, meta = get_current_state(db)
    risk = assess_shortage_risk(zones, forecast, state)
    risk["context"] = {
        "phase": meta["phase"],
        "scenario_id": meta["scenario_id"],
        "scenario_name": meta["scenario_name"],
    }
    risk["forecast_metrics"] = forecast["metrics"]
    for row in risk["zones"]:
        db.add(
            Prediction(
                prediction_type="shortage_risk",
                zone_id=row["zone_id"],
                value=row["risk_score"],
                payload={"risk_level": row["risk_level"], "factors": row["factors"]},
                model_version="rule-based-risk-v1",
            )
        )
    db.commit()
    return risk


def get_anomalies(db: Session) -> dict:
    sensors = (
        db.query(Infrastructure)
        .filter(Infrastructure.asset_type == "sensor")
        .order_by(Infrastructure.id)
        .all()
    )
    needed = BASELINE_WINDOW + RECENT_WINDOW
    sensor_inputs = []
    for sensor in sensors:
        rows = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == sensor.id)
            .order_by(SensorReading.timestamp.desc(), SensorReading.id.desc())
            .limit(needed)
            .all()
        )
        if not rows:
            continue
        readings = [(row.timestamp, row.value) for row in reversed(rows)]
        parent = sensor.parent_asset_id or ""
        sensor_inputs.append(
            {
                "sensor_id": sensor.id,
                "sensor_type": sensor.sensor_type,
                "zone_id": parent if parent.startswith("ZONE-") else None,
                "parent_asset_id": parent,
                "unit": sensor.unit,
                "readings": readings,
            }
        )
    detected = detect_anomalies(sensor_inputs)
    detected["generated_at"] = datetime.now(timezone.utc).isoformat()
    db.add(
        Prediction(
            prediction_type="anomaly_detection",
            value=float(detected["summary"]["anomaly_count"]),
            payload=detected["summary"],
            model_version="deterministic-rules-v1",
        )
    )
    db.commit()
    return detected


def get_infrastructure_risk(db: Session) -> dict:
    zones = [serialization.zone_dict(z) for z in db.query(WaterZone).order_by(WaterZone.id)]
    assets = [
        serialization.asset_dict(a)
        for a in db.query(Infrastructure).order_by(Infrastructure.id)
    ]
    pipelines = [serialization.pipeline_dict(p) for p in db.query(Pipeline).order_by(Pipeline.id)]
    state, meta = get_current_state(db)

    event_counts: dict[str, int] = {}
    for event in db.query(SimulationEvent).all():
        if event.target_asset_id:
            event_counts[event.target_asset_id] = event_counts.get(event.target_asset_id, 0) + 1
    for result in db.query(SimulationResult).all():
        for asset_id in result.affected_assets or []:
            event_counts[asset_id] = event_counts.get(asset_id, 0) + 1

    risk = analyze_infrastructure_risk(assets, pipelines, state, event_counts)
    risk["context"] = {
        "phase": meta["phase"],
        "scenario_id": meta["scenario_id"],
        "scenario_name": meta["scenario_name"],
    }
    risk["zone_count"] = len(zones)
    db.add(
        Prediction(
            prediction_type="infrastructure_risk",
            value=float(risk["summary"]["high_or_critical"]),
            payload=risk["summary"],
            model_version="rule-based-risk-v1",
        )
    )
    db.commit()
    return risk

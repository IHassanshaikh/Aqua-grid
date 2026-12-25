"""Loads data/city JSON into the SQLite database and generates demo datasets."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.ai import demand_forecaster
from app.database import Base
from app.models import (
    Alert,
    AllocationResult,
    AuditLog,
    Infrastructure,
    Pipeline,
    Prediction,
    SensorReading,
    SimulationEvent,
    SimulationResult,
    SimulationScenario,
    User,
    WaterZone,
)
from app.seed.generate_sensor_data import generate_demand_history, generate_sensor_readings
from app.simulation.flow_calculator import evaluate_supply
from app.simulation.network_builder import build_network, find_source_node

ROOT = Path(__file__).resolve().parents[3]
CITY_DIR = ROOT / "data" / "city"
GENERATED_DIR = ROOT / "data" / "generated"


def load_city_json(city_dir: Path = CITY_DIR) -> tuple[list[dict], list[dict], list[dict]]:
    zones = json.loads((city_dir / "zones.json").read_text(encoding="utf-8"))
    assets = json.loads((city_dir / "nodes.json").read_text(encoding="utf-8"))
    pipelines = json.loads((city_dir / "pipelines.json").read_text(encoding="utf-8"))
    return zones, assets, pipelines


def validate_network(zones: list[dict], assets: list[dict], pipelines: list[dict]) -> dict:
    graph = build_network(zones, assets, pipelines)
    source = find_source_node(graph)
    if source is None:
        raise ValueError("Network has no available treatment plant source")
    demands = {z["id"]: float(z["demand_m3_day"]) for z in zones}
    state, _ = evaluate_supply(
        graph, zones, assets, pipelines, demands, 90000.0, label="validation"
    )
    total_demand = state["totals"]["demand_m3_day"]
    total_supplied = state["totals"]["supplied_m3_day"]
    if total_supplied < total_demand:
        raise ValueError(
            f"Baseline network cannot meet demand: {total_supplied} of {total_demand} m3/day"
        )
    if state["totals"]["average_pressure_bar"] <= 0:
        raise ValueError("Baseline pressure proxy must be positive")
    return {
        "source": source,
        "total_demand_m3_day": total_demand,
        "total_supplied_m3_day": total_supplied,
        "average_pressure_bar": state["totals"]["average_pressure_bar"],
    }


def seed_database(
    db: Session,
    *,
    city_dir: Path = CITY_DIR,
    generated_dir: Path = GENERATED_DIR,
    reset: bool = True,
) -> dict:
    zones, assets, pipelines = load_city_json(city_dir)
    validation = validate_network(zones, assets, pipelines)

    if reset:
        for model in (
            AllocationResult,
            SimulationResult,
            SimulationEvent,
            Alert,
            Prediction,
            SimulationScenario,
            SensorReading,
            Pipeline,
            Infrastructure,
            WaterZone,
            AuditLog,
            User,
        ):
            db.query(model).delete()
        db.commit()

    db.add(
        User(
            email="operator@aquacity.example",
            name="City Water Operator",
            role="operator",
        )
    )

    for zone in zones:
        db.add(WaterZone(**zone))
    for asset in assets:
        db.add(
            Infrastructure(
                id=asset["id"],
                name=asset["name"],
                asset_type=asset["asset_type"],
                zone_id=asset.get("zone_id"),
                parent_asset_id=asset.get("parent_asset_id"),
                sensor_type=asset.get("sensor_type"),
                unit=asset.get("unit"),
                lat=asset["lat"],
                lon=asset["lon"],
                status=asset.get("status", "active"),
                capacity_m3_day=asset.get("capacity_m3_day"),
                storage_m3=asset.get("storage_m3"),
                storage_capacity_m3=asset.get("storage_capacity_m3"),
                condition=asset.get("condition"),
                description=asset.get("description"),
            )
        )
    for pipe in pipelines:
        db.add(
            Pipeline(
                id=pipe["id"],
                name=pipe["name"],
                source_node_id=pipe["source_node_id"],
                target_node_id=pipe["target_node_id"],
                zone_id=pipe.get("target_node_id")
                if str(pipe.get("target_node_id", "")).startswith("ZONE-")
                else None,
                capacity_m3_day=pipe["capacity_m3_day"],
                length_km=pipe["length_km"],
                diameter_mm=pipe["diameter_mm"],
                condition=pipe["condition"],
                status=pipe.get("status", "active"),
                install_year=pipe.get("install_year"),
            )
        )
    db.flush()

    generated_dir.mkdir(parents=True, exist_ok=True)
    csv_path = generated_dir / "demand_history.csv"
    meta = generate_demand_history(zones, csv_path)
    metrics = demand_forecaster.train_and_save(csv_path, generated_dir / "demand_model.joblib")

    # Regenerate the same history rows in memory for sensor simulation.
    rows = []
    with csv_path.open("r", encoding="utf-8") as handle:
        import csv as csv_module

        for row in csv_module.DictReader(handle):
            rows.append(
                {
                    "timestamp": row["timestamp"],
                    "zone_id": row["zone_id"],
                    "demand_m3_h": float(row["demand_m3_h"]),
                    "temperature_c": float(row["temperature_c"]),
                }
            )
    readings = generate_sensor_readings(zones, assets, rows)
    db.bulk_save_objects(
        [
            SensorReading(
                sensor_id=r["sensor_id"],
                timestamp=r["timestamp"],
                value=r["value"],
                unit=r["unit"],
                is_simulated=True,
            )
            for r in readings
        ]
    )
    db.add(
        AuditLog(
            action="seed_aquacity",
            entity_type="database",
            entity_id="AquaCity",
            details={"zones": len(zones), "assets": len(assets), "pipelines": len(pipelines)},
        )
    )
    db.commit()

    return {
        "zones": len(zones),
        "assets": len(assets),
        "pipelines": len(pipelines),
        "sensor_readings": len(readings),
        "demand_history_rows": meta["rows"],
        "network_validation": validation,
        "forecast_metrics": metrics,
        "seeded_at": datetime.now(timezone.utc).isoformat(),
    }


def main() -> None:
    from app.database import SessionLocal, engine

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        summary = seed_database(db)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()

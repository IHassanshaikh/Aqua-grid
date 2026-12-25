"""Plain-dict serializers shared by services."""

from __future__ import annotations

from datetime import datetime

from app.models import Infrastructure, Pipeline, SimulationScenario, WaterZone


def zone_dict(zone: WaterZone) -> dict:
    return {
        "id": zone.id,
        "name": zone.name,
        "zone_type": zone.zone_type,
        "demand_m3_day": zone.demand_m3_day,
        "population": zone.population,
        "priority_weight": zone.priority_weight,
        "min_pressure_bar": zone.min_pressure_bar,
        "lat": zone.lat,
        "lon": zone.lon,
        "description": zone.description,
    }


def asset_dict(asset: Infrastructure) -> dict:
    return {
        "id": asset.id,
        "name": asset.name,
        "asset_type": asset.asset_type,
        "zone_id": asset.zone_id,
        "parent_asset_id": asset.parent_asset_id,
        "sensor_type": asset.sensor_type,
        "unit": asset.unit,
        "lat": asset.lat,
        "lon": asset.lon,
        "status": asset.status,
        "capacity_m3_day": asset.capacity_m3_day,
        "storage_m3": asset.storage_m3,
        "storage_capacity_m3": asset.storage_capacity_m3,
        "condition": asset.condition,
        "description": asset.description,
    }


def pipeline_dict(pipe: Pipeline) -> dict:
    return {
        "id": pipe.id,
        "name": pipe.name,
        "source_node_id": pipe.source_node_id,
        "target_node_id": pipe.target_node_id,
        "zone_id": pipe.zone_id,
        "capacity_m3_day": pipe.capacity_m3_day,
        "length_km": pipe.length_km,
        "diameter_mm": pipe.diameter_mm,
        "condition": pipe.condition,
        "status": pipe.status,
        "install_year": pipe.install_year,
    }


def scenario_dict(scenario: SimulationScenario) -> dict:
    return {
        "id": scenario.id,
        "name": scenario.name,
        "scenario_type": scenario.scenario_type,
        "target_asset_id": scenario.target_asset_id,
        "severity": scenario.severity,
        "duration_hours": scenario.duration_hours,
        "status": scenario.status,
        "parameters": scenario.parameters,
        "created_at": iso(scenario.created_at),
        "updated_at": iso(scenario.updated_at),
    }


def iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None

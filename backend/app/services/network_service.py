"""Network graph, GeoJSON and zone detail services."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Infrastructure, Pipeline, WaterZone
from app.services import serialization
from app.services.dashboard_service import get_current_state
from app.services.errors import NotFoundError

NETWORK_ASSET_TYPES = {"reservoir", "treatment_plant", "pump", "junction"}


def _context(meta: dict) -> dict:
    return {
        "phase": meta["phase"],
        "scenario_id": meta["scenario_id"],
        "scenario_name": meta["scenario_name"],
        "scenario_type": meta["scenario_type"],
    }


def get_network(db: Session) -> dict:
    state, meta = get_current_state(db)
    state_assets = {a["id"]: a for a in state["assets"]}
    state_zones = {z["zone_id"]: z for z in state["zones"]}
    state_pipes = {p["id"]: p for p in state["pipelines"]}

    zones = db.query(WaterZone).order_by(WaterZone.id).all()
    assets = db.query(Infrastructure).order_by(Infrastructure.id).all()
    pipes = db.query(Pipeline).order_by(Pipeline.id).all()

    nodes = []
    for zone in zones:
        row = serialization.zone_dict(zone)
        st = state_zones.get(zone.id, {})
        nodes.append(
            {
                "id": zone.id,
                "name": zone.name,
                "node_type": "zone",
                "zone_type": zone.zone_type,
                "lat": zone.lat,
                "lon": zone.lon,
                "status": st.get("status", "healthy"),
                "demand_m3_day": st.get("demand_m3_day", zone.demand_m3_day),
                "supplied_m3_day": st.get("supplied_m3_day", 0.0),
                "supply_ratio": st.get("supply_ratio", 1.0),
                "pressure_proxy_bar": st.get("pressure_proxy_bar", 0.0),
                "priority_weight": zone.priority_weight,
                "population": zone.population,
                "description": zone.description,
            }
        )
    for asset in assets:
        if asset.asset_type not in NETWORK_ASSET_TYPES:
            continue
        st = state_assets.get(asset.id, {})
        nodes.append(
            {
                "id": asset.id,
                "name": asset.name,
                "node_type": asset.asset_type,
                "lat": asset.lat,
                "lon": asset.lon,
                "status": st.get("status", asset.status),
                "capacity_m3_day": asset.capacity_m3_day,
                "storage_m3": asset.storage_m3,
                "storage_capacity_m3": asset.storage_capacity_m3,
                "condition": asset.condition,
                "description": asset.description,
            }
        )

    pipeline_rows = []
    for pipe in pipes:
        row = serialization.pipeline_dict(pipe)
        st = state_pipes.get(pipe.id, {})
        row.update(
            {
                "flow_m3_day": st.get("flow_m3_day", 0.0),
                "utilization": st.get("utilization", 0.0),
                "current_status": st.get("status", "idle"),
            }
        )
        pipeline_rows.append(row)

    return {
        "city": "AquaCity",
        "data_label": "Synthetic network data",
        "context": _context(meta),
        "source_limit_m3_day": state["totals"]["source_limit_m3_day"],
        "nodes": nodes,
        "pipelines": pipeline_rows,
    }


def get_network_geojson(db: Session) -> dict:
    network = get_network(db)
    coords = {node["id"]: (node["lon"], node["lat"]) for node in network["nodes"]}
    features = []

    for node in network["nodes"]:
        if node["node_type"] == "zone":
            lat, lon = node["lat"], node["lon"]
            dlat, dlon = 0.006, 0.007
            ring = [
                [lon - dlon, lat - dlat],
                [lon + dlon, lat - dlat],
                [lon + dlon, lat + dlat],
                [lon - dlon, lat + dlat],
                [lon - dlon, lat - dlat],
            ]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": [ring]},
                    "properties": {
                        "kind": "zone",
                        "id": node["id"],
                        "name": node["name"],
                        "zone_type": node["zone_type"],
                        "status": node["status"],
                        "demand_m3_day": node["demand_m3_day"],
                        "supplied_m3_day": node["supplied_m3_day"],
                        "supply_ratio": node["supply_ratio"],
                        "pressure_proxy_bar": node["pressure_proxy_bar"],
                        "lat": lat,
                        "lon": lon,
                    },
                }
            )
        else:
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [node["lon"], node["lat"]]},
                    "properties": {
                        "kind": "infrastructure",
                        "id": node["id"],
                        "name": node["name"],
                        "asset_type": node["node_type"],
                        "status": node["status"],
                        "capacity_m3_day": node.get("capacity_m3_day"),
                        "storage_m3": node.get("storage_m3"),
                        "storage_capacity_m3": node.get("storage_capacity_m3"),
                        "condition": node.get("condition"),
                    },
                }
            )

    for pipe in network["pipelines"]:
        source = coords.get(pipe["source_node_id"])
        target = coords.get(pipe["target_node_id"])
        if not source or not target:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": [list(source), list(target)]},
                "properties": {
                    "kind": "pipeline",
                    "id": pipe["id"],
                    "name": pipe["name"],
                    "status": pipe["current_status"],
                    "flow_m3_day": pipe["flow_m3_day"],
                    "capacity_m3_day": pipe["capacity_m3_day"],
                    "utilization": pipe["utilization"],
                    "condition": pipe["condition"],
                    "length_km": pipe["length_km"],
                    "source_node_id": pipe["source_node_id"],
                    "target_node_id": pipe["target_node_id"],
                },
            }
        )

    return {
        "type": "FeatureCollection",
        "features": features,
        "metadata": {
            "city": "AquaCity",
            "data_label": "Synthetic network geometry (not real municipal infrastructure)",
            "context": network["context"],
        },
    }


def get_zone(db: Session, zone_id: str) -> dict:
    zone = db.get(WaterZone, zone_id)
    if zone is None:
        raise NotFoundError(f"Zone not found: {zone_id}")
    state, meta = get_current_state(db)
    zone_state = next((z for z in state["zones"] if z["zone_id"] == zone_id), None)
    if zone_state is None:
        raise NotFoundError(f"Zone state not available: {zone_id}")
    state_pipes = {p["id"]: p for p in state["pipelines"]}
    pipes = (
        db.query(Pipeline)
        .filter((Pipeline.source_node_id == zone_id) | (Pipeline.target_node_id == zone_id) | (Pipeline.zone_id == zone_id))
        .order_by(Pipeline.id)
        .all()
    )
    sensors = (
        db.query(Infrastructure)
        .filter(Infrastructure.parent_asset_id == zone_id, Infrastructure.asset_type == "sensor")
        .order_by(Infrastructure.id)
        .all()
    )
    return {
        "zone": serialization.zone_dict(zone),
        "state": zone_state,
        "pipelines": [
            {**serialization.pipeline_dict(p), **state_pipes.get(p.id, {})} for p in pipes
        ],
        "sensors": [
            {
                "id": s.id,
                "name": s.name,
                "sensor_type": s.sensor_type,
                "unit": s.unit,
                "status": s.status,
            }
            for s in sensors
        ],
        "context": _context(meta),
    }

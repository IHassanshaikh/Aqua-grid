"""Infrastructure asset listing and detail services."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Infrastructure, Pipeline
from app.services import serialization
from app.services.dashboard_service import get_current_state
from app.services.errors import NotFoundError


def list_infrastructure(db: Session, asset_type: str | None = None, include_sensors: bool = False) -> dict:
    state, meta = get_current_state(db)
    state_assets = {a["id"]: a for a in state["assets"]}
    state_pipes = {p["id"]: p for p in state["pipelines"]}

    query = db.query(Infrastructure)
    if asset_type:
        query = query.filter(Infrastructure.asset_type == asset_type)
    elif not include_sensors:
        query = query.filter(Infrastructure.asset_type != "sensor")
    assets = query.order_by(Infrastructure.asset_type, Infrastructure.id).all()

    asset_rows = []
    for asset in assets:
        row = serialization.asset_dict(asset)
        st = state_assets.get(asset.id)
        if st:
            row["current_status"] = st["status"]
            row["status"] = st["status"] if st["status"] != asset.status else asset.status
        asset_rows.append(row)

    pipeline_rows = []
    for pipe in db.query(Pipeline).order_by(Pipeline.id).all():
        row = serialization.pipeline_dict(pipe)
        st = state_pipes.get(pipe.id, {})
        row["flow_m3_day"] = st.get("flow_m3_day", 0.0)
        row["utilization"] = st.get("utilization", 0.0)
        row["current_status"] = st.get("status", "idle")
        pipeline_rows.append(row)

    return {
        "assets": asset_rows,
        "pipelines": pipeline_rows,
        "context": {
            "phase": meta["phase"],
            "scenario_id": meta["scenario_id"],
            "scenario_name": meta["scenario_name"],
        },
        "data_label": "AquaCity synthetic infrastructure",
    }


def get_infrastructure(db: Session, asset_id: str) -> dict:
    state, meta = get_current_state(db)
    state_assets = {a["id"]: a for a in state["assets"]}
    state_pipes = {p["id"]: p for p in state["pipelines"]}
    context = {
        "phase": meta["phase"],
        "scenario_id": meta["scenario_id"],
        "scenario_name": meta["scenario_name"],
    }

    asset = db.get(Infrastructure, asset_id)
    if asset is not None:
        connected = (
            db.query(Pipeline)
            .filter((Pipeline.source_node_id == asset_id) | (Pipeline.target_node_id == asset_id))
            .order_by(Pipeline.id)
            .all()
        )
        children = (
            db.query(Infrastructure)
            .filter(Infrastructure.parent_asset_id == asset_id)
            .order_by(Infrastructure.id)
            .all()
        )
        return {
            "asset_type": asset.asset_type,
            "asset": {**serialization.asset_dict(asset), "current_status": state_assets.get(asset.id, {}).get("status", asset.status)},
            "state": state_assets.get(asset.id),
            "connected_pipelines": [
                {**serialization.pipeline_dict(p), **state_pipes.get(p.id, {})} for p in connected
            ],
            "child_sensors": [
                serialization.asset_dict(c) for c in children
            ],
            "context": context,
            "data_label": "AquaCity synthetic infrastructure",
        }

    pipe = db.get(Pipeline, asset_id)
    if pipe is not None:
        linked_assets = (
            db.query(Infrastructure)
            .filter(Infrastructure.id.in_([pipe.source_node_id, pipe.target_node_id]))
            .all()
        )
        return {
            "asset_type": "pipeline",
            "pipeline": {**serialization.pipeline_dict(pipe), **state_pipes.get(pipe.id, {})},
            "state": state_pipes.get(pipe.id),
            "connected_assets": [serialization.asset_dict(a) for a in linked_assets],
            "context": context,
            "data_label": "AquaCity synthetic infrastructure",
        }

    raise NotFoundError(f"Infrastructure asset not found: {asset_id}")

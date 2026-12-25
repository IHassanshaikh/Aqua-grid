"""Simulated sensor reading queries."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Infrastructure, SensorReading
from app.services import serialization


def list_readings(
    db: Session,
    sensor_id: str | None = None,
    zone_id: str | None = None,
    limit: int = 200,
) -> dict:
    query = db.query(SensorReading)
    if sensor_id:
        query = query.filter(SensorReading.sensor_id == sensor_id)
    elif zone_id:
        sensor_ids = [
            s.id
            for s in db.query(Infrastructure)
            .filter(Infrastructure.parent_asset_id == zone_id, Infrastructure.asset_type == "sensor")
            .all()
        ]
        if not sensor_ids:
            return {
                "count": 0,
                "total": 0,
                "data_label": "Simulated sensor readings (generated for AquaCity)",
                "readings": [],
            }
        query = query.filter(SensorReading.sensor_id.in_(sensor_ids))

    total = query.count()
    rows = (
        query.order_by(SensorReading.timestamp.desc(), SensorReading.id.desc())
        .limit(min(max(limit, 1), 5000))
        .all()
    )
    rows.reverse()

    sensor_meta = {}
    if rows:
        ids = {r.sensor_id for r in rows}
        for sensor in db.query(Infrastructure).filter(Infrastructure.id.in_(ids)).all():
            sensor_meta[sensor.id] = {
                "sensor_type": sensor.sensor_type,
                "unit": sensor.unit,
                "parent_asset_id": sensor.parent_asset_id,
                "name": sensor.name,
            }

    readings = []
    for row in rows:
        meta = sensor_meta.get(row.sensor_id, {})
        readings.append(
            {
                "id": row.id,
                "sensor_id": row.sensor_id,
                "sensor_name": meta.get("name"),
                "sensor_type": meta.get("sensor_type"),
                "parent_asset_id": meta.get("parent_asset_id"),
                "timestamp": serialization.iso(row.timestamp),
                "value": row.value,
                "unit": row.unit,
                "is_simulated": row.is_simulated,
            }
        )

    return {
        "count": len(readings),
        "total": total,
        "data_label": "Simulated sensor readings (generated for AquaCity)",
        "readings": readings,
    }

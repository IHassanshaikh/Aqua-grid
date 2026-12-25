from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import sensor_service

router = APIRouter(prefix="/sensors", tags=["sensors"])


@router.get("/readings")
def list_readings(
    sensor_id: str | None = Query(default=None),
    zone_id: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=5000),
    db: Session = Depends(get_db),
) -> dict:
    return sensor_service.list_readings(db, sensor_id=sensor_id, zone_id=zone_id, limit=limit)

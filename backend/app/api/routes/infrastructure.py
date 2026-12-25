from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import infrastructure_service

router = APIRouter(prefix="/infrastructure", tags=["infrastructure"])


@router.get("")
def list_infrastructure(
    asset_type: str | None = Query(default=None),
    include_sensors: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict:
    return infrastructure_service.list_infrastructure(
        db, asset_type=asset_type, include_sensors=include_sensors
    )


@router.get("/{asset_id}")
def get_infrastructure(asset_id: str, db: Session = Depends(get_db)) -> dict:
    return infrastructure_service.get_infrastructure(db, asset_id)

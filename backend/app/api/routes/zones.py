from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import dashboard_service, network_service

router = APIRouter(prefix="/zones", tags=["zones"])


@router.get("")
def list_zones(db: Session = Depends(get_db)) -> dict:
    return dashboard_service.list_zones(db)


@router.get("/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)) -> dict:
    return network_service.get_zone(db, zone_id)

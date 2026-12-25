from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import network_service

router = APIRouter(prefix="/network", tags=["network"])


@router.get("")
def get_network(db: Session = Depends(get_db)) -> dict:
    return network_service.get_network(db)


@router.get("/geojson")
def get_network_geojson(db: Session = Depends(get_db)) -> dict:
    return network_service.get_network_geojson(db)

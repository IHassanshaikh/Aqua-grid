from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import prediction_service

router = APIRouter(prefix="/predictions", tags=["predictions"])


@router.get("/demand")
def demand_forecast(
    zone_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    return prediction_service.get_demand_forecast(db, zone_id=zone_id)


@router.get("/shortage-risk")
def shortage_risk(db: Session = Depends(get_db)) -> dict:
    return prediction_service.get_shortage_risk(db)


@router.get("/anomalies")
def anomalies(db: Session = Depends(get_db)) -> dict:
    return prediction_service.get_anomalies(db)


@router.get("/risk")
def infrastructure_risk(db: Session = Depends(get_db)) -> dict:
    return prediction_service.get_infrastructure_risk(db)

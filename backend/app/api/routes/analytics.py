from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/sustainability")
def sustainability(db: Session = Depends(get_db)) -> dict:
    return analytics_service.get_sustainability(db)

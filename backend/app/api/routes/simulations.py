from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.simulation import SimulationCreate
from app.services import simulation_service

router = APIRouter(prefix="/simulations", tags=["simulations"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_simulation(payload: SimulationCreate, db: Session = Depends(get_db)) -> dict:
    return simulation_service.create_scenario(db, payload)


@router.get("")
def list_simulations(db: Session = Depends(get_db)) -> dict:
    return {"simulations": simulation_service.list_scenarios(db)}


@router.post("/reset")
def reset_to_baseline(db: Session = Depends(get_db)) -> dict:
    return simulation_service.reset_network(db)


@router.get("/{scenario_id}")
def get_simulation(scenario_id: str, db: Session = Depends(get_db)) -> dict:
    return simulation_service.get_scenario(db, scenario_id)


@router.post("/{scenario_id}/run")
def run_simulation(scenario_id: str, db: Session = Depends(get_db)) -> dict:
    return simulation_service.run_scenario(db, scenario_id)


@router.post("/{scenario_id}/optimize")
def optimize_simulation(scenario_id: str, db: Session = Depends(get_db)) -> dict:
    return simulation_service.optimize_scenario(db, scenario_id)


@router.get("/{scenario_id}/results")
def get_simulation_results(scenario_id: str, db: Session = Depends(get_db)) -> dict:
    return simulation_service.get_results(db, scenario_id)


@router.get("/{scenario_id}/explanation")
def get_simulation_explanation(scenario_id: str, db: Session = Depends(get_db)) -> dict:
    return simulation_service.get_explanation(db, scenario_id)

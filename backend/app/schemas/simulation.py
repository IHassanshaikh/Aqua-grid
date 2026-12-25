from typing import Literal

from pydantic import BaseModel, Field

ScenarioType = Literal["pipeline_leak", "pump_failure", "water_shortage", "demand_surge"]


class SimulationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    scenario_type: ScenarioType
    target_asset_id: str | None = None
    severity: float = Field(default=0.5, ge=0.0, le=1.0)
    duration_hours: float = Field(default=12.0, ge=1.0, le=168.0)


class ScenarioSummary(BaseModel):
    scenario_id: str
    status: str
    affected_zones: list[str]
    estimated_water_loss_m3: float
    supply_before_m3_day: float
    supply_after_m3_day: float
    optimization_available: bool

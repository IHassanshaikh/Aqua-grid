from pydantic import BaseModel


class SustainabilitySummary(BaseModel):
    estimated_water_saved_m3: float
    leakage_reduction_pct: float
    shortage_reduction_m3: float
    supply_efficiency_before_pct: float
    supply_efficiency_after_pct: float
    allocation_efficiency_before_pct: float
    allocation_efficiency_after_pct: float
    energy_before_kwh_day: float
    energy_after_kwh_day: float

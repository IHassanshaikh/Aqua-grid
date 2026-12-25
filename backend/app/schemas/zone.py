from pydantic import BaseModel


class ZoneSummary(BaseModel):
    id: str
    name: str
    zone_type: str
    demand_m3_day: float
    population: int
    priority_weight: float
    lat: float
    lon: float

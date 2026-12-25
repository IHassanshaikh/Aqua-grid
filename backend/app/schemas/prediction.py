from pydantic import BaseModel


class ForecastPoint(BaseModel):
    timestamp: str
    hour: int
    demand_m3_h: float
    temperature_c: float


class ZoneForecast(BaseModel):
    zone_id: str
    name: str
    next_24h_total_m3: float
    peak_hourly_m3_h: float
    hourly: list[ForecastPoint]

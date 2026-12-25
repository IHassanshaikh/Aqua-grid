from pydantic import BaseModel


class SensorReadingOut(BaseModel):
    sensor_id: str
    timestamp: str
    value: float
    unit: str
    is_simulated: bool

from pydantic import BaseModel


class InfrastructureSummary(BaseModel):
    id: str
    name: str
    asset_type: str
    status: str
    lat: float
    lon: float

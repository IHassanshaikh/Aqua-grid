from pydantic import BaseModel


class NetworkNode(BaseModel):
    id: str
    name: str
    node_type: str
    lat: float
    lon: float
    status: str

from fastapi import APIRouter

from app.api.routes import (
    alerts,
    analytics,
    dashboard,
    health,
    infrastructure,
    network,
    predictions,
    sensors,
    simulations,
    zones,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(dashboard.router)
api_router.include_router(zones.router)
api_router.include_router(infrastructure.router)
api_router.include_router(network.router)
api_router.include_router(sensors.router)
api_router.include_router(simulations.router)
api_router.include_router(predictions.router)
api_router.include_router(alerts.router)
api_router.include_router(analytics.router)

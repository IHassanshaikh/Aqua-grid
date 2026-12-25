from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    scenario_type: Mapped[str] = mapped_column(String(40), index=True)
    target_asset_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    severity: Mapped[float] = mapped_column(Float, default=0.5)
    duration_hours: Mapped[float] = mapped_column(Float, default=12)
    status: Mapped[str] = mapped_column(String(24), default="created", index=True)
    parameters: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class SimulationEvent(Base):
    __tablename__ = "simulation_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scenario_id: Mapped[str] = mapped_column(ForeignKey("simulation_scenarios.id"), index=True)
    event_type: Mapped[str] = mapped_column(String(48))
    target_asset_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    description: Mapped[str] = mapped_column(Text)
    severity: Mapped[float] = mapped_column(Float, default=0.5)
    parameters: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SimulationResult(Base):
    __tablename__ = "simulation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scenario_id: Mapped[str] = mapped_column(
        ForeignKey("simulation_scenarios.id"), unique=True, index=True
    )
    baseline_state: Mapped[dict] = mapped_column(JSON)
    impacted_state: Mapped[dict] = mapped_column(JSON)
    optimized_state: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    affected_zones: Mapped[list] = mapped_column(JSON)
    affected_assets: Mapped[list] = mapped_column(JSON)
    estimated_water_loss_m3: Mapped[float] = mapped_column(Float, default=0.0)
    estimated_deficit_m3: Mapped[float] = mapped_column(Float, default=0.0)
    supply_before_m3_day: Mapped[float] = mapped_column(Float)
    supply_after_m3_day: Mapped[float] = mapped_column(Float)
    demand_before_m3_day: Mapped[float] = mapped_column(Float)
    demand_after_m3_day: Mapped[float] = mapped_column(Float)
    average_pressure_before: Mapped[float] = mapped_column(Float)
    average_pressure_after: Mapped[float] = mapped_column(Float)
    optimization_summary: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AllocationResult(Base):
    __tablename__ = "allocation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scenario_id: Mapped[str] = mapped_column(ForeignKey("simulation_scenarios.id"), index=True)
    zone_id: Mapped[str] = mapped_column(ForeignKey("water_zones.id"), index=True)
    demand_m3_day: Mapped[float] = mapped_column(Float)
    baseline_supply_m3_day: Mapped[float] = mapped_column(Float)
    impacted_supply_m3_day: Mapped[float] = mapped_column(Float)
    optimized_supply_m3_day: Mapped[float] = mapped_column(Float)
    priority_weight: Mapped[float] = mapped_column(Float)
    unmet_before_m3_day: Mapped[float] = mapped_column(Float)
    unmet_after_m3_day: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

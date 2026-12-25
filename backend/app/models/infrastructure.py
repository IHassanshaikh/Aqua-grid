from sqlalchemy import Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Infrastructure(Base):
    __tablename__ = "infrastructure"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    asset_type: Mapped[str] = mapped_column(String(40), index=True)
    zone_id: Mapped[str | None] = mapped_column(ForeignKey("water_zones.id"), nullable=True)
    parent_asset_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    sensor_type: Mapped[str | None] = mapped_column(String(24), nullable=True)
    unit: Mapped[str | None] = mapped_column(String(24), nullable=True)
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(24), default="active")
    capacity_m3_day: Mapped[float | None] = mapped_column(Float, nullable=True)
    storage_m3: Mapped[float | None] = mapped_column(Float, nullable=True)
    storage_capacity_m3: Mapped[float | None] = mapped_column(Float, nullable=True)
    condition: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

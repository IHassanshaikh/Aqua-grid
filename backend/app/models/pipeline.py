from sqlalchemy import Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Pipeline(Base):
    __tablename__ = "pipelines"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    source_node_id: Mapped[str] = mapped_column(String(32), index=True)
    target_node_id: Mapped[str] = mapped_column(String(32), index=True)
    zone_id: Mapped[str | None] = mapped_column(ForeignKey("water_zones.id"), nullable=True)
    capacity_m3_day: Mapped[float] = mapped_column(Float)
    length_km: Mapped[float] = mapped_column(Float)
    diameter_mm: Mapped[float] = mapped_column(Float)
    condition: Mapped[float] = mapped_column(Float, default=0.8)
    status: Mapped[str] = mapped_column(String(24), default="active")
    install_year: Mapped[int | None] = mapped_column(Integer, nullable=True)

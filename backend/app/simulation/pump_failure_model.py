"""Pumping-station failure model."""

from __future__ import annotations


def model_pump_failure(pump: dict, duration_hours: float) -> dict:
    return {
        "pump_id": pump["id"],
        "failed_capacity_m3_day": float(pump.get("capacity_m3_day") or 0.0),
        "duration_hours": duration_hours,
        "note": "Pump capacity removed from the network; standby pumps are only activated by the optimizer.",
    }

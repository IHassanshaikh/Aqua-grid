"""Generates synthetic AquaCity demand history and simulated sensor readings."""

from __future__ import annotations

import csv
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ZONE_TYPE_FACTORS = {
    "Residential": {"weekday": 1.0, "weekend": 1.08},
    "Commercial": {"weekday": 1.0, "weekend": 0.78},
    "Industrial": {"weekday": 1.0, "weekend": 0.9},
    "Mixed": {"weekday": 1.0, "weekend": 1.02},
}


def hourly_shape(zone_type: str, hour: int) -> float:
    if zone_type == "Commercial":
        if 9 <= hour <= 18:
            return 1.35
        if 20 <= hour or hour <= 5:
            return 0.55
        return 0.85
    if zone_type == "Industrial":
        if 7 <= hour <= 19:
            return 1.1
        return 0.9
    if zone_type == "Mixed":
        evening = 0.3 if 18 <= hour <= 22 else 0.0
        morning = 0.2 if 6 <= hour <= 9 else 0.0
        base = 0.8 if hour <= 5 else 1.0
        return base + evening + morning
    # Residential default
    if 6 <= hour <= 9:
        return 1.25
    if 18 <= hour <= 22:
        return 1.3
    if hour <= 5:
        return 0.6
    return 1.0


def synthetic_temperature(ts: datetime, rng: random.Random) -> float:
    value = 28.0 + 5.0 * math.sin((ts.hour - 8) / 24.0 * 2 * math.pi) + rng.gauss(0, 0.8)
    return round(value, 1)


def generate_demand_history(
    zones: list[dict],
    csv_path: Path,
    *,
    end_time: datetime | None = None,
    hours: int = 30 * 24,
    seed: int = 42,
) -> dict:
    """Writes hourly synthetic demand history for all zones; returns metadata."""
    rng = random.Random(seed)
    end = (end_time or datetime.now(timezone.utc)).replace(minute=0, second=0, microsecond=0)
    start = end - timedelta(hours=hours - 1)
    rows: list[dict] = []

    for offset in range(hours):
        ts = start + timedelta(hours=offset)
        temperature = synthetic_temperature(ts, rng)
        is_weekend = ts.weekday() >= 5
        for zone in zones:
            base_hourly = zone["demand_m3_day"] / 24.0
            shape = hourly_shape(zone["zone_type"], ts.hour)
            factors = ZONE_TYPE_FACTORS.get(zone["zone_type"], {"weekday": 1.0, "weekend": 1.0})
            day_factor = factors["weekend"] if is_weekend else factors["weekday"]
            temp_factor = 1.0 + 0.018 * (temperature - 27.0)
            noise = max(0.85, min(1.15, rng.gauss(1.0, 0.035)))
            demand = max(0.0, base_hourly * shape * day_factor * temp_factor * noise)
            rows.append(
                {
                    "timestamp": ts.isoformat(),
                    "zone_id": zone["id"],
                    "demand_m3_h": round(demand, 2),
                    "temperature_c": temperature,
                }
            )

    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle, fieldnames=["timestamp", "zone_id", "demand_m3_h", "temperature_c"]
        )
        writer.writeheader()
        writer.writerows(rows)
    return {
        "rows": len(rows),
        "zones": len(zones),
        "hours": hours,
        "start": start.isoformat(),
        "end": end.isoformat(),
    }


def generate_sensor_readings(
    zones: list[dict],
    assets: list[dict],
    demand_rows: list[dict],
    *,
    reading_hours: int = 14 * 24,
    seed: int = 7,
) -> list[dict]:
    """Builds simulated sensor readings (flow m3/h, pressure bar) with injected anomalies."""
    rng = random.Random(seed)
    by_zone_hour: dict[tuple[str, str], float] = {
        (row["zone_id"], row["timestamp"]): row["demand_m3_h"] for row in demand_rows
    }
    timestamps = sorted({row["timestamp"] for row in demand_rows})[-reading_hours:]
    sensors = [a for a in assets if a["asset_type"] == "sensor"]
    readings: list[dict] = []

    pump_daily_flow = {"PUMP-01": 55000.0, "PUMP-02": 30000.0}

    for sensor in sensors:
        parent = sensor.get("parent_asset_id")
        sensor_type = sensor.get("sensor_type")
        for ts_str in timestamps:
            ts = datetime.fromisoformat(ts_str)
            if parent in pump_daily_flow:
                base = pump_daily_flow[parent] / 24.0
                value = base * max(0.85, min(1.15, rng.gauss(1.0, 0.03)))
            elif sensor_type == "flow":
                base = by_zone_hour.get((parent, ts_str))
                if base is None:
                    continue
                value = base * max(0.9, min(1.1, rng.gauss(1.0, 0.025)))
            else:
                daily = math.sin((ts.hour - 8) / 24.0 * 2 * math.pi)
                value = 3.05 + 0.12 * daily + rng.gauss(0, 0.04)
            readings.append(
                {
                    "sensor_id": sensor["id"],
                    "timestamp": ts,
                    "value": round(max(0.0, value), 2),
                    "unit": sensor.get("unit") or ("m3/h" if sensor_type == "flow" else "bar"),
                    "is_simulated": True,
                }
            )

    # Synthetic anomaly injection (clearly labelled simulated) for the anomaly detector demo.
    active_zones = {z["id"] for z in zones}
    if "ZONE-B" in active_zones:
        _inject(readings, "SEN-ZB-FLOW", [1.42, 1.38, 1.35], timestamps)
        _inject(readings, "SEN-ZB-PRES", [0.78, 0.80, 0.82], timestamps)
    if "ZONE-D" in active_zones:
        _inject(readings, "SEN-ZD-PRES", [0.82, 0.81], timestamps)
    return readings


def _inject(readings: list[dict], sensor_id: str, multipliers: list[float], timestamps: list[str]) -> None:
    latest = timestamps[-len(multipliers) :]
    by_ts = {r["timestamp"].isoformat(): r for r in readings if r["sensor_id"] == sensor_id}
    for ts_str, factor in zip(latest, multipliers):
        row = by_ts.get(ts_str)
        if row is not None:
            row["value"] = round(row["value"] * factor, 2)

"""Deterministic anomaly rules over simulated sensor readings.

Rules (explicit, no black-box model):
  * Flow spike: latest reading > 1.25 x rolling median of prior readings.
  * Unexpected flow drop: latest reading < 0.75 x rolling median.
  * Pressure drop: latest reading < 0.85 x rolling median.
  * Pressure surge: latest reading > 1.20 x rolling median.
"""

from __future__ import annotations

import statistics
from datetime import datetime

RECENT_WINDOW = 3
BASELINE_WINDOW = 48


def _fmt(value: float) -> float:
    return round(float(value), 2)


def detect_anomalies(sensors: list[dict]) -> dict:
    """sensors: [{sensor_id, sensor_type, zone_id, unit, readings: [(ts, value)] sorted asc}]"""
    anomalies: list[dict] = []
    checked = 0
    for sensor in sensors:
        readings: list[tuple[datetime, float]] = sensor.get("readings", [])
        if len(readings) < BASELINE_WINDOW + RECENT_WINDOW:
            continue
        checked += 1
        recent = readings[-RECENT_WINDOW:]
        baseline = [v for _, v in readings[-(BASELINE_WINDOW + RECENT_WINDOW):-RECENT_WINDOW]]
        median = statistics.median(baseline)
        if median <= 0:
            continue
        sensor_type = sensor.get("sensor_type", "flow")
        for ts, value in recent:
            deviation = (value - median) / median
            anomaly_type = None
            rule = None
            severity = "warning"
            if sensor_type == "flow":
                if deviation > 0.25:
                    anomaly_type = "flow_spike"
                    rule = "flow > 125% of prior 48-reading median"
                elif deviation < -0.25:
                    anomaly_type = "flow_drop"
                    rule = "flow < 75% of prior 48-reading median"
            else:
                if deviation < -0.15:
                    anomaly_type = "pressure_drop"
                    rule = "pressure < 85% of prior 48-reading median"
                elif deviation > 0.20:
                    anomaly_type = "pressure_surge"
                    rule = "pressure > 120% of prior 48-reading median"

            if anomaly_type:
                if abs(deviation) >= 0.30 or anomaly_type == "pressure_drop" and deviation <= -0.20:
                    severity = "critical"
                anomalies.append(
                    {
                        "sensor_id": sensor["sensor_id"],
                        "zone_id": sensor.get("zone_id"),
                        "sensor_type": sensor_type,
                        "anomaly_type": anomaly_type,
                        "timestamp": ts.isoformat() if hasattr(ts, "isoformat") else str(ts),
                        "observed": _fmt(value),
                        "expected_median": _fmt(median),
                        "deviation_pct": round(deviation * 100.0, 1),
                        "severity": severity,
                        "unit": sensor.get("unit"),
                        "rule": rule,
                        "data_label": "Simulated sensor reading",
                    }
                )

    anomalies.sort(key=lambda item: item["timestamp"], reverse=True)
    return {
        "anomalies": anomalies,
        "summary": {
            "sensors_checked": checked,
            "anomaly_count": len(anomalies),
            "critical_count": sum(1 for a in anomalies if a["severity"] == "critical"),
            "rule_set": "deterministic threshold rules (flow +/-25%, pressure -15%/+20%)",
            "data_label": "Simulated sensor data generated for AquaCity",
        },
    }

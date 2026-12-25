"""Deterministic pipeline-leak model (daily snapshot approximation)."""

from __future__ import annotations

LEAK_COEFFICIENT = 0.25
CAPACITY_LOSS_FACTOR = 0.6


def clamp_severity(severity: float) -> float:
    return max(0.0, min(1.0, float(severity)))


def leak_loss_m3(flow_m3_day: float, severity: float, duration_hours: float) -> float:
    """Water lost over the event window when a pipe carries `flow_m3_day`.

    loss = flow * severity * LEAK_COEFFICIENT * (duration_hours / 24)
    """
    sev = clamp_severity(severity)
    return max(0.0, flow_m3_day * sev * LEAK_COEFFICIENT * duration_hours / 24.0)


def model_pipeline_leak(
    pipeline: dict,
    baseline_flow_m3_day: float,
    severity: float,
    duration_hours: float,
) -> dict:
    sev = clamp_severity(severity)
    capacity = float(pipeline["capacity_m3_day"])
    leak_rate = baseline_flow_m3_day * sev * LEAK_COEFFICIENT
    loss = leak_loss_m3(baseline_flow_m3_day, sev, duration_hours)
    effective_capacity = capacity * (1.0 - CAPACITY_LOSS_FACTOR * sev)
    return {
        "pipeline_id": pipeline["id"],
        "baseline_flow_m3_day": round(baseline_flow_m3_day, 1),
        "leak_rate_m3_day": round(leak_rate, 1),
        "estimated_loss_m3": round(loss, 1),
        "effective_capacity_m3_day": round(effective_capacity, 1),
        "capacity_reduction_pct": round((1.0 - effective_capacity / capacity) * 100, 1)
        if capacity > 0
        else 0.0,
        "severity": sev,
        "duration_hours": duration_hours,
    }

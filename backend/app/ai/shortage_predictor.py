"""Rule-based shortage-risk scoring from forecast demand and simulated state."""

from __future__ import annotations


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def assess_shortage_risk(zones: list[dict], forecast: dict, current_state: dict) -> dict:
    state_zones = {z["zone_id"]: z for z in current_state.get("zones", [])}
    storage_total = float(current_state.get("totals", {}).get("storage_m3", 0.0))
    total_demand = float(current_state.get("totals", {}).get("demand_m3_day", 0.0))
    reserve_days = storage_total / total_demand if total_demand > 0 else 0.0
    reserve_risk = _clamp((3.0 - reserve_days) / 3.0, 0.0, 1.0) * 30.0

    forecast_by_zone = {z["zone_id"]: z for z in forecast.get("zones", [])}
    rows = []
    for zone in zones:
        zone_id = zone["id"]
        state_zone = state_zones.get(zone_id, {})
        forecast_zone = forecast_by_zone.get(zone_id, {})
        baseline_daily = float(zone["demand_m3_day"])
        forecast_total = float(forecast_zone.get("next_24h_total_m3", baseline_daily))
        growth = forecast_total / baseline_daily - 1.0 if baseline_daily > 0 else 0.0
        demand_pressure = _clamp(growth * 200.0, 0.0, 100.0)
        supply_ratio = float(state_zone.get("supply_ratio", 1.0))
        shortfall_risk = (1.0 - supply_ratio) * 100.0

        score = _clamp(0.50 * shortfall_risk + 0.25 * demand_pressure + 0.25 * reserve_risk)
        if score < 20:
            level = "low"
        elif score < 45:
            level = "moderate"
        elif score < 70:
            level = "high"
        else:
            level = "critical"

        factors = []
        if supply_ratio < 0.98:
            factors.append(f"Current supply covers {supply_ratio * 100:.0f}% of demand")
        if growth > 0.05:
            factors.append(f"Forecast demand is {growth * 100:.0f}% above baseline")
        if reserve_days < 2:
            factors.append(f"Stored water equals {reserve_days:.1f} days of demand")
        if not factors:
            factors.append("Forecast demand within baseline and supply is fully covered")

        rows.append(
            {
                "zone_id": zone_id,
                "name": zone["name"],
                "zone_type": zone["zone_type"],
                "risk_score": round(score, 1),
                "risk_level": level,
                "forecast_next_24h_m3": round(forecast_total, 1),
                "baseline_daily_demand_m3": round(baseline_daily, 1),
                "current_supply_ratio": round(supply_ratio, 3),
                "factors": factors,
            }
        )

    rows.sort(key=lambda item: item["risk_score"], reverse=True)
    overall = round(max((row["risk_score"] for row in rows), default=0.0), 1)
    return {
        "overall_risk_score": overall,
        "reserve_days": round(reserve_days, 2),
        "zones": rows,
        "method": "Rule-based score = 50% current shortfall risk + 25% forecast demand pressure + 25% storage reserve risk",
        "data_label": "Calculated from simulated network state and synthetic demand forecast",
    }

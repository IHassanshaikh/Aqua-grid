"""Infrastructure risk scoring from condition, age, status and event history."""

from __future__ import annotations

from datetime import datetime, timezone


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def _level(score: float) -> str:
    if score >= 70:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 25:
        return "moderate"
    return "low"


def analyze_infrastructure_risk(
    assets: list[dict],
    pipelines: list[dict],
    current_state: dict,
    event_counts: dict[str, int],
    current_year: int | None = None,
) -> dict:
    year = current_year or datetime.now(timezone.utc).year
    state_assets = {a["id"]: a for a in current_state.get("assets", [])}
    state_pipes = {p["id"]: p for p in current_state.get("pipelines", [])}
    rows: list[dict] = []

    for pipe in pipelines:
        pipe_id = pipe["id"]
        condition = float(pipe.get("condition", 0.8))
        condition_score = (1.0 - condition) * 55.0
        age_years = max(0, year - int(pipe.get("install_year") or year))
        age_score = _clamp(age_years / 40.0, 0.0, 1.0) * 20.0
        events = event_counts.get(pipe_id, 0)
        event_score = min(15.0, events * 5.0)
        status = state_pipes.get(pipe_id, {}).get("status", "active")
        status_score = 20.0 if status == "leaking" else (5.0 if status == "idle" else 0.0)
        score = _clamp(condition_score + age_score + event_score + status_score)
        factors = [
            f"Condition {condition:.2f}",
            f"Age {age_years} years",
        ]
        if status != "active":
            factors.append(f"Current status: {status}")
        if events:
            factors.append(f"Appears in {events} recorded scenario(s)")
        rows.append(
            {
                "asset_id": pipe_id,
                "name": pipe["name"],
                "asset_type": "pipeline",
                "risk_score": round(score, 1),
                "risk_level": _level(score),
                "condition": condition,
                "factors": factors,
            }
        )

    for asset in assets:
        if asset["asset_type"] not in {"pump", "reservoir", "treatment_plant"}:
            continue
        asset_id = asset["id"]
        condition = float(asset.get("condition") or 0.85)
        score = (1.0 - condition) * 40.0
        factors = [f"Condition {condition:.2f}"]
        state_asset = state_assets.get(asset_id, {})
        status = state_asset.get("status", asset.get("status", "active"))
        if status == "failed":
            score += 45.0
            factors.append("Simulated failure active")
        elif status == "standby" or asset.get("status") == "standby":
            score += 10.0
            factors.append("Standby unit")
        if asset["asset_type"] == "reservoir":
            capacity = float(asset.get("storage_capacity_m3") or 0)
            storage = float(state_asset.get("storage_m3") or asset.get("storage_m3") or 0)
            if capacity > 0:
                fill = storage / capacity
                score += _clamp((0.5 - fill) * 80.0, 0.0, 25.0)
                factors.append(f"Storage {fill * 100:.0f}% of capacity")
        events = event_counts.get(asset_id, 0)
        score += min(15.0, events * 5.0)
        if events:
            factors.append(f"Appears in {events} recorded scenario(s)")
        score = _clamp(score)
        rows.append(
            {
                "asset_id": asset_id,
                "name": asset["name"],
                "asset_type": asset["asset_type"],
                "risk_score": round(score, 1),
                "risk_level": _level(score),
                "condition": condition,
                "factors": factors,
            }
        )

    rows.sort(key=lambda item: item["risk_score"], reverse=True)
    return {
        "assets": rows,
        "summary": {
            "assets_assessed": len(rows),
            "high_or_critical": sum(1 for r in rows if r["risk_level"] in {"high", "critical"}),
            "method": "Rule-based score from asset condition, age, simulated status and scenario history",
        },
    }

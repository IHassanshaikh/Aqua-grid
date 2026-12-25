"""Compare baseline and impacted network states."""

from __future__ import annotations


def changed_pipelines(
    baseline_state: dict,
    impacted_state: dict,
    target_asset_id: str | None = None,
) -> list[str]:
    before = {p["id"]: p for p in baseline_state.get("pipelines", [])}
    after = {p["id"]: p for p in impacted_state.get("pipelines", [])}
    changed: list[str] = []
    if target_asset_id and target_asset_id in after:
        changed.append(target_asset_id)
    for pipe_id, pipe_after in after.items():
        pipe_before = before.get(pipe_id)
        if not pipe_before:
            continue
        delta = abs(pipe_after["flow_m3_day"] - pipe_before["flow_m3_day"])
        if delta > max(1.0, 0.05 * max(pipe_before["flow_m3_day"], 1.0)):
            if pipe_id not in changed:
                changed.append(pipe_id)
        elif pipe_after.get("status") != pipe_before.get("status") and pipe_id not in changed:
            changed.append(pipe_id)
    return changed


def affected_zones(baseline_state: dict, impacted_state: dict) -> list[str]:
    before = {z["zone_id"]: z for z in baseline_state.get("zones", [])}
    affected: list[str] = []
    for zone in impacted_state.get("zones", []):
        prior = before.get(zone["zone_id"])
        if not prior:
            continue
        lost = prior["supplied_m3_day"] - zone["supplied_m3_day"]
        pressure_drop = prior["pressure_proxy_bar"] - zone["pressure_proxy_bar"]
        if lost > 0.5 or pressure_drop >= 0.15 or zone["status"] != prior["status"]:
            affected.append(zone["zone_id"])
    return affected


def summarize_flows(
    baseline_state: dict, impacted_state: dict, optimized_state: dict | None = None
) -> list[dict]:
    before = {p["id"]: p for p in baseline_state.get("pipelines", [])}
    after = {p["id"]: p for p in impacted_state.get("pipelines", [])}
    opt = {p["id"]: p for p in optimized_state.get("pipelines", [])} if optimized_state else {}
    rows = []
    for pipe_id, pipe_after in after.items():
        pipe_before = before.get(pipe_id, {})
        row = {
            "pipeline_id": pipe_id,
            "name": pipe_after.get("name"),
            "baseline_flow_m3_day": pipe_before.get("flow_m3_day", 0.0),
            "impacted_flow_m3_day": pipe_after.get("flow_m3_day", 0.0),
            "capacity_m3_day": pipe_after.get("capacity_m3_day", 0.0),
            "impacted_status": pipe_after.get("status"),
        }
        if optimized_state is not None:
            row["optimized_flow_m3_day"] = opt.get(pipe_id, {}).get("flow_m3_day", 0.0)
        rows.append(row)
    return rows

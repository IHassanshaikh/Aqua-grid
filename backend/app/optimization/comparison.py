"""Before/after comparison between baseline, impacted and optimized states."""

from __future__ import annotations

ENERGY_KWH_PER_M3 = 0.45  # stated assumption: average pumping energy intensity

ENERGY_NOTE = (
    "Energy consumption is estimated as pumped volume x 0.45 kWh/m3 (assumed average "
    "pumping energy intensity). It is an indicative estimate, not a metered value."
)


def pump_energy_kwh_day(state: dict) -> float:
    throughput = sum((state.get("pump_throughput_m3_day") or {}).values())
    return round(float(throughput) * ENERGY_KWH_PER_M3, 1)


def weighted_service_pct(state: dict) -> float:
    weighted_demand = 0.0
    weighted_supplied = 0.0
    for zone in state.get("zones", []):
        weight = float(zone.get("priority_weight", 1.0))
        weighted_demand += weight * float(zone.get("demand_m3_day", 0.0))
        weighted_supplied += weight * float(zone.get("supplied_m3_day", 0.0))
    if weighted_demand <= 0:
        return 100.0
    return round(weighted_supplied / weighted_demand * 100.0, 1)


def compare_states(
    baseline_state: dict,
    impacted_state: dict,
    optimized_state: dict,
    *,
    duration_hours: float,
    initial_leak_loss_m3: float,
    optimized_leak_loss_m3: float,
) -> dict:
    baseline_total = float(baseline_state["totals"]["supplied_m3_day"])
    impacted_total = float(impacted_state["totals"]["supplied_m3_day"])
    optimized_total = float(optimized_state["totals"]["supplied_m3_day"])
    total_demand = float(optimized_state["totals"]["demand_m3_day"])
    unmet_before = float(impacted_state["totals"]["unmet_m3_day"])
    unmet_after = float(optimized_state["totals"]["unmet_m3_day"])

    recovered_delta = optimized_total - impacted_total
    recovered_rate = round(recovered_delta, 1) if recovered_delta > 0.5 else 0.0
    recovered_volume = recovered_rate * duration_hours / 24.0
    leak_avoided = max(0.0, initial_leak_loss_m3 - optimized_leak_loss_m3)
    water_saved_m3 = recovered_volume + leak_avoided
    shortage_reduction_m3 = max(0.0, unmet_before - unmet_after) * duration_hours / 24.0

    def pct(value: float, denom: float) -> float:
        return round(value / denom * 100.0, 1) if denom > 0 else 100.0

    return {
        "baseline_total_supplied_m3_day": round(baseline_total, 1),
        "impacted_total_supplied_m3_day": round(impacted_total, 1),
        "optimized_total_supplied_m3_day": round(optimized_total, 1),
        "total_demand_m3_day": round(total_demand, 1),
        "unmet_before_m3_day": round(unmet_before, 1),
        "unmet_after_m3_day": round(unmet_after, 1),
        "recovered_supply_m3_day": round(recovered_rate, 1),
        "recovered_supply_volume_m3": round(recovered_volume, 1),
        "leak_loss_before_m3": round(initial_leak_loss_m3, 1),
        "leak_loss_after_m3": round(optimized_leak_loss_m3, 1),
        "leak_loss_avoided_m3": round(leak_avoided, 1),
        "water_saved_m3": round(water_saved_m3, 1),
        "shortage_reduction_m3": round(shortage_reduction_m3, 1),
        "unmet_reduction_pct": round(
            (unmet_before - unmet_after) / unmet_before * 100.0, 1
        ) if unmet_before > 0 else 0.0,
        "supply_efficiency_baseline_pct": pct(baseline_total, total_demand),
        "supply_efficiency_before_pct": pct(impacted_total, total_demand),
        "supply_efficiency_after_pct": pct(optimized_total, total_demand),
        "allocation_efficiency_before_pct": weighted_service_pct(impacted_state),
        "allocation_efficiency_after_pct": weighted_service_pct(optimized_state),
        "energy": {
            "baseline_kwh_day": pump_energy_kwh_day(baseline_state),
            "impacted_kwh_day": pump_energy_kwh_day(impacted_state),
            "optimized_kwh_day": pump_energy_kwh_day(optimized_state),
            "energy_per_m3_kwh": ENERGY_KWH_PER_M3,
            "note": ENERGY_NOTE,
        },
    }

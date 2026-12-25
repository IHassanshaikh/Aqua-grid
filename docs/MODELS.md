# AquaGrid Model Notes

This document records the formulas, thresholds and assumptions behind the numbers shown in the
AquaGrid UI. Everything is calculated from the seeded synthetic AquaCity dataset and recorded
scenario results; none of it is real utility telemetry.

## 1. Network and states

- The network is built from the seeded city definitions (`data/city/*.json` and the SQLite
  tables) and evaluated with NetworkX capacities and OR-Tools linear programs.
- The dashboard, GIS map, 3D twin and infrastructure pages display one of three states:
  - **baseline** — no active scenario;
  - **impacted** — latest completed scenario (unoptimized, max-min fair water-filling LP);
  - **optimized** — latest optimized scenario (priority-weighted LP).
- The standby pump (`PUMP-03`) is excluded from the impacted network and included for
  optimization so the optimizer may restore the standby branch (`PIPE-013`, `PIPE-014`).
- `/simulations/reset` marks completed/optimized scenarios as `reset` and resolves active
  alerts, returning all pages to baseline while keeping historical records.

## 2. Scenario mechanics

For severity `s` (0–1) and duration `d` hours:

| Scenario | Change in impacted network |
| --- | --- |
| `pipeline_leak` | Leak loss = baseline pipe flow × `s` × 0.25 × `d` / 24 m³. Effective pipe capacity = capacity × (1 − 0.6 × `s`). |
| `pump_failure` | Selected pump is removed from service. |
| `water_shortage` | Source limit = 90,000 × (1 − `s`) m³/day. |
| `demand_surge` | Target zone demand = baseline demand × (1 + `s`); total demand may exceed the 90,000 m³/day source limit. |

Daily totals are rates in m³/day; volumes over the event window multiply by `d / 24`.

## 3. Allocation

### Unoptimized / impacted states — max-min fair

- If max flow can meet all demands, the NetworkX max-flow result is used.
- Otherwise a water-filling LP progressively raises every zone's served fraction together,
  freezes bottlenecked zones at what they can actually receive, and continues until all zones
  are fixed. This spreads shared shortages equitably.

### Optimized states — priority-weighted LP

- Decision variables: flow on each pipeline (bounded by effective capacity), supplied volume per
  zone (bounded by zone demand).
- Constraints: flow conservation at every node; source outflow ≤ source limit; each zone's
  supplied volume ≥ lifeline fraction × demand.
- **Lifeline fraction** is the maximum `t` such that all zones can jointly receive at least
  `t × demand` simultaneously, capped at 0.5 (50%).
- **Objective:** maximize `Σ priority_z × supplied_z / demand_z`, using each zone's priority
  weight.
- Solver: OR-Tools GLOP (CBC fallback).

## 4. Pressure proxy and zone status

```
pressure_proxy_bar = max(0, min(3.6,
    3.6 × supply_ratio − 0.55 × utilization / max(condition, 0.2)
))
```

- `supply_ratio` = supplied ÷ demand for a zone.
- `utilization` = flow on incoming zone pipeline(s) ÷ their original capacity.
- `condition` = best (maximum) condition among incoming pipelines.

This is a deterministic heuristic proxy in bar. It is **not** a hydraulic head-loss or
EPANET-style simulation.

Zone status:

- `healthy`: supply_ratio ≥ 0.98 and pressure proxy ≥ 2.2 bar
- `warning`: supply_ratio ≥ 0.75 and pressure proxy ≥ 1.5 bar
- `critical`: otherwise

## 5. Water saved, efficiency and energy

- **Recovered supply volume (m³):** `(optimized total supplied − impacted total supplied) × d / 24`.
- **Avoided leak loss (m³):** `max(0, leak_loss_before − leak_loss_after)`.
- **Estimated water saved (m³):** recovered supply volume + avoided leak loss.
- **Shortage reduction (m³):** `max(0, unmet_before − unmet_after) × d / 24`.
- **Supply efficiency:** supplied ÷ demand.
- **Allocation efficiency:** priority-weighted fraction of demand served.
- **Energy (kWh/day):** `pumped volume × 0.45`. The 0.45 kWh/m³ intensity is an assumption, not
  metered consumption. Optimized states can pump more water than impacted states to recover
  supply, so higher optimized energy is shown transparently rather than treated as savings.
- **Leakage reduction (%):** total avoided leak loss ÷ total leak loss before, across recorded
  optimized scenarios.

## 6. AI components

- **Demand forecast:** `RandomForestRegressor` trained on the generated synthetic hourly demand
  history. Features: hour, day of week, weekend flag, temperature, 1-hour lag, 24-hour lag and
  zone code. The last 48 hours per zone are held out (3,240 train / 240 test rows after
  warm-up) for MAE, RMSE and MAPE.
- **Anomaly detection:** rule-based, comparing each reading with the median of the sensor's
  prior up-to-48 readings. Flow triggers outside ±25%; pressure triggers below −15% or above
  +20%.
- **Shortage risk and infrastructure risk:** deterministic additive rule scores with factors
  shown in the UI (e.g. pressure proxy, storage ratio, capacity utilisation, condition,
  scenario pressure).
- **Explanations:** local templated text assembled from calculated results
  (`AI_PROVIDER=local`); no external LLM call is made.
- **Alerts:** generated from scenario outcomes (affected zones, failed assets, constrained
  source) with critical/warning severities. Optimizing or resetting a scenario resolves its
  active alerts; manual resolve never changes the simulated network state.

## 7. Interpretation boundaries

- AquaCity is fictional; coordinates near Karachi are a generic layout, not real assets.
- Facility capacities, sensor values, demand history and model metrics describe a synthetic
  system design.
- Scenario outputs are decision-support demonstrations of allocation trade-offs, not audited
  savings or operational instructions for a real water network.

"""End-to-end API tests for AquaCity dashboard, simulation, AI and analytics."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _reset() -> None:
    response = client.post("/api/v1/simulations/reset")
    assert response.status_code == 200


def _run_scenario(
    scenario_type: str,
    target: str | None,
    severity: float = 0.5,
    duration_hours: float = 12.0,
) -> tuple[str, dict, dict]:
    created = client.post(
        "/api/v1/simulations",
        json={
            "name": f"Test {scenario_type}",
            "scenario_type": scenario_type,
            "target_asset_id": target,
            "severity": severity,
            "duration_hours": duration_hours,
        },
    )
    assert created.status_code == 201, created.text
    scenario_id = created.json()["id"]

    run = client.post(f"/api/v1/simulations/{scenario_id}/run")
    assert run.status_code == 200, run.text
    optimized = client.post(f"/api/v1/simulations/{scenario_id}/optimize")
    assert optimized.status_code == 200, optimized.text
    return scenario_id, run.json(), optimized.json()


def test_dashboard_baseline_is_calculated_from_seeded_network() -> None:
    _reset()
    body = client.get("/api/v1/dashboard/summary").json()
    assert body["city"] == "AquaCity"
    assert body["context"]["phase"] == "baseline"
    assert body["metrics"]["total_supply_m3_day"] == 85000.0
    assert body["metrics"]["total_demand_m3_day"] == 85000.0
    assert body["metrics"]["supply_efficiency_pct"] == 100.0
    assert len(body["zone_health"]) == 5
    assert all(zone["status"] == "healthy" for zone in body["zone_health"])
    assert "simulated" in body["data_label"].lower()
    assert body["operational_summary"]


def test_zones_and_zone_detail() -> None:
    listing = client.get("/api/v1/zones")
    assert listing.status_code == 200
    zones = listing.json()["zones"]
    assert [z["id"] for z in zones] == ["ZONE-A", "ZONE-B", "ZONE-C", "ZONE-D", "ZONE-E"]
    assert sum(z["demand_m3_day"] for z in zones) == 85000

    detail = client.get("/api/v1/zones/ZONE-A")
    assert detail.status_code == 200
    body = detail.json()
    assert body["zone"]["name"] == "Northgate"
    assert body["state"]["supplied_m3_day"] == 20000.0
    assert body["sensors"]
    assert client.get("/api/v1/zones/NOPE").status_code == 404


def test_infrastructure_list_and_detail() -> None:
    listing = client.get("/api/v1/infrastructure")
    assert listing.status_code == 200
    body = listing.json()
    asset_types = {a["asset_type"] for a in body["assets"]}
    assert asset_types == {"treatment_plant", "reservoir", "pump", "junction"}
    assert len(body["pipelines"]) == 14

    pipeline = client.get("/api/v1/infrastructure/PIPE-004")
    assert pipeline.status_code == 200
    assert pipeline.json()["asset_type"] == "pipeline"

    pump = client.get("/api/v1/infrastructure/PUMP-03")
    assert pump.status_code == 200
    assert pump.json()["asset"]["status"] == "standby"
    assert client.get("/api/v1/infrastructure/NOPE").status_code == 404

    sensors = client.get("/api/v1/infrastructure?include_sensors=true").json()["assets"]
    assert any(a["asset_type"] == "sensor" for a in sensors)


def test_network_and_geojson_share_same_nodes() -> None:
    network = client.get("/api/v1/network").json()
    geojson = client.get("/api/v1/network/geojson").json()
    assert len(network["nodes"]) == 13  # 5 zones + 8 infrastructure nodes
    assert len(network["pipelines"]) == 14
    assert geojson["type"] == "FeatureCollection"
    node_ids = {n["id"] for n in network["nodes"]}
    feature_ids = {f["properties"]["id"] for f in geojson["features"]}
    assert node_ids <= feature_ids
    kinds = {f["properties"]["kind"] for f in geojson["features"]}
    assert kinds == {"zone", "infrastructure", "pipeline"}


def test_simulated_sensor_readings_exist() -> None:
    body = client.get("/api/v1/sensors/readings?zone_id=ZONE-B&limit=5").json()
    assert body["count"] == 5
    assert all(r["is_simulated"] for r in body["readings"])
    assert all(r["parent_asset_id"] == "ZONE-B" for r in body["readings"])


def test_pipeline_leak_scenario_flow_and_optimization() -> None:
    _reset()
    scenario_id, run, optimized = _run_scenario("pipeline_leak", "PIPE-004", 0.65, 12)
    assert scenario_id == "SIM-001"

    assert run["status"] == "completed"
    assert optimized["status"] == "optimized"
    assert run["estimated_water_loss_m3"] > 0
    assert run["estimated_deficit_m3"] > 0
    assert run["supply_before_m3_day"] == 85000.0
    assert run["supply_after_m3_day"] < 85000.0
    assert set(run["affected_zones"]) == {"ZONE-A", "ZONE-B", "ZONE-C", "ZONE-D", "ZONE-E"}
    # Leak pipe is flagged and its effective capacity falls by 60% * severity.
    leak = run["leak"]
    assert leak["pipeline_id"] == "PIPE-004"
    assert abs(leak["effective_capacity_m3_day"] - 60000 * (1 - 0.6 * 0.65)) < 0.5

    summary = optimized["optimization"]
    assert optimized["optimization_available"] is True
    assert summary["optimized_total_supplied_m3_day"] > run["supply_after_m3_day"]
    assert summary["water_saved_m3"] > 0
    assert summary["supply_efficiency_after_pct"] > summary["supply_efficiency_before_pct"]
    assert summary["energy"]["energy_per_m3_kwh"] == 0.45
    assert len(optimized["allocations"]) == 5
    assert "local" in optimized["explanation"]["provider"]
    assert optimized["explanation"]["text"]

    # Dashboard now reflects the latest optimized state and active alerts.
    dashboard = client.get("/api/v1/dashboard/summary").json()
    assert dashboard["context"]["phase"] == "optimized"
    assert dashboard["context"]["scenario_id"] == scenario_id
    assert dashboard["metrics"]["total_supply_m3_day"] == summary["optimized_total_supplied_m3_day"]
    assert dashboard["metrics"]["estimated_leakage_m3"] == summary["leak_loss_after_m3"]

    alerts = client.get("/api/v1/alerts").json()
    assert alerts["active_count"] > 0
    assert any(a["asset_id"] == "PIPE-004" for a in alerts["alerts"])

    # Reset returns everything to live baseline and resolves alerts.
    reset = client.post("/api/v1/simulations/reset").json()
    assert reset["resolved_alerts"] == alerts["active_count"]
    baseline = client.get("/api/v1/dashboard/summary").json()
    assert baseline["context"]["phase"] == "baseline"
    assert client.get("/api/v1/alerts").json()["active_count"] == 0


def test_pump_failure_recovers_supply_via_standby_pump() -> None:
    _reset()
    _, run, optimized = _run_scenario("pump_failure", "PUMP-02", 1.0, 12)
    assert run["supply_after_m3_day"] == 60000.0
    assert "PUMP-02" in run["affected_assets"]
    summary = optimized["optimization"]
    # Standby PUMP-03 adds up to 15,000 m3/day, recovering 15,000 of daily supply.
    assert summary["optimized_total_supplied_m3_day"] == 75000.0
    assert summary["recovered_supply_m3_day"] == 15000.0
    assert any("PUMP-03" in action for action in summary["actions"])
    _reset()


def test_water_shortage_and_demand_surge_are_bounded() -> None:
    _reset()
    _, run, optimized = _run_scenario("water_shortage", None, 0.25, 24)
    assert abs(run["supply_after_m3_day"] - 67500.0) < 1.0
    assert abs(run["estimated_deficit_m3"] - 17500.0) < 1.0
    assert optimized["optimized"]["totals"]["source_limit_m3_day"] == 67500.0
    _reset()

    _, run, optimized = _run_scenario("demand_surge", "ZONE-D", 0.3, 12)
    assert run["demand_after_m3_day"] == 91600.0
    assert run["supply_after_m3_day"] == 90000.0
    assert optimized["optimized"]["totals"]["supplied_m3_day"] <= 90000.0
    _reset()


def test_prediction_endpoints() -> None:
    forecast = client.get("/api/v1/predictions/demand").json()
    assert len(forecast["zones"]) == 5
    assert all(len(z["hourly"]) == 24 for z in forecast["zones"])
    assert forecast["metrics"]["mape_pct"] < 15.0
    assert forecast["total_next_24h_m3"] == round(
        sum(z["next_24h_total_m3"] for z in forecast["zones"]), 1
    )

    anomalies = client.get("/api/v1/predictions/anomalies").json()
    assert anomalies["summary"]["anomaly_count"] > 0
    assert any(a["sensor_id"] == "SEN-ZB-FLOW" for a in anomalies["anomalies"])
    assert all(a["data_label"] == "Simulated sensor reading" for a in anomalies["anomalies"])

    shortage = client.get("/api/v1/predictions/shortage-risk").json()
    assert len(shortage["zones"]) == 5
    assert 0 <= shortage["overall_risk_score"] <= 100

    infrastructure = client.get("/api/v1/predictions/risk").json()
    assert infrastructure["summary"]["assets_assessed"] >= 14
    assert all(0 <= a["risk_score"] <= 100 for a in infrastructure["assets"])


def test_sustainability_analytics_uses_recorded_optimized_scenarios() -> None:
    _reset()
    client.post(
        "/api/v1/simulations",
        json={
            "name": "Analytics leak",
            "scenario_type": "pipeline_leak",
            "target_asset_id": "PIPE-004",
            "severity": 0.65,
            "duration_hours": 12,
        },
    )
    client.post("/api/v1/simulations/SIM-001/run")
    client.post("/api/v1/simulations/SIM-001/optimize")

    analytics = client.get("/api/v1/analytics/sustainability").json()
    assert analytics["recorded_optimized_scenarios"] == 1
    row = analytics["scenarios"][0]
    assert row["water_saved_m3"] > 0
    assert row["leak_loss_after_m3"] < row["leak_loss_before_m3"]
    assert analytics["summary"]["estimated_water_saved_m3"] == row["water_saved_m3"]
    assert analytics["assumptions"]
    _reset()


def test_simulation_validation_and_error_handling() -> None:
    _reset()
    # Leak needs a valid pipeline.
    bad_target = client.post(
        "/api/v1/simulations",
        json={
            "name": "Bad target",
            "scenario_type": "pipeline_leak",
            "target_asset_id": "PIPE-999",
        },
    )
    assert bad_target.status_code == 404

    # Pump failure requires a pump, not a pipeline.
    wrong_type = client.post(
        "/api/v1/simulations",
        json={"name": "Wrong asset", "scenario_type": "pump_failure", "target_asset_id": "PIPE-001"},
    )
    assert wrong_type.status_code == 404

    # Schema validation rejects out-of-range severity.
    invalid = client.post(
        "/api/v1/simulations",
        json={"name": "Bad severity", "scenario_type": "water_shortage", "severity": 2},
    )
    assert invalid.status_code == 422

    # Optimizing before running returns a clear domain error.
    created = client.post(
        "/api/v1/simulations",
        json={"name": "Not run yet", "scenario_type": "water_shortage", "severity": 0.2},
    ).json()
    early = client.post(f"/api/v1/simulations/{created['id']}/optimize")
    assert early.status_code == 400
    assert client.get("/api/v1/simulations/NOPE").status_code == 404
    _reset()

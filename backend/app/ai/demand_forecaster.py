"""Scikit-learn demand forecasting trained on synthetic AquaCity history."""

from __future__ import annotations

import csv
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

ROOT = Path(__file__).resolve().parents[3]
GENERATED_DIR = ROOT / "data" / "generated"
HISTORY_CSV = GENERATED_DIR / "demand_history.csv"
MODEL_PATH = GENERATED_DIR / "demand_model.joblib"

MODEL_VERSION = "random-forest-v1"
FEATURES = ["hour", "day_of_week", "is_weekend", "temperature_c", "lag_1h", "lag_24h", "zone_code"]


def _zone_code(zone_id: str) -> int:
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    suffix = zone_id.split("-")[-1]
    return letters.index(suffix[0]) if suffix and suffix[0] in letters else 0


def load_history(csv_path: Path | None = None) -> dict[str, list[dict]]:
    csv_path = csv_path or HISTORY_CSV
    series: dict[str, list[dict]] = {}
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            series.setdefault(row["zone_id"], []).append(
                {
                    "timestamp": datetime.fromisoformat(row["timestamp"]),
                    "demand_m3_h": float(row["demand_m3_h"]),
                    "temperature_c": float(row["temperature_c"]),
                }
            )
    for rows in series.values():
        rows.sort(key=lambda item: item["timestamp"])
    return series


def _feature_row(hour: int, weekday: int, temperature: float, lag1: float, lag24: float, zone: str) -> list[float]:
    return [
        float(hour),
        float(weekday),
        1.0 if weekday >= 5 else 0.0,
        float(temperature),
        float(lag1),
        float(lag24),
        float(_zone_code(zone)),
    ]


def _build_dataset(series: dict[str, list[dict]]):
    features: list[list[float]] = []
    targets: list[float] = []
    timestamps: list[datetime] = []
    zone_order: list[str] = []
    for zone_id, rows in series.items():
        for index in range(24, len(rows)):
            row = rows[index]
            ts = row["timestamp"]
            features.append(
                _feature_row(
                    ts.hour,
                    ts.weekday(),
                    row["temperature_c"],
                    rows[index - 1]["demand_m3_h"],
                    rows[index - 24]["demand_m3_h"],
                    zone_id,
                )
            )
            targets.append(row["demand_m3_h"])
            timestamps.append(ts)
            zone_order.append(zone_id)
    return np.array(features), np.array(targets), timestamps, zone_order


def train_and_save(
    csv_path: Path = HISTORY_CSV, model_path: Path = MODEL_PATH
) -> dict:
    if not csv_path.exists():
        raise FileNotFoundError(
            f"Demand history not found at {csv_path}. Run the AquaCity seed script first."
        )
    series = load_history(csv_path)
    timestamps_sorted = sorted({row["timestamp"] for rows in series.values() for row in rows})
    split_time = timestamps_sorted[-48]  # last 48 hours held out for validation

    train_rows = []
    test_rows = []
    for zone_id, rows in series.items():
        for index in range(24, len(rows)):
            row = rows[index]
            ts = row["timestamp"]
            sample = (
                _feature_row(
                    ts.hour,
                    ts.weekday(),
                    row["temperature_c"],
                    rows[index - 1]["demand_m3_h"],
                    rows[index - 24]["demand_m3_h"],
                    zone_id,
                ),
                row["demand_m3_h"],
            )
            (test_rows if ts >= split_time else train_rows).append(sample)

    x_train = np.array([row[0] for row in train_rows])
    y_train = np.array([row[1] for row in train_rows])
    x_test = np.array([row[0] for row in test_rows])
    y_test = np.array([row[1] for row in test_rows])

    model = RandomForestRegressor(
        n_estimators=60, max_depth=12, min_samples_leaf=2, random_state=42, n_jobs=1
    )
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    mae = float(mean_absolute_error(y_test, predictions))
    rmse = float(math.sqrt(mean_squared_error(y_test, predictions)))
    mape = float(np.mean(np.abs((y_test - predictions) / np.maximum(y_test, 1e-6))) * 100.0)

    last_rows = {
        zone_id: {
            "history": [row["demand_m3_h"] for row in rows[-24:]],
            "last_timestamp": rows[-1]["timestamp"].isoformat(),
            "last_temperature_c": rows[-1]["temperature_c"],
        }
        for zone_id, rows in series.items()
    }

    bundle = {
        "model": model,
        "version": MODEL_VERSION,
        "metrics": {
            "model": "RandomForestRegressor",
            "mae_m3_h": round(mae, 2),
            "rmse_m3_h": round(rmse, 2),
            "mape_pct": round(mape, 2),
            "train_rows": len(train_rows),
            "test_rows": len(test_rows),
            "features": FEATURES,
            "holdout_hours": 48,
        },
        "last_rows": last_rows,
        "data_label": "Synthetic AquaCity demand history",
    }
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, model_path)
    return bundle["metrics"]


def _load_bundle(model_path: Path | None = None, csv_path: Path | None = None) -> dict:
    model_path = model_path or MODEL_PATH
    csv_path = csv_path or HISTORY_CSV
    if not model_path.exists():
        if not csv_path.exists():
            raise FileNotFoundError("No demand history or trained model; run the seed script.")
        train_and_save(csv_path, model_path)
    return joblib.load(model_path)


def _forecast_temperature(ts: datetime) -> float:
    return round(27.5 + 5.0 * math.sin((ts.hour - 8) / 24.0 * 2 * math.pi), 1)


def forecast_next_24h(zone_names: dict[str, str] | None = None) -> dict:
    bundle = _load_bundle()
    model: RandomForestRegressor = bundle["model"]
    zone_names = zone_names or {}
    zones_out = []
    total = 0.0

    for zone_id, info in bundle["last_rows"].items():
        history: list[float] = list(info["history"])
        last_ts = datetime.fromisoformat(info["last_timestamp"])
        last_temp = float(info["last_temperature_c"])
        hourly = []
        for step in range(1, 25):
            ts = last_ts + timedelta(hours=step)
            temp = _forecast_temperature(ts)
            lag1 = history[-1]
            lag24 = history[-24] if len(history) >= 24 else history[0]
            features = np.array(
                [_feature_row(ts.hour, ts.weekday(), temp, lag1, lag24, zone_id)]
            )
            predicted = max(0.0, float(model.predict(features)[0]))
            history.append(predicted)
            hourly.append(
                {
                    "timestamp": ts.isoformat(),
                    "hour": ts.hour,
                    "demand_m3_h": round(predicted, 1),
                    "temperature_c": temp,
                }
            )
        zone_total = round(sum(point["demand_m3_h"] for point in hourly), 1)
        total += zone_total
        zones_out.append(
            {
                "zone_id": zone_id,
                "name": zone_names.get(zone_id, zone_id),
                "next_24h_total_m3": zone_total,
                "peak_hourly_m3_h": round(max(point["demand_m3_h"] for point in hourly), 1),
                "hourly": hourly,
            }
        )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_version": bundle["version"],
        "model": "RandomForestRegressor (scikit-learn)",
        "data_label": bundle["data_label"],
        "metrics": bundle["metrics"],
        "zones": zones_out,
        "total_next_24h_m3": round(total, 1),
        "note": "Forecast trained on synthetic hourly demand; hourly values are m3/h and daily totals are m3/day equivalents.",
    }

<p align="center">
  <img src="docs/screenshots/banner.png" alt="AquaGrid — AI-Powered Urban Water Intelligence & Digital Twin" width="100%" />
</p>

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-0b1b2b?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-0b1b2b?style=flat-square&logo=react&logoColor=61dafb" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-0b1b2b?style=flat-square&logo=typescript&logoColor=3178c6" alt="TypeScript" /></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-REST_API-0b1b2b?style=flat-square&logo=fastapi&logoColor=22d3ee" alt="FastAPI" /></a>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.11+-0b1b2b?style=flat-square&logo=python&logoColor=ffd43b" alt="Python 3.11+" /></a>
  <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-SQLAlchemy-0b1b2b?style=flat-square&logo=sqlite&logoColor=61dafb" alt="SQLite + SQLAlchemy" /></a>
  <a href="https://developers.google.com/optimization"><img src="https://img.shields.io/badge/Optimizer-OR--Tools-0b1b2b?style=flat-square&logo=google&logoColor=22d3ee" alt="OR-Tools" /></a>
  <a href="https://scikit-learn.org/"><img src="https://img.shields.io/badge/AI-scikit--learn-0b1b2b?style=flat-square&logo=scikitlearn&logoColor=f7931e" alt="scikit-learn" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22d3ee?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>See the network. Predict the problem. Optimize every drop.</strong><br/>
  A full-stack water intelligence workspace for a synthetic demo city — <em>AquaCity</em>.
</p>

---

**AquaGrid** brings a live network dashboard, a Leaflet GIS map, a PlayCanvas 3D digital twin,
scenario simulation, a priority-aware water-allocation optimizer, scikit-learn demand and risk
analytics, and sustainability accounting together in one engineering-focused workspace.

> [!NOTE]
> **Synthetic data only.** AquaCity is fictional. Zones, facilities, sensor readings, demand
> history, forecasts and scenario results are generated for demonstration. Network flows are
> capacitated graph/LP calculations, pressure is a heuristic proxy in bar (not a hydraulic
> solver), and energy use is an explicit assumption. Nothing here is real municipal data or
> operational advice for a real water utility.

## ✨ Highlights

- **Live operations overview** — baseline, impacted and optimized network KPIs, supply vs demand
  by zone, zone health, recent scenarios, events and active alerts.
- **Digital Twin** — an interactive PlayCanvas 3D city built from the same `/network` state as
  the rest of the app, with orbit, zoom, layer toggles and click-to-inspect.
- **GIS map** — a Leaflet dark-basemap view with zone polygons, facility markers, pipelines,
  layer filters and a feature inspector.
- **Scenario simulation** — configure and run pipeline leaks, pump failures, water shortages and
  demand surges, then compare impacted vs optimized outcomes in detail.
- **Priority-aware optimization** — OR-Tools linear programming that restores standby capacity,
  enforces a joint lifeline floor and maximizes priority-weighted demand served.
- **AI intelligence** — 24-hour RandomForest demand forecasts, model metrics, shortage risk,
  anomaly rules and infrastructure risk ranking.
- **Sustainability** — cumulative water saved, leakage reduction, supply/allocation efficiency
  and energy estimates across all recorded optimized scenarios.
- **Alerts & inventory** — simulation-generated alerts with manual resolve, plus a searchable
  facility and pipeline inventory with per-asset detail pages.

## 🖼️ Inside AquaGrid

### Overview — the whole network at a glance

![AquaGrid Overview dashboard](docs/screenshots/overview.png)

*Live KPIs, supply vs demand by zone, zone health thresholds, scenario history and active alerts.*

### Digital Twin — AquaCity in 3D

![AquaGrid Digital Twin](docs/screenshots/digital-twin.png)

*A procedural PlayCanvas model driven by the backend network state. Building height encodes
supply ratio, pipe thickness encodes utilisation, and glowing dots show flow direction.*

### GIS Map — the same network, geospatial view

![AquaGrid GIS Map](docs/screenshots/gis-map.png)

*27 features across demand zones, facilities and pipelines with layer switches and an inspector.
Basemap tiles © OpenStreetMap contributors / CARTO.*

### Simulation — configure an event, run it, compare outcomes

![AquaGrid Simulation workbench](docs/screenshots/simulation.png)

*The scenario builder for pipeline leaks, pump failures, water shortages and demand surges.*

![AquaGrid scenario detail](docs/screenshots/simulation-detail.png)

*Every scenario stores its baseline, impacted and optimized states — here a 75% leak on
`PIPE-001` for 12 hours.*

![AquaGrid priority-aware optimization](docs/screenshots/simulation-optimization.png)

*Zone supply before/after alongside the optimizer's water saved, shortage reduction, efficiency
and recommended actions.*

### AI Intelligence — forecasts, anomalies and risk

![AquaGrid AI Intelligence](docs/screenshots/ai-intelligence.png)

*24-hour demand forecasts from a scikit-learn RandomForestRegressor, held-out metrics, sensor
anomalies, shortage risk and infrastructure risk ranking — with every method shown explicitly.*

### Sustainability — what optimization adds up to

![AquaGrid Sustainability](docs/screenshots/sustainability.png)

*Cumulative water saved, leakage reduction, efficiency gains and energy estimates from recorded
optimized scenarios.*

### Alerts & Infrastructure

| Alerts | Infrastructure |
| :---: | :---: |
| [![AquaGrid Alerts](docs/screenshots/alerts.png)](docs/screenshots/alerts.png) | [![AquaGrid Infrastructure](docs/screenshots/infrastructure.png)](docs/screenshots/infrastructure.png) |
| Simulation-generated alerts with severity/status filters and manual resolve | Searchable facility and pipeline inventory with per-asset detail pages |

## 🏗️ Architecture

The frontend talks only to the FastAPI REST API; SQLAlchemy over SQLite
(`backend/aquagrid.db`) is the single source of truth. The GIS map and 3D city both consume the
active backend network state.

```mermaid
flowchart LR
    subgraph Client["Frontend · Next.js 16 · React 19 · Tailwind v4"]
        UI["Dashboard · Simulation · AI · Sustainability"]
        GIS["Leaflet GIS Map"]
        Twin["PlayCanvas 3D Digital Twin"]
    end

    API["FastAPI REST API · /api/v1"]

    subgraph Services["Backend services"]
        Sim["Simulation engine · NetworkX"]
        Opt["Allocation optimizer · OR-Tools GLOP / CBC"]
        AI["Analytics · scikit-learn RandomForest"]
        Ops["Dashboard · Infrastructure · Alerts"]
    end

    DB[("SQLite · SQLAlchemy")]
    Seed["data/city/*.json · data/generated/*"]

    UI --> API
    GIS --> API
    Twin --> API
    API --> Sim
    API --> Opt
    API --> AI
    API --> Ops
    Sim --> DB
    Opt --> DB
    AI --> DB
    Ops --> DB
    Seed --> DB

    classDef front fill:#062033,stroke:#22d3ee,color:#e6f4ff
    classDef api fill:#0b1b2b,stroke:#38bdf8,color:#e6f4ff
    classDef svc fill:#071a2a,stroke:#22c55e,color:#e6f4ff
    classDef store fill:#0b1b2b,stroke:#f59e0b,color:#e6f4ff
    class UI,GIS,Twin front
    class API api
    class Sim,Opt,AI,Ops svc
    class DB,Seed store
```

### Tech stack

| Layer | Stack |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Leaflet, PlayCanvas, lucide-react |
| **Backend** | FastAPI, Uvicorn, SQLAlchemy 2, Pydantic Settings, NetworkX, OR-Tools, scikit-learn |
| **Data** | SQLite (`backend/aquagrid.db`), synthetic city definitions in `data/city/`, generated datasets and model artifacts in `data/generated/` |
| **Quality** | pytest + httpx (14 API/engine tests on an isolated SQLite DB), ESLint, production Next.js build |

## 🏙️ AquaCity at a glance

- **Zones (5)** — baseline demand **85,000 m³/day**:

  | Zone | Type | Baseline demand (m³/day) | Priority |
  | --- | --- | ---: | ---: |
  | ZONE-A · Northgate | Residential | 20,000 | 0.90 |
  | ZONE-B · Mercantile | Commercial | 15,000 | 0.80 |
  | ZONE-C · Riverside | Residential | 18,000 | 0.90 |
  | ZONE-D · Foundry | Industrial | 22,000 | 0.85 |
  | ZONE-E · Eastfield | Mixed | 10,000 | 0.85 |

- **Facilities (8):** 1 treatment plant (`TP-01`, 90,000 m³/day source limit), 2 reservoirs
  (`RES-01` 48,000/60,000 m³, `RES-02` 22,000/35,000 m³), 3 pumps (`PUMP-01` 60,000,
  `PUMP-02` 30,000, `PUMP-03` 15,000 standby), 2 junctions (`J1`, `J2`) and 12 sensors
  (`SEN-ZA-*`…`SEN-ZE-*` for per-zone flow and pressure, plus `SEN-P01-FLOW` and
  `SEN-P02-FLOW`).
- **Pipelines (14):** treatment → reservoirs → pumps/junctions → zones, including the
  `PIPE-007` interlink and the standby-pump branch (`PIPE-013`, `PIPE-014`).
- **Seeded data:** 4,032 synthetic sensor readings (12 sensors × 14 days hourly) and 3,600
  hourly demand-history rows (5 zones × 30 days) used to train the demand forecaster.
- **Coordinates:** a generic demo layout near Karachi — not real infrastructure.

## 🧮 Simulation and optimization model

| Scenario | Impacted network |
| --- | --- |
| **Pipeline leak** (`pipeline_leak`) | Leak loss = baseline pipe flow × severity × 0.25 × duration_hours / 24; effective capacity = capacity × (1 − 0.6 × severity). |
| **Pump failure** (`pump_failure`) | The selected pump is removed from the impacted network; the optimizer may bring the standby pump (`PUMP-03`) back into service. |
| **Water shortage** (`water_shortage`) | Available source supply = 90,000 × (1 − severity) m³/day. |
| **Demand surge** (`demand_surge`) | The selected zone's demand = baseline demand × (1 + severity). |

- **Impacted (unoptimized) states** use a max-min fair water-filling LP so shared shortages are
  spread equitably.
- **Optimized states** use OR-Tools GLOP/CBC flow conservation, capacity constraints, a joint
  lifeline floor per zone (capped at 50% of demand), and the objective of maximizing
  priority-weighted demand served (`Σ priority_z × supplied_z / demand_z`). The standby pump is
  excluded from the impacted network and included for optimization.

**Derived measures**

- **Pressure proxy (bar):** `max(0, min(3.6, 3.6 × supply_ratio − 0.55 × utilization ÷ max(condition, 0.2)))` — a heuristic only, not a hydraulic head-loss calculation.
- **Zone status:** healthy if supply ratio ≥ 0.98 and pressure proxy ≥ 2.2; warning if ratio ≥ 0.75 and pressure ≥ 1.5; otherwise critical.
- **Water saved (m³):** `(optimized supplied − impacted supplied) × duration_hours / 24` plus avoided modelled leak loss.
- **Supply efficiency:** supplied ÷ demand. **Allocation efficiency:** priority-weighted fraction of demand served.
- **Energy:** estimated as pumped volume × 0.45 kWh/m³ (an explicit assumption, not metered consumption). Optimized states can pump more water to recover supply, so energy is shown for transparency rather than as a savings claim.

See [`docs/MODELS.md`](docs/MODELS.md) for formulas, AI rules and interpretation boundaries.

## 🤖 AI and analytics

- **Demand forecast** — `RandomForestRegressor` trained on the synthetic hourly dataset
  (3,240 train / 240 test rows after lag warm-up) with MAE/RMSE/MAPE evaluated on the last 48
  hours per zone.
- **Anomalies** — deterministic rules against each sensor's recent 48-reading median (flow
  ±25%, pressure −15%/+20%).
- **Shortage risk & infrastructure risk** — rule-based additive scoring with published factors.
- **Explanations** — local deterministic templates derived from calculated results
  (`AI_PROVIDER=local`); no external LLM is required.
- **Alerts** — created when a scenario runs; optimizing or resetting a scenario resolves its
  active alerts, and alerts can be resolved manually on `/alerts`.
- **Sustainability** — aggregates only scenarios whose optimizer result is recorded and whose
  status is `optimized`.

## 🚀 Run locally

**Prerequisites:** Node.js 20+ and Python 3.11+.

```powershell
# 1. One-time backend setup (from the repository root)
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt

# 2. One-time frontend setup
npm install --prefix frontend

# 3. Seed / reset the demo database and regenerate synthetic datasets and model artifacts
Push-Location backend
.venv\Scripts\python.exe -m app.seed.seed_city
Pop-Location

# 4. Start both services in separate terminals
powershell -ExecutionPolicy Bypass -File scripts/dev.ps1

# Or start them manually
npm run dev:backend
npm run dev:frontend
```

| Service | URL |
| --- | --- |
| **Frontend** | <http://localhost:3000/overview> |
| **API docs (Swagger)** | <http://127.0.0.1:8000/docs> |
| **Health check** | <http://127.0.0.1:8000/api/v1/health> |

> [!TIP]
> `data/generated/*` (demand history and trained model) and `backend/aquagrid.db` are generated
> artifacts and are not committed — running the seed script recreates them.

### Environment variables

Copy `.env.example` in `frontend/` and `backend/` if you need to override defaults.

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api/v1` | Frontend API base URL |
| `DATABASE_URL` | `sqlite:///./aquagrid.db` | SQLAlchemy database URL (relative to `backend/`) |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated frontend origins allowed by FastAPI |
| `AI_PROVIDER` | `local` | Local deterministic explanations |
| `APP_HOST` / `APP_PORT` | `127.0.0.1` / `8000` | Backend bind address |

If the frontend runs on a different origin (for example port 3001), add it to `CORS_ORIGINS`
before starting the backend.

## 📡 REST API

Base URL: `http://127.0.0.1:8000/api/v1`

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service health and version |
| `GET` | `/dashboard/summary` | Overview KPIs, zone health, alerts, recent scenarios and events |
| `GET` | `/zones` · `/zones/{id}` | Demand zones with their current calculated state |
| `GET` | `/infrastructure` · `/infrastructure/{id}` | Facility / pipeline inventory and asset detail |
| `GET` | `/network` · `/network/geojson` | Active network state for the dashboard and 3D twin; GeoJSON for Leaflet |
| `GET` | `/sensors/readings` | Synthetic sensor reading history |
| `POST` | `/simulations` | Create a scenario |
| `GET` | `/simulations` · `/simulations/{id}` | List scenarios / fetch one |
| `POST` | `/simulations/{id}/run` | Run the impacted-state simulation |
| `POST` | `/simulations/{id}/optimize` | Solve the priority-aware allocation LP |
| `GET` | `/simulations/{id}/results` · `/explanation` | Full results (baseline / impacted / optimized) and local explanation |
| `POST` | `/simulations/reset` | Return all pages to baseline and resolve active alerts |
| `GET` | `/predictions/demand` · `/shortage-risk` · `/anomalies` · `/risk` | AI forecasts, risk scores and anomaly rules |
| `GET` | `/analytics/sustainability` | Optimized-scenario sustainability ledger |
| `GET` | `/alerts` · `POST /alerts/{id}/resolve` | Alert list with filters / manual resolve |

## 📁 Project structure

```text
AquaGrid/
├── frontend/                 Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
│   └── src/
│       ├── app/              Routes: overview, digital-twin, gis-map, infrastructure,
│       │                     simulation, ai-intelligence, sustainability, alerts, settings
│       ├── components/       Dashboard, 3D twin, Leaflet map, simulation, AI, layout views
│       ├── hooks/ lib/       API client, data hooks, navigation and status helpers
│       └── types/            API types
├── backend/                  FastAPI + SQLAlchemy + NetworkX + OR-Tools + scikit-learn
│   ├── app/
│   │   ├── api/routes/       REST endpoints under /api/v1
│   │   ├── services/         Dashboard, simulation, prediction, analytics, alert services
│   │   ├── simulation/       Scenario runner, network builder, leakage and pump models
│   │   ├── optimization/     Allocator, constraints, objective, comparison
│   │   ├── ai/               Demand forecaster, anomaly detector, risk analyzer, explanations
│   │   ├── models/           SQLAlchemy ORM models
│   │   └── seed/             City seed, synthetic sensor and demand-data generators
│   └── tests/                API and engine tests
├── data/
│   ├── city/                 Synthetic AquaCity definitions (zones, nodes, pipelines)
│   └── generated/            Generated demand history and demand model (gitignored)
├── docs/
│   ├── MODELS.md             Formulas, AI rules and interpretation boundaries
│   └── screenshots/          Product screenshots used in this README
├── scripts/                  Developer setup/run helpers (dev.ps1)
└── package.json              Root scripts for dev, tests, lint and build
```

## ✅ Checks

```powershell
npm run test:backend     # 14 API/engine tests (uses an isolated throwaway SQLite DB)
npm run lint:frontend    # ESLint
npm run build:frontend   # production Next.js build
```

## ⚠️ Important assumptions and limits

- AquaCity is a fictional demonstration city; all readings, forecasts and results are simulated.
- Network calculations are capacitated graph/LP allocations, not hydraulic simulations. Pressure
  is a proxy formula and not a field measurement.
- Pumping energy (0.45 kWh/m³) and leak-loss coefficients (0.25 leak factor, 0.6 capacity-loss
  factor) are stated modelling assumptions.
- Reset (`POST /api/v1/simulations/reset`) restores the dashboard to the baseline network and
  resolves active alerts; historical scenario records remain stored.
- The 3D twin is a procedurally generated schematic view of the API data, not a CAD model.

## 📄 License

Released under the [MIT License](LICENSE) © 2026 Muhammad Hassan.

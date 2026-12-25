# AquaGrid Frontend

Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 UI for AquaGrid. The app talks only to
the FastAPI backend (`NEXT_PUBLIC_API_URL`, default `http://localhost:8000/api/v1`).

- Pages: `/overview`, `/digital-twin`, `/gis-map`, `/infrastructure` (+ `/[id]`), `/simulation`
  (+ `/[id]`), `/ai-intelligence`, `/sustainability`, `/alerts`, `/settings`.
- Shared UI primitives: `src/components/shared/ui.tsx`.
- API client and typed contracts: `src/lib/api-client.ts`, `src/types/api.ts`.
- The GIS map (Leaflet) and 3D city (PlayCanvas) are client-only and consume the same
  `/network` and `/network/geojson` backend data.

```powershell
# From the repository root
npm install --prefix frontend
npm run dev:frontend      # Next.js dev server on :3000
npm run lint:frontend
npm run build:frontend
```

Seed the backend first (`backend/.venv/Scripts/python.exe -m app.seed.seed_city` run from
`backend/`). See the root [`README.md`](../README.md) and [`docs/MODELS.md`](../docs/MODELS.md)
for model assumptions and demo data boundaries.

This UI is a synthetic demonstration for the fictional AquaCity; it displays no live municipal
data.

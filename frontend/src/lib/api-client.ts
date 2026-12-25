import type {
  AlertsResponse,
  AnomalyResponse,
  CreateSimulationPayload,
  DashboardSummary,
  ForecastResponse,
  HealthResponse,
  InfrastructureDetailResponse,
  InfrastructureListResponse,
  InfrastructureRiskResponse,
  NetworkGeoJSON,
  NetworkResponse,
  ResetResponse,
  ScenarioDetail,
  ScenarioRow,
  SensorReadingsResponse,
  ShortageRiskResponse,
  SimulationResults,
  SimulationsResponse,
  SustainabilityResponse,
  ZoneDetailResponse,
  ZoneListResponse,
} from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function extractDetail(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("detail" in body)) return null;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) {
          const msg = String((item as { msg: unknown }).msg);
          const loc =
            "loc" in item && Array.isArray(item.loc) ? item.loc.join(".") : "";
          return loc ? `${loc}: ${msg}` : msg;
        }
        return null;
      })
      .filter(Boolean);
    return messages.length ? messages.join("; ") : null;
  }
  return null;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 15000,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isJsonBody = init?.body !== undefined && typeof init.body === "string";
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(isJsonBody ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      signal: init?.signal ?? controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      let detail: string | null = null;
      try {
        detail = extractDetail(await response.json());
      } catch {
        detail = null;
      }
      throw new ApiError(
        detail ?? `Request failed with status ${response.status}`,
        response.status,
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("Request timed out");
    }
    throw new ApiError(
      error instanceof Error ? error.message : "Network request failed",
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function apiPost<T>(path: string, body?: unknown, timeoutMs = 30000) {
  return apiFetch<T>(
    path,
    {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    timeoutMs,
  );
}

export function getHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/health");
}

export function getDashboard(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/dashboard/summary");
}

export function getZones(): Promise<ZoneListResponse> {
  return apiFetch<ZoneListResponse>("/zones");
}

export function getZone(zoneId: string): Promise<ZoneDetailResponse> {
  return apiFetch<ZoneDetailResponse>(`/zones/${encodeURIComponent(zoneId)}`);
}

export function getInfrastructure(): Promise<InfrastructureListResponse> {
  return apiFetch<InfrastructureListResponse>("/infrastructure");
}

export function getInfrastructureDetail(
  assetId: string,
): Promise<InfrastructureDetailResponse> {
  return apiFetch<InfrastructureDetailResponse>(
    `/infrastructure/${encodeURIComponent(assetId)}`,
  );
}

export function getNetwork(): Promise<NetworkResponse> {
  return apiFetch<NetworkResponse>("/network");
}

export function getNetworkGeoJSON(): Promise<NetworkGeoJSON> {
  return apiFetch<NetworkGeoJSON>("/network/geojson");
}

export function getSensorReadings(params?: {
  sensor_id?: string;
  zone_id?: string;
  limit?: number;
}): Promise<SensorReadingsResponse> {
  const search = new URLSearchParams();
  if (params?.sensor_id) search.set("sensor_id", params.sensor_id);
  if (params?.zone_id) search.set("zone_id", params.zone_id);
  if (params?.limit) search.set("limit", String(params.limit));
  const qs = search.toString();
  return apiFetch<SensorReadingsResponse>(`/sensors/readings${qs ? `?${qs}` : ""}`);
}

export function getSimulations(): Promise<SimulationsResponse> {
  return apiFetch<SimulationsResponse>("/simulations");
}

export function getSimulation(scenarioId: string): Promise<ScenarioDetail> {
  return apiFetch<ScenarioDetail>(`/simulations/${encodeURIComponent(scenarioId)}`);
}

export function createSimulation(
  payload: CreateSimulationPayload,
): Promise<ScenarioRow> {
  return apiPost<ScenarioRow>("/simulations", payload);
}

export function runSimulation(scenarioId: string): Promise<SimulationResults> {
  return apiPost<SimulationResults>(
    `/simulations/${encodeURIComponent(scenarioId)}/run`,
    undefined,
    30000,
  );
}

export function optimizeSimulation(
  scenarioId: string,
): Promise<SimulationResults> {
  return apiPost<SimulationResults>(
    `/simulations/${encodeURIComponent(scenarioId)}/optimize`,
    undefined,
    30000,
  );
}

export function getSimulationResults(
  scenarioId: string,
): Promise<SimulationResults> {
  return apiFetch<SimulationResults>(
    `/simulations/${encodeURIComponent(scenarioId)}/results`,
  );
}

export function resetSimulations(): Promise<ResetResponse> {
  return apiPost<ResetResponse>("/simulations/reset");
}

export function getDemandForecast(): Promise<ForecastResponse> {
  return apiFetch<ForecastResponse>("/predictions/demand");
}

export function getShortageRisk(): Promise<ShortageRiskResponse> {
  return apiFetch<ShortageRiskResponse>("/predictions/shortage-risk");
}

export function getAnomalies(): Promise<AnomalyResponse> {
  return apiFetch<AnomalyResponse>("/predictions/anomalies");
}

export function getInfrastructureRisk(): Promise<InfrastructureRiskResponse> {
  return apiFetch<InfrastructureRiskResponse>("/predictions/risk");
}

export function getAlerts(params?: {
  status?: string;
  severity?: string;
}): Promise<AlertsResponse> {
  const search = new URLSearchParams();
  if (params?.status) search.set("status", params.status);
  if (params?.severity) search.set("severity", params.severity);
  const qs = search.toString();
  return apiFetch<AlertsResponse>(`/alerts${qs ? `?${qs}` : ""}`);
}

export function resolveAlert(alertId: number): Promise<unknown> {
  return apiPost<unknown>(`/alerts/${alertId}/resolve`);
}

export function getSustainability(): Promise<SustainabilityResponse> {
  return apiFetch<SustainabilityResponse>("/analytics/sustainability");
}

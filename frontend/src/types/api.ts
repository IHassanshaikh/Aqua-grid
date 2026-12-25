export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export type ScenarioType =
  | "pipeline_leak"
  | "pump_failure"
  | "water_shortage"
  | "demand_surge";

export interface PageContext {
  phase: string;
  scenario_id: string | null;
  scenario_name: string | null;
  scenario_type: string | null;
}

export interface ZoneState {
  zone_id: string;
  name: string;
  zone_type: string;
  demand_m3_day: number;
  supplied_m3_day: number;
  unmet_m3_day: number;
  supply_ratio: number;
  pressure_proxy_bar: number;
  priority_weight: number;
  status: "healthy" | "warning" | "critical" | string;
}

export interface StatePipeline {
  id: string;
  name: string;
  source_node_id: string;
  target_node_id: string;
  flow_m3_day: number;
  capacity_m3_day: number;
  utilization: number;
  condition: number;
  status: string;
}

export interface StateAsset {
  id: string;
  name: string;
  asset_type: string;
  status: string;
  capacity_m3_day: number | null;
  storage_m3: number | null;
  storage_capacity_m3: number | null;
  condition: number | null;
}

export interface NetworkStateTotals {
  demand_m3_day: number;
  supplied_m3_day: number;
  unmet_m3_day: number;
  supply_ratio: number;
  average_pressure_bar: number;
  storage_m3: number;
  storage_capacity_m3: number;
  source_limit_m3_day: number;
}

export interface NetworkState {
  label: string;
  zones: ZoneState[];
  pipelines: StatePipeline[];
  assets: StateAsset[];
  pump_throughput_m3_day: Record<string, number>;
  totals: NetworkStateTotals;
}

export interface AlertRow {
  id: number;
  scenario_id: string | null;
  zone_id: string | null;
  asset_id: string | null;
  severity: "warning" | "critical" | string;
  title: string;
  message: string;
  status: "active" | "resolved" | string;
  created_at: string | null;
  resolved_at?: string | null;
}

export interface ScenarioRow {
  id: string;
  name: string;
  scenario_type: ScenarioType;
  target_asset_id: string | null;
  severity: number;
  duration_hours: number;
  status: string;
  parameters: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  estimated_water_loss_m3?: number;
  estimated_deficit_m3?: number;
  affected_zones?: string[];
  supply_before_m3_day?: number;
  supply_after_m3_day?: number;
  optimization_available?: boolean;
  optimized_total_supplied_m3_day?: number;
  has_results?: boolean;
}

export interface SimulationEventRow {
  id: number;
  scenario_id: string;
  event_type: string;
  target_asset_id: string | null;
  description: string;
  created_at: string;
}

export interface DashboardSummary {
  city: string;
  data_label: string;
  context: PageContext & {
    estimated_leakage_m3: number;
    estimated_deficit_m3: number;
  };
  metrics: {
    total_supply_m3_day: number;
    total_demand_m3_day: number;
    total_unmet_m3_day: number;
    storage_m3: number;
    storage_capacity_m3: number;
    estimated_leakage_m3: number;
    average_pressure_bar: number;
    supply_efficiency_pct: number;
    source_limit_m3_day: number;
    active_alert_count: number;
  };
  zone_health: ZoneState[];
  supply_vs_demand: {
    zone_id: string;
    name: string;
    demand_m3_day: number;
    supplied_m3_day: number;
    unmet_m3_day: number;
  }[];
  active_alerts: AlertRow[];
  recent_scenarios: ScenarioRow[];
  recent_events: SimulationEventRow[];
  assumptions: string[];
  operational_summary: string;
}

export interface Zone {
  id: string;
  name: string;
  zone_type: string;
  demand_m3_day: number;
  population: number;
  priority_weight: number;
  min_pressure_bar: number;
  lat: number;
  lon: number;
  description: string | null;
}

export interface ZoneListResponse {
  zones: (Zone & { current: ZoneState })[];
  context: PageContext;
  data_label: string;
}

export interface ZoneDetailResponse {
  zone: Zone;
  state: ZoneState;
  pipelines: StatePipeline[];
  sensors: {
    id: string;
    name: string;
    sensor_type: string | null;
    unit: string | null;
    status: string;
  }[];
  context: PageContext;
}

export interface InfrastructureAsset {
  id: string;
  name: string;
  asset_type: string;
  zone_id: string | null;
  parent_asset_id: string | null;
  sensor_type: string | null;
  unit: string | null;
  lat: number;
  lon: number;
  status: string;
  capacity_m3_day: number | null;
  storage_m3: number | null;
  storage_capacity_m3: number | null;
  condition: number | null;
  description: string | null;
  current_status?: string;
}

export interface PipelineRow extends StatePipeline {
  zone_id: string | null;
  length_km: number;
  diameter_mm: number;
  install_year: number | null;
  current_status: string;
}

export interface InfrastructureListResponse {
  assets: InfrastructureAsset[];
  pipelines: PipelineRow[];
  context: PageContext;
  data_label: string;
}

export interface InfrastructureAssetDetail {
  asset_type: "treatment_plant" | "reservoir" | "pump" | "junction" | "sensor";
  asset: InfrastructureAsset;
  state: StateAsset | null;
  connected_pipelines: StatePipeline[];
  child_sensors: InfrastructureAsset[];
  context: PageContext;
  data_label: string;
}

export interface InfrastructurePipelineDetail {
  asset_type: "pipeline";
  pipeline: PipelineRow;
  state: StatePipeline | null;
  connected_assets: InfrastructureAsset[];
  context: PageContext;
  data_label: string;
}

export type InfrastructureDetailResponse =
  | InfrastructureAssetDetail
  | InfrastructurePipelineDetail;

export interface NetworkNode {
  id: string;
  name: string;
  node_type: "zone" | "reservoir" | "pump" | "treatment_plant" | "junction" | string;
  zone_type?: string;
  lat: number;
  lon: number;
  status: string;
  demand_m3_day?: number;
  supplied_m3_day?: number;
  supply_ratio?: number;
  pressure_proxy_bar?: number;
  priority_weight?: number;
  population?: number;
  capacity_m3_day?: number | null;
  storage_m3?: number | null;
  storage_capacity_m3?: number | null;
  condition?: number | null;
  description?: string | null;
}

export interface NetworkPipeline {
  id: string;
  name: string;
  source_node_id: string;
  target_node_id: string;
  zone_id: string | null;
  capacity_m3_day: number;
  length_km: number;
  diameter_mm: number;
  condition: number;
  status: string;
  install_year: number | null;
  flow_m3_day: number;
  utilization: number;
  current_status: string;
}

export interface NetworkResponse {
  city: string;
  data_label: string;
  context: PageContext;
  source_limit_m3_day: number;
  nodes: NetworkNode[];
  pipelines: NetworkPipeline[];
}

export interface GeoFeature {
  type: "Feature";
  geometry:
    | { type: "Polygon"; coordinates: number[][][] }
    | { type: "Point"; coordinates: number[] }
    | { type: "LineString"; coordinates: number[][] };
  properties: {
    kind: "zone" | "infrastructure" | "pipeline" | string;
    id: string;
    name: string;
    [key: string]: unknown;
  };
}

export interface NetworkGeoJSON {
  type: "FeatureCollection";
  features: GeoFeature[];
  metadata: {
    city: string;
    data_label: string;
    context: PageContext;
  };
}

export interface SensorReadingRow {
  id: number;
  sensor_id: string;
  sensor_name: string | null;
  sensor_type: string | null;
  parent_asset_id: string | null;
  timestamp: string;
  value: number;
  unit: string | null;
  is_simulated: boolean;
}

export interface SensorReadingsResponse {
  count: number;
  total: number;
  data_label: string;
  readings: SensorReadingRow[];
}

export interface ScenarioDetail extends ScenarioRow {
  has_results: boolean;
}

export interface OptimizationSummary {
  baseline_total_supplied_m3_day: number;
  impacted_total_supplied_m3_day: number;
  optimized_total_supplied_m3_day: number;
  total_demand_m3_day: number;
  unmet_before_m3_day: number;
  unmet_after_m3_day: number;
  recovered_supply_m3_day: number;
  recovered_supply_volume_m3: number;
  leak_loss_before_m3: number;
  leak_loss_after_m3: number;
  leak_loss_avoided_m3: number;
  water_saved_m3: number;
  shortage_reduction_m3: number;
  unmet_reduction_pct: number;
  supply_efficiency_baseline_pct: number;
  supply_efficiency_before_pct: number;
  supply_efficiency_after_pct: number;
  allocation_efficiency_before_pct: number;
  allocation_efficiency_after_pct: number;
  energy: {
    baseline_kwh_day: number;
    impacted_kwh_day: number;
    optimized_kwh_day: number;
    energy_per_m3_kwh: number;
    note: string;
  };
  actions: string[];
  assumptions: string[];
}

export interface AllocationRow {
  zone_id: string;
  demand_m3_day: number;
  baseline_supply_m3_day: number;
  impacted_supply_m3_day: number;
  optimized_supply_m3_day: number;
  priority_weight: number;
  unmet_before_m3_day: number;
  unmet_after_m3_day: number;
}

export interface ComparisonRow {
  pipeline_id: string;
  name: string;
  baseline_flow_m3_day: number;
  impacted_flow_m3_day: number;
  capacity_m3_day: number;
  impacted_status: string;
  optimized_flow_m3_day?: number;
}

export interface SimulationResults {
  scenario_id: string;
  name: string;
  status: string;
  scenario: ScenarioRow;
  affected_zones: string[];
  affected_assets: string[];
  estimated_water_loss_m3: number;
  estimated_deficit_m3: number;
  supply_before_m3_day: number;
  supply_after_m3_day: number;
  demand_before_m3_day: number;
  demand_after_m3_day: number;
  average_pressure_before: number;
  average_pressure_after: number;
  optimization_available: boolean;
  baseline: NetworkState;
  impacted: NetworkState;
  optimized: NetworkState | null;
  optimization: OptimizationSummary | null;
  allocations: AllocationRow[];
  comparison: ComparisonRow[];
  explanation: {
    provider: string;
    generator: string;
    text: string;
  };
  assumptions: string[];
  event: string | null;
  leak: Record<string, unknown> | null;
  pump: Record<string, unknown> | null;
  duration_hours: number;
  alerts: AlertRow[];
  created_at: string;
}

export interface ForecastPoint {
  timestamp: string;
  hour: number;
  demand_m3_h: number;
  temperature_c: number;
}

export interface ForecastZone {
  zone_id: string;
  name: string;
  next_24h_total_m3: number;
  peak_hourly_m3_h: number;
  hourly: ForecastPoint[];
}

export interface ForecastResponse {
  generated_at: string;
  model_version: string;
  model: string;
  data_label: string;
  metrics: {
    model: string;
    mae_m3_h: number;
    rmse_m3_h: number;
    mape_pct: number;
    train_rows: number;
    test_rows: number;
    features: string[];
    holdout_hours: number;
  };
  zones: ForecastZone[];
  total_next_24h_m3: number;
  note: string;
}

export interface AnomalyRow {
  sensor_id: string;
  zone_id: string | null;
  sensor_type: string;
  anomaly_type: string;
  timestamp: string;
  observed: number;
  expected_median: number;
  deviation_pct: number;
  severity: string;
  unit: string | null;
  rule: string;
  data_label: string;
}

export interface AnomalyResponse {
  anomalies: AnomalyRow[];
  summary: {
    sensors_checked: number;
    anomaly_count: number;
    critical_count: number;
    rule_set: string;
    data_label: string;
  };
  generated_at: string;
}

export interface ShortageRiskZone {
  zone_id: string;
  name: string;
  zone_type: string;
  risk_score: number;
  risk_level: string;
  forecast_next_24h_m3: number;
  baseline_daily_demand_m3: number;
  current_supply_ratio: number;
  factors: string[];
}

export interface ShortageRiskResponse {
  overall_risk_score: number;
  reserve_days: number;
  zones: ShortageRiskZone[];
  method: string;
  data_label: string;
  context: PageContext;
  forecast_metrics: ForecastResponse["metrics"];
}

export interface RiskAsset {
  asset_id: string;
  name: string;
  asset_type: string;
  risk_score: number;
  risk_level: string;
  condition: number;
  factors: string[];
}

export interface InfrastructureRiskResponse {
  assets: RiskAsset[];
  summary: {
    assets_assessed: number;
    high_or_critical: number;
    method: string;
  };
  context: PageContext;
  zone_count: number;
}

export interface AlertsResponse {
  count: number;
  active_count: number;
  alerts: AlertRow[];
}

export interface SustainabilityScenario {
  scenario_id: string;
  name: string;
  scenario_type: ScenarioType;
  duration_hours: number;
  water_saved_m3: number;
  recovered_supply_volume_m3: number;
  leak_loss_before_m3: number;
  leak_loss_after_m3: number;
  leak_loss_avoided_m3: number;
  shortage_reduction_m3: number;
  unmet_before_m3_day: number;
  unmet_after_m3_day: number;
  unmet_reduction_pct: number;
  supply_efficiency_before_pct: number;
  supply_efficiency_after_pct: number;
  allocation_efficiency_before_pct: number;
  allocation_efficiency_after_pct: number;
  energy_after_kwh_day: number;
  created_at: string | null;
}

export interface SustainabilityResponse {
  recorded_optimized_scenarios: number;
  data_label: string;
  summary: {
    estimated_water_saved_m3: number;
    recovered_supply_volume_m3: number;
    leakage_reduction_pct: number;
    leak_loss_avoided_m3: number;
    leak_loss_before_m3: number;
    leak_loss_after_m3: number;
    shortage_reduction_m3: number;
    supply_efficiency_before_pct: number;
    supply_efficiency_after_pct: number;
    allocation_efficiency_before_pct: number;
    allocation_efficiency_after_pct: number;
    energy_before_kwh_day: number;
    energy_after_kwh_day: number;
    energy_note: string;
  };
  scenarios: SustainabilityScenario[];
  assumptions: string[];
}

export interface SimulationsResponse {
  simulations: ScenarioRow[];
}

export interface CreateSimulationPayload {
  name: string;
  scenario_type: ScenarioType;
  target_asset_id?: string | null;
  severity?: number;
  duration_hours?: number;
}

export interface ResetResponse {
  status: string;
  resolved_alerts: number;
  reset_scenarios: number;
}

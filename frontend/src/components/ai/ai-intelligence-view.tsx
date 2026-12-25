"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Droplets,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  DataNotice,
  EmptyState,
  InlineFeedback,
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { useApi } from "@/hooks/use-api";
import { riskTone, severityTone } from "@/lib/status";
import {
  formatDateTime,
  formatHour,
  formatNumber,
  formatPct,
  humanize,
} from "@/lib/utils";
import type {
  AnomalyResponse,
  ForecastResponse,
  InfrastructureRiskResponse,
  ShortageRiskResponse,
} from "@/types/api";

const TOOLTIP_STYLE = {
  backgroundColor: "#1d2d44",
  border: "1px solid #293a52",
  borderRadius: 8,
  fontSize: 12,
  color: "#f1f5f9",
};

const ZONE_LINE_COLORS = ["#22d3ee", "#a78bfa", "#34d399", "#fbbf24", "#fb7185"];

export function AiIntelligenceView() {
  const forecast = useApi<ForecastResponse>("/predictions/demand");
  const anomalies = useApi<AnomalyResponse>("/predictions/anomalies");
  const shortage = useApi<ShortageRiskResponse>("/predictions/shortage-risk");
  const infraRisk = useApi<InfrastructureRiskResponse>("/predictions/risk");
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function refreshAll() {
    setRefreshing(true);
    try {
      forecast.reload();
      anomalies.reload();
      shortage.reload();
      infraRisk.reload();
    } finally {
      setRefreshing(false);
    }
  }

  if (
    (forecast.loading && !forecast.data) ||
    (anomalies.loading && !anomalies.data) ||
    (shortage.loading && !shortage.data) ||
    (infraRisk.loading && !infraRisk.data)
  ) {
    return <LoadingPanel label="Running forecasting and analysis models…" />;
  }

  const errors = [
    forecast.error && `Demand forecast: ${forecast.error}`,
    anomalies.error && `Anomaly detection: ${anomalies.error}`,
    shortage.error && `Shortage risk: ${shortage.error}`,
    infraRisk.error && `Infrastructure risk: ${infraRisk.error}`,
  ].filter(Boolean) as string[];

  const forecastData = forecast.data;
  const anomalyData = anomalies.data;
  const shortageData = shortage.data;
  const riskData = infraRisk.data;

  const zones = forecastData?.zones ?? [];
  const selectedZone =
    zones.find((zone) => zone.zone_id === selectedZoneId) ?? zones[0] ?? null;
  const chartData =
    selectedZone?.hourly.map((point) => ({
      label: formatHour(point.timestamp),
      demand: point.demand_m3_h,
      temperature: point.temperature_c,
    })) ?? [];

  const statusBusy = forecast.loading || anomalies.loading || shortage.loading || infraRisk.loading;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="AI Intelligence"
        subtitle="Demand forecasting, rule-based anomaly detection, shortage risk and infrastructure risk — each method and its inputs are shown explicitly."
        actions={
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing || statusBusy}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink disabled:opacity-60"
          >
            <RefreshCw
              className={`size-3.5 ${refreshing || statusBusy ? "animate-spin" : ""}`}
              aria-hidden
            />
            {refreshing || statusBusy ? "Refreshing analysis…" : "Refresh analysis"}
          </button>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">Synthetic AquaCity data.</span> Demand forecasts are
        produced by a scikit-learn RandomForestRegressor trained on generated hourly demand history
        (temperature and calendar features). Anomaly detection and risk scores are transparent
        deterministic rules, not live utility telemetry. Every call records its result in the
        project SQLite database.
      </DataNotice>

      {errors.length > 0 && (
        <InlineFeedback tone="crit">{errors.join(" · ")}</InlineFeedback>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Forecast next 24h"
          value={formatNumber(forecastData?.total_next_24h_m3 ?? 0)}
          unit="m³"
          hint={`Across ${zones.length} zones · model ${forecastData?.model_version ?? "—"}`}
          icon={TrendingUp}
          tone="info"
        />
        <StatCard
          label="Forecast MAPE"
          value={formatPct(forecastData?.metrics.mape_pct ?? 0, 2)}
          hint={`MAE ${formatNumber(forecastData?.metrics.mae_m3_h ?? 0, 2)} m³/h · holdout ${formatNumber(forecastData?.metrics.holdout_hours ?? 0)} h`}
          icon={Sparkles}
          tone={(forecastData?.metrics.mape_pct ?? 100) < 10 ? "ok" : "warn"}
        />
        <StatCard
          label="Detected anomalies"
          value={formatNumber(anomalyData?.summary.anomaly_count ?? 0)}
          hint={`${formatNumber(anomalyData?.summary.critical_count ?? 0)} critical across ${formatNumber(anomalyData?.summary.sensors_checked ?? 0)} sensors checked`}
          icon={TriangleAlert}
          tone={(anomalyData?.summary.critical_count ?? 0) > 0 ? "crit" : (anomalyData?.summary.anomaly_count ?? 0) > 0 ? "warn" : "ok"}
        />
        <StatCard
          label="Overall shortage risk"
          value={formatNumber(shortageData?.overall_risk_score ?? 0, 1)}
          unit="/ 100"
          hint={`Stored water ≈ ${formatNumber(shortageData?.reserve_days ?? 0, 2)} days of baseline demand`}
          icon={ShieldAlert}
          tone={
            (shortageData?.overall_risk_score ?? 0) >= 70
              ? "crit"
              : (shortageData?.overall_risk_score ?? 0) >= 45
                ? "warn"
                : "ok"
          }
        />
      </div>

      {forecastData && (
        <Card>
          <CardHeader
            title="24-hour demand forecast"
            description={`${forecastData.model} · trained on ${formatNumber(forecastData.metrics.train_rows)} rows, evaluated on ${formatNumber(forecastData.metrics.test_rows)} held-out rows`}
            action={
              <StatusBadge tone="info" dot={false}>
                {forecastData.data_label}
              </StatusBadge>
            }
          />
          <div className="grid gap-0 lg:grid-cols-5">
            <div className="border-b border-line p-5 lg:col-span-2 lg:border-r lg:border-b-0">
              <p className="text-[11px] font-medium tracking-wide text-muted uppercase">
                Select zone
              </p>
              <div className="mt-2 space-y-1.5">
                {zones.map((zone, index) => {
                  const active = zone.zone_id === selectedZone?.zone_id;
                  return (
                    <button
                      key={zone.zone_id}
                      type="button"
                      onClick={() => setSelectedZoneId(zone.zone_id)}
                      aria-pressed={active}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                        active
                          ? "border-primary/50 bg-primary/10"
                          : "border-line bg-elevated/30 hover:border-primary/30"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-medium text-ink">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor:
                                ZONE_LINE_COLORS[index % ZONE_LINE_COLORS.length],
                            }}
                            aria-hidden
                          />
                          {zone.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-muted">
                          {zone.zone_id} · peak {formatNumber(zone.peak_hourly_m3_h, 1)} m³/h
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono font-medium text-ink">
                          {formatNumber(zone.next_24h_total_m3)}
                        </span>
                        <span className="block text-[10px] text-muted">m³ / 24h</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Forecasts are recursive hourly predictions using lag-1h, lag-24h, hour, weekday,
                weekend and temperature features. {forecastData.note}
              </p>
            </div>

            <div className="lg:col-span-3">
              <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-xs">
                <div className="px-4 py-3">
                  <p className="text-[10px] tracking-wide text-muted uppercase">Next 24h total</p>
                  <p className="mt-1 font-mono text-sm font-semibold">
                    {selectedZone ? `${formatNumber(selectedZone.next_24h_total_m3)} m³` : "—"}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[10px] tracking-wide text-muted uppercase">Peak hour</p>
                  <p className="mt-1 font-mono text-sm font-semibold">
                    {selectedZone ? `${formatNumber(selectedZone.peak_hourly_m3_h, 1)} m³/h` : "—"}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[10px] tracking-wide text-muted uppercase">Test RMSE</p>
                  <p className="mt-1 font-mono text-sm font-semibold">
                    {formatNumber(forecastData.metrics.rmse_m3_h, 2)} m³/h
                  </p>
                </div>
              </div>
              <div className="h-80 px-2 pt-4 pb-3 sm:px-4">
                {selectedZone ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#293a52" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                        axisLine={{ stroke: "#293a52" }}
                        tickLine={false}
                        interval={3}
                      />
                      <YAxis
                        tick={{ fill: "#94a3b8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={48}
                        label={{
                          value: "m³/h",
                          angle: -90,
                          position: "insideLeft",
                          fill: "#94a3b8",
                          fontSize: 10,
                        }}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelFormatter={(label) => `Hour ${label}`}
                        formatter={(value) => [
                          `${formatNumber(Number(value), 1)} m³/h`,
                          "Predicted demand",
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="demand"
                        name="Predicted demand"
                        stroke="#22d3ee"
                        strokeWidth={2.5}
                        dot={{ r: 2.5, fill: "#22d3ee", strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    icon={TrendingUp}
                    title="No forecast available"
                    description="The forecast model returned no zones."
                  />
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Shortage risk by zone"
            description={shortageData?.method ?? "Rule-based risk score from forecast and network state"}
            action={
              shortageData ? (
                <StatusBadge
                  tone={shortageData.context.phase === "baseline" ? "ok" : "info"}
                  dot={false}
                >
                  context: {shortageData.context.phase}
                </StatusBadge>
              ) : undefined
            }
          />
          {!shortageData ? (
            <EmptyState
              icon={ShieldAlert}
              title="Shortage risk unavailable"
              description="The risk endpoint did not return data. Use Refresh analysis to retry."
            />
          ) : (
            <ul className="divide-y divide-line">
              {shortageData.zones.map((zone) => (
                <li key={zone.zone_id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{zone.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {zone.zone_id} · {humanize(zone.zone_type)} · forecast next 24h{" "}
                        {formatNumber(zone.forecast_next_24h_m3)} m³ vs baseline{" "}
                        {formatNumber(zone.baseline_daily_demand_m3)} m³/day
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-sm font-semibold">
                        {formatNumber(zone.risk_score, 1)}
                      </span>
                      <StatusBadge tone={riskTone(zone.risk_level)}>
                        {humanize(zone.risk_level)}
                      </StatusBadge>
                    </div>
                  </div>
                  <ProgressBar
                    value={zone.risk_score / 100}
                    tone={riskTone(zone.risk_level)}
                    className="mt-2.5"
                  />
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Supply ratio {formatPct(zone.current_supply_ratio * 100, 1)} ·{" "}
                    {zone.factors.join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Sensor anomalies"
            description={anomalyData?.summary.rule_set ?? "Deterministic threshold rules"}
            action={
              anomalyData ? (
                <StatusBadge
                  tone={anomalyData.summary.anomaly_count > 0 ? "warn" : "ok"}
                  dot={false}
                >
                  {anomalyData.summary.anomaly_count} flagged
                </StatusBadge>
              ) : undefined
            }
          />
          {!anomalyData ? (
            <EmptyState
              icon={Activity}
              title="Anomaly detection unavailable"
              description="Use Refresh analysis to retry."
            />
          ) : anomalyData.anomalies.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No anomalies detected"
              description="Recent simulated readings are within all rule thresholds."
            />
          ) : (
            <ul className="max-h-[520px] divide-y divide-line overflow-y-auto">
              {anomalyData.anomalies.map((anomaly, index) => (
                <li
                  key={`${anomaly.sensor_id}-${anomaly.timestamp}-${index}`}
                  className="px-5 py-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink">
                        {anomaly.sensor_id}{" "}
                        <span className="font-normal text-muted">
                          · {humanize(anomaly.anomaly_type)}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted">
                        {formatDateTime(anomaly.timestamp)}
                      </p>
                    </div>
                    <StatusBadge tone={severityTone(anomaly.severity)}>
                      {anomaly.severity}
                    </StatusBadge>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-ink">
                    {formatNumber(anomaly.observed, 2)} {anomaly.unit ?? ""} vs median{" "}
                    {formatNumber(anomaly.expected_median, 2)} ({anomaly.deviation_pct > 0 ? "+" : ""}
                    {formatNumber(anomaly.deviation_pct, 1)}%)
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{anomaly.rule}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Infrastructure risk ranking"
          description={
            riskData
              ? `${riskData.summary.method} · ${riskData.summary.assets_assessed} assets and pipelines assessed`
              : "Rule-based asset risk from condition, age, status and scenario history"
          }
          action={
            riskData ? (
              <StatusBadge
                tone={riskData.summary.high_or_critical > 0 ? "warn" : "ok"}
                dot={false}
              >
                {riskData.summary.high_or_critical} high or critical
              </StatusBadge>
            ) : undefined
          }
        />
        {!riskData ? (
          <EmptyState
            icon={Gauge}
            title="Infrastructure risk unavailable"
            description="Use Refresh analysis to retry."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-elevated/40 text-[10px] tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Risk score</th>
                  <th className="px-3 py-3 font-medium">Level</th>
                  <th className="px-3 py-3 text-right font-medium">Condition</th>
                  <th className="px-3 py-3 font-medium">Contributing factors</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {riskData.assets.map((asset) => (
                  <tr key={asset.asset_id} className="transition-colors hover:bg-elevated/30">
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{asset.name}</p>
                      <p className="font-mono text-[10px] text-muted">{asset.asset_id}</p>
                    </td>
                    <td className="px-3 py-3 text-muted">{humanize(asset.asset_type)}</td>
                    <td className="w-40 px-3 py-3">
                      <div className="flex items-center gap-2">
                        <ProgressBar
                          value={asset.risk_score / 100}
                          tone={riskTone(asset.risk_level)}
                        />
                        <span className="w-9 shrink-0 text-right font-mono">
                          {formatNumber(asset.risk_score, 1)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge tone={riskTone(asset.risk_level)}>
                        {humanize(asset.risk_level)}
                      </StatusBadge>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      {formatNumber(asset.condition, 2)}
                    </td>
                    <td className="px-3 py-3 text-[11px] leading-relaxed text-muted">
                      {asset.factors.join(" · ")}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/infrastructure/${encodeURIComponent(asset.asset_id)}`}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Inspect
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Forecast model card"
            description="What is trained, on what, and how it is evaluated"
            action={<BrainCircuit className="size-4 text-primary" aria-hidden />}
          />
          <dl className="grid grid-cols-2 gap-4 p-5 text-xs">
            <div>
              <dt className="text-[10px] tracking-wide text-muted uppercase">Model</dt>
              <dd className="mt-1 font-medium text-ink">
                {forecastData?.metrics.model ?? "RandomForestRegressor"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] tracking-wide text-muted uppercase">Version</dt>
              <dd className="mt-1 font-mono text-ink">{forecastData?.model_version ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[10px] tracking-wide text-muted uppercase">Training rows</dt>
              <dd className="mt-1 font-mono text-ink">
                {formatNumber(forecastData?.metrics.train_rows ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] tracking-wide text-muted uppercase">Test rows</dt>
              <dd className="mt-1 font-mono text-ink">
                {formatNumber(forecastData?.metrics.test_rows ?? 0)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] tracking-wide text-muted uppercase">Features</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {(forecastData?.metrics.features ?? []).map((feature) => (
                  <span
                    key={feature}
                    className="rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] text-muted"
                  >
                    {feature}
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader
            title="Analytical assumptions"
            description="Limits of these predictions and scores"
            action={<Droplets className="size-4 text-primary" aria-hidden />}
          />
          <ul className="space-y-2.5 px-5 py-4 text-xs leading-relaxed text-muted">
            <li>
              • Forecasts learn synthetic daily/weekly patterns from{" "}
              <span className="font-mono text-ink">data/generated/demand_history.csv</span>; they do
              not predict real-world anomalies outside that statistical pattern.
            </li>
            <li>
              • The 48-hour holdout MAPE is an in-sample-period validation estimate, not a guarantee
              for future demand.
            </li>
            <li>
              • Anomaly rows are evaluated against the latest 3 readings against the preceding
              48-reading median per sensor using fixed thresholds.
            </li>
            <li>
              • Shortage risk combines observed supply ratio, forecast growth and storage reserve
              days; infrastructure risk combines condition, age, current status and recorded
              scenario appearances.
            </li>
            <li>
              • Recursive forecasts can drift beyond the 24-hour window; only the next 24 hours are
              exposed.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

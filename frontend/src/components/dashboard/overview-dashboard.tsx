"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BellRing,
  CircleGauge,
  Clock,
  Droplets,
  FlaskConical,
  Gauge,
  RefreshCw,
  Waves,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  ErrorPanel,
  InlineFeedback,
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { errorMessage, useApi } from "@/hooks/use-api";
import { resetSimulations } from "@/lib/api-client";
import { scenarioTypeLabel, severityTone, statusTone } from "@/lib/status";
import {
  formatBar,
  formatDateTime,
  formatNumber,
  formatPct,
  formatRate,
  formatVolume,
} from "@/lib/utils";
import type { DashboardSummary } from "@/types/api";

const TOOLTIP_STYLE = {
  backgroundColor: "#1d2d44",
  border: "1px solid #293a52",
  borderRadius: 8,
  fontSize: 12,
  color: "#f1f5f9",
};

function phaseLabel(summary: DashboardSummary): string {
  const { phase, scenario_name } = summary.context;
  if (phase === "optimized") return `Optimized response · ${scenario_name ?? "scenario"}`;
  if (phase === "impacted") return `Impacted state · ${scenario_name ?? "scenario"}`;
  return "Baseline network state";
}

export function OverviewDashboard() {
  const { data, error, loading, reload } = useApi<DashboardSummary>(
    "/dashboard/summary",
    { refreshMs: 15000 },
  );
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "crit"; text: string } | null>(
    null,
  );

  async function handleReset() {
    setResetting(true);
    setFeedback(null);
    try {
      await resetSimulations();
      setFeedback({ tone: "ok", text: "Simulation state reset. Showing live baseline network." });
      reload();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setResetting(false);
    }
  }

  if (loading && !data) return <LoadingPanel label="Calculating AquaCity network state…" />;
  if (error && !data) return <ErrorPanel message={error} onRetry={reload} />;
  if (!data) return <LoadingPanel />;

  const { metrics, context, zone_health: zoneHealth } = data;
  const storageRatio =
    metrics.storage_capacity_m3 > 0 ? metrics.storage_m3 / metrics.storage_capacity_m3 : 0;
  const isScenarioState = context.phase !== "baseline";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Overview"
        subtitle="Live AquaCity network state calculated from the seeded SQLite network model, simulation history and sensor dataset."
        actions={
          <>
            {isScenarioState && (
              <button
                type="button"
                onClick={handleReset}
                disabled={resetting}
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink disabled:opacity-60"
              >
                <RefreshCw className={`size-3.5 ${resetting ? "animate-spin" : ""}`} aria-hidden />
                {resetting ? "Resetting…" : "Reset to baseline"}
              </button>
            )}
            <Link
              href="/simulation"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              <FlaskConical className="size-3.5" aria-hidden />
              New simulation
            </Link>
          </>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label}.</span> Every figure on this page is
        computed from the seeded AquaCity network and recorded scenarios — no live municipal data is
        used. Pressure values are proxy estimates.
      </DataNotice>

      <Card className="border-primary/20">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <Activity className="size-4" aria-hidden />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">{phaseLabel(data)}</p>
                <StatusBadge tone={isScenarioState ? "info" : "ok"}>
                  {context.phase === "baseline" ? "Live baseline" : "Scenario view"}
                </StatusBadge>
              </div>
              <p className="mt-1 text-xs text-muted">
                {context.scenario_id ? (
                  <>
                    Displaying{" "}
                    <Link
                      href={`/simulation/${context.scenario_id}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {context.scenario_id}
                    </Link>{" "}
                    · {scenarioTypeLabel(context.scenario_type ?? "")} · estimated active leak{" "}
                    {formatVolume(context.estimated_leakage_m3)} · estimated deficit{" "}
                    {formatVolume(context.estimated_deficit_m3)}
                  </>
                ) : (
                  "No active scenario. Supply meets demand across all five zones with zero modelled leakage."
                )}
              </p>
            </div>
          </div>
          <p className="shrink-0 font-mono text-[11px] text-muted">
            source limit {formatRate(metrics.source_limit_m3_day)}
          </p>
        </div>
        {feedback && (
          <div className="px-5 pb-4">
            <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>
          </div>
        )}
        {error && (
          <div className="px-5 pb-4">
            <InlineFeedback tone="crit">{error}</InlineFeedback>
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total supply"
          value={formatNumber(metrics.total_supply_m3_day)}
          unit="m³/day"
          hint={`Source limit ${formatRate(metrics.source_limit_m3_day)}`}
          icon={Droplets}
          tone="info"
        />
        <StatCard
          label="Total demand"
          value={formatNumber(metrics.total_demand_m3_day)}
          unit="m³/day"
          hint={`Unmet ${formatRate(metrics.total_unmet_m3_day)}`}
          icon={Waves}
          tone="neutral"
        />
        <StatCard
          label="Supply efficiency"
          value={formatPct(metrics.supply_efficiency_pct, 1)}
          hint="Supplied volume ÷ total demand"
          icon={CircleGauge}
          tone={metrics.supply_efficiency_pct >= 98 ? "ok" : metrics.supply_efficiency_pct >= 85 ? "warn" : "crit"}
        />
        <StatCard
          label="Reservoir storage"
          value={formatNumber(metrics.storage_m3)}
          unit="m³"
          hint={`${formatPct(storageRatio * 100, 0)} of ${formatNumber(metrics.storage_capacity_m3)} m³ capacity`}
          icon={Gauge}
          tone="info"
        />
        <StatCard
          label="Average pressure (proxy)"
          value={formatNumber(metrics.average_pressure_bar, 2)}
          unit="bar"
          hint="Heuristic proxy — not a hydraulic solver"
          icon={Gauge}
          tone={metrics.average_pressure_bar >= 2.2 ? "ok" : metrics.average_pressure_bar >= 1.5 ? "warn" : "crit"}
        />
        <StatCard
          label="Active alerts"
          value={formatNumber(metrics.active_alert_count)}
          unit="alerts"
          hint={metrics.estimated_leakage_m3 > 0 ? `Est. leak loss ${formatVolume(metrics.estimated_leakage_m3)}` : "No leakage in current state"}
          icon={BellRing}
          tone={metrics.active_alert_count > 0 ? "warn" : "ok"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Supply vs demand by zone"
            description="Daily volumes (m³/day) for the currently displayed network state"
          />
          <div className="h-80 px-2 pt-4 pb-2 sm:px-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.supply_vs_demand} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#293a52" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={{ stroke: "#293a52" }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value, name) => [
                    `${formatNumber(Number(value))} m³/day`,
                    name === "demand_m3_day" ? "Demand" : "Supplied",
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12, color: "#94a3b8" }}
                  formatter={(value) => (value === "demand_m3_day" ? "Demand" : "Supplied")}
                />
                <Bar dataKey="demand_m3_day" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={30} />
                <Bar dataKey="supplied_m3_day" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Zone health"
            description="Supply ratio and pressure proxy thresholds"
            action={<StatusBadge tone="info" dot={false}>{zoneHealth.length} zones</StatusBadge>}
          />
          <ul className="divide-y divide-line">
            {zoneHealth.map((zone) => (
              <li key={zone.zone_id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href="/gis-map"
                      className="truncate text-sm font-medium hover:text-primary"
                    >
                      {zone.name}
                    </Link>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">
                      {zone.zone_id} · {zone.zone_type}
                    </p>
                  </div>
                  <StatusBadge tone={statusTone(zone.status)}>{zone.status}</StatusBadge>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    {formatNumber(zone.supplied_m3_day)} / {formatNumber(zone.demand_m3_day)} m³/day
                  </span>
                  <span className="font-mono">
                    {formatPct(zone.supply_ratio * 100, 1)} · {formatBar(zone.pressure_proxy_bar)}
                  </span>
                </div>
                <ProgressBar
                  value={zone.supply_ratio}
                  tone={zone.status === "healthy" ? "ok" : zone.status === "warning" ? "warn" : "crit"}
                  className="mt-2"
                />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Recent simulations"
            description="Latest created scenarios and recorded outcomes"
            action={
              <Link href="/simulation" className="text-xs font-medium text-primary hover:underline">
                Open workbench
              </Link>
            }
          />
          {data.recent_scenarios.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No simulations recorded yet"
              description="Create a leak, pump failure, shortage or demand surge scenario to compare impacted and optimized network states."
              action={
                <Link
                  href="/simulation"
                  className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-canvas"
                >
                  Create first scenario
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] tracking-wide text-muted uppercase">
                    <th className="px-5 py-2.5 font-medium">Scenario</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Supply after</th>
                    <th className="px-3 py-2.5 font-medium">Loss</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.recent_scenarios.map((scenario) => (
                    <tr key={scenario.id} className="transition-colors hover:bg-elevated/50">
                      <td className="px-5 py-3">
                        <p className="font-medium">{scenario.name}</p>
                        <p className="font-mono text-[11px] text-muted">
                          {scenario.id} · {formatDateTime(scenario.created_at)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">
                        {scenarioTypeLabel(scenario.scenario_type)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge tone={statusTone(scenario.status)}>{scenario.status}</StatusBadge>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">
                        {scenario.supply_after_m3_day !== undefined
                          ? `${formatNumber(scenario.supply_after_m3_day)} m³/day`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">
                        {scenario.estimated_water_loss_m3 !== undefined
                          ? formatVolume(scenario.estimated_water_loss_m3)
                          : "—"}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/simulation/${scenario.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          Open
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

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Active alerts"
              description="Generated by the displayed simulation"
              action={
                <Link href="/alerts" className="text-xs font-medium text-primary hover:underline">
                  All alerts
                </Link>
              }
            />
            {data.active_alerts.length === 0 ? (
              <EmptyState
                icon={BellRing}
                title="No active alerts"
                description="Simulation-generated alerts appear here and are resolved when the network is reset or a scenario is re-run."
              />
            ) : (
              <ul className="divide-y divide-line">
                {data.active_alerts.slice(0, 4).map((alert) => (
                  <li key={alert.id} className="px-5 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium">{alert.title}</p>
                      <StatusBadge tone={severityTone(alert.severity)}>{alert.severity}</StatusBadge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{alert.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent events" description="Scenario activity log" />
            {data.recent_events.length === 0 ? (
              <p className="px-5 py-6 text-xs text-muted">No simulation events recorded yet.</p>
            ) : (
              <ol className="divide-y divide-line">
                {data.recent_events.map((event) => (
                  <li key={event.id} className="flex gap-3 px-5 py-3">
                    <Clock className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-xs leading-relaxed text-ink">{event.description}</p>
                      <p className="mt-1 font-mono text-[10px] text-muted">
                        {event.event_type} · {formatDateTime(event.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Operational summary"
            description="Rule-based narrative generated from calculated network state"
          />
          <p className="px-5 py-4 text-sm leading-relaxed text-muted">{data.operational_summary}</p>
        </Card>
        <Card>
          <CardHeader title="Model assumptions" description="How these figures are calculated" />
          <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-muted">
            {data.assumptions.map((assumption) => (
              <li key={assumption} className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                {assumption}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

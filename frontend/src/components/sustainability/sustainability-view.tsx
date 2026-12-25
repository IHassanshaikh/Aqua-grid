"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CircleGauge,
  Droplets,
  Leaf,
  RefreshCw,
  Recycle,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  LoadingPanel,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/shared/ui";
import { useApi } from "@/hooks/use-api";
import { scenarioTypeLabel } from "@/lib/status";
import {
  formatDateTime,
  formatNumber,
  formatPct,
  formatVolume,
  humanize,
} from "@/lib/utils";
import type { SustainabilityResponse } from "@/types/api";

const TOOLTIP_STYLE = {
  backgroundColor: "#1d2d44",
  border: "1px solid #293a52",
  borderRadius: 8,
  fontSize: 12,
  color: "#f1f5f9",
};

export function SustainabilityView() {
  const { data, error, loading, reload } = useApi<SustainabilityResponse>(
    "/analytics/sustainability",
    { refreshMs: 20000 },
  );

  if (loading && !data) return <LoadingPanel label="Calculating sustainability analytics…" />;
  if (error && !data) return <ErrorPanel message={error} onRetry={reload} />;
  if (!data) return <LoadingPanel />;

  const { summary, scenarios } = data;
  const efficiencyChart = [
    {
      name: "Supply efficiency",
      impacted: summary.supply_efficiency_before_pct,
      optimized: summary.supply_efficiency_after_pct,
    },
    {
      name: "Allocation efficiency",
      impacted: summary.allocation_efficiency_before_pct,
      optimized: summary.allocation_efficiency_after_pct,
    },
  ];
  const hasLeakBaseline = summary.leak_loss_before_m3 > 0;
  const scenarioChart = scenarios.map((scenario) => ({
    id: scenario.scenario_id,
    name: scenario.name.length > 22 ? `${scenario.name.slice(0, 21)}…` : scenario.name,
    saved: Math.round(scenario.water_saved_m3),
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Sustainability"
        subtitle="Cumulative water-saved, leakage-reduction and efficiency estimates calculated from every currently optimized AquaCity scenario."
        actions={
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
          >
            <RefreshCw
              className={`size-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden
            />
            Refresh
          </button>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">{data.data_label}.</span> Only scenarios whose
        optimizer result is currently recorded (status <span className="font-mono text-ink">optimized</span>)
        are included in totals. Values are scenario-window estimates, not audited or metered utility
        savings.
      </DataNotice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Estimated water saved"
          value={formatNumber(summary.estimated_water_saved_m3)}
          unit="m³"
          hint={`${formatNumber(summary.recovered_supply_volume_m3)} m³ recovered supply + ${formatNumber(summary.leak_loss_avoided_m3)} m³ leak avoided`}
          icon={Droplets}
          tone="ok"
        />
        <StatCard
          label="Leakage reduction"
          value={hasLeakBaseline ? formatPct(summary.leakage_reduction_pct, 1) : "—"}
          hint={
            hasLeakBaseline
              ? `${formatNumber(summary.leak_loss_before_m3)} → ${formatNumber(summary.leak_loss_after_m3)} m³ modelled leak loss`
              : "No leaking scenarios in the recorded optimized set"
          }
          icon={ShieldCheck}
          tone={hasLeakBaseline ? (summary.leakage_reduction_pct > 0 ? "ok" : "warn") : "neutral"}
        />
        <StatCard
          label="Shortage reduction"
          value={formatNumber(summary.shortage_reduction_m3)}
          unit="m³"
          hint="Unmet-demand volume avoided across optimized scenarios"
          icon={Recycle}
          tone={summary.shortage_reduction_m3 > 0 ? "ok" : "neutral"}
        />
        <StatCard
          label="Optimized scenarios"
          value={formatNumber(data.recorded_optimized_scenarios)}
          unit="scenarios"
          hint={`Avg. supply efficiency ${formatPct(summary.supply_efficiency_after_pct, 1)} after optimization`}
          icon={Sparkles}
          tone={data.recorded_optimized_scenarios > 0 ? "info" : "neutral"}
        />
      </div>

      {scenarios.length === 0 ? (
        <Card>
          <EmptyState
            icon={Leaf}
            title="No optimized scenarios recorded yet"
            description="Open the simulation workbench, run a scenario, and then run the allocation optimizer. Its water-saved and efficiency results will accumulate here."
            action={
              <Link
                href="/simulation"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
              >
                Open simulation workbench
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Efficiency: impacted vs optimized"
                description="Averages across the recorded optimized scenarios (%)"
              />
              <div className="h-72 px-2 pt-4 pb-3 sm:px-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={efficiencyChart}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#293a52" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={{ stroke: "#293a52" }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={44}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value, name) => [
                        `${formatNumber(Number(value), 1)}%`,
                        name === "impacted" ? "Impacted (unoptimized)" : "Optimized",
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(value) =>
                        value === "impacted" ? "Impacted (unoptimized)" : "Optimized"
                      }
                    />
                    <Bar
                      dataKey="impacted"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={46}
                    />
                    <Bar
                      dataKey="optimized"
                      fill="#22d3ee"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={46}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 divide-x divide-line border-t border-line text-xs">
                <div className="px-5 py-3">
                  <p className="text-[10px] tracking-wide text-muted uppercase">
                    Supply efficiency
                  </p>
                  <p className="mt-1 font-mono font-medium">
                    {formatPct(summary.supply_efficiency_before_pct, 1)} →{" "}
                    <span className="text-primary">
                      {formatPct(summary.supply_efficiency_after_pct, 1)}
                    </span>
                  </p>
                </div>
                <div className="px-5 py-3">
                  <p className="text-[10px] tracking-wide text-muted uppercase">
                    Priority allocation efficiency
                  </p>
                  <p className="mt-1 font-mono font-medium">
                    {formatPct(summary.allocation_efficiency_before_pct, 1)} →{" "}
                    <span className="text-primary">
                      {formatPct(summary.allocation_efficiency_after_pct, 1)}
                    </span>
                  </p>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Scenario water saved"
                description="Estimated cubic metres saved per optimized scenario"
                action={
                  <StatusBadge tone="info" dot={false}>
                    {scenarios.length} scenario{scenarios.length === 1 ? "" : "s"}
                  </StatusBadge>
                }
              />
              <div className="h-72 px-2 pt-4 pb-3 sm:px-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={scenarioChart}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#293a52" vertical={false} />
                    <XAxis
                      dataKey="id"
                      tick={{ fill: "#94a3b8", fontSize: 10 }}
                      axisLine={{ stroke: "#293a52" }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={54}
                      tickFormatter={(value) => formatNumber(Number(value))}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      labelFormatter={(label) => `Scenario ${label}`}
                      formatter={(value) => [
                        `${formatNumber(Number(value))} m³`,
                        "Estimated water saved",
                      ]}
                    />
                    <Bar dataKey="saved" radius={[4, 4, 0, 0]} maxBarSize={38}>
                      {scenarioChart.map((row, index) => (
                        <Cell
                          key={row.id}
                          fill={index % 2 === 0 ? "#22d3ee" : "#34d399"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs">
                <span className="flex items-center gap-2 text-muted">
                  <Zap className="size-3.5 text-primary" aria-hidden />
                  Pumping energy (assumed 0.45 kWh/m³)
                </span>
                <span className="font-mono">
                  {formatNumber(summary.energy_before_kwh_day)} →{" "}
                  <span className="text-primary">
                    {formatNumber(summary.energy_after_kwh_day)} kWh/day
                  </span>
                </span>
              </div>
              <p className="border-t border-line px-5 py-2.5 text-[11px] text-muted">
                {summary.energy_note}. Optimized states may pump more water to recover supply, so
                energy is shown for transparency rather than as a savings claim.
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Optimized scenario ledger"
              description="Every included scenario with its recorded optimization summary"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-left text-xs">
                <thead className="bg-elevated/40 text-[10px] tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Scenario</th>
                    <th className="px-3 py-3 font-medium">Type</th>
                    <th className="px-3 py-3 text-right font-medium">Duration</th>
                    <th className="px-3 py-3 text-right font-medium">Water saved</th>
                    <th className="px-3 py-3 text-right font-medium">Recovered supply</th>
                    <th className="px-3 py-3 text-right font-medium">Leak avoided</th>
                    <th className="px-3 py-3 text-right font-medium">Shortage reduction</th>
                    <th className="px-3 py-3 font-medium">Supply efficiency</th>
                    <th className="px-3 py-3 font-medium">Allocation efficiency</th>
                    <th className="px-3 py-3 text-right font-medium">Energy after</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {scenarios.map((scenario) => (
                    <tr
                      key={scenario.scenario_id}
                      className="transition-colors hover:bg-elevated/30"
                    >
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{scenario.name}</p>
                        <p className="font-mono text-[10px] text-muted">
                          {scenario.scenario_id} · {formatDateTime(scenario.created_at)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {scenarioTypeLabel(scenario.scenario_type)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatNumber(scenario.duration_hours)} h
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-medium text-ok">
                        {formatVolume(scenario.water_saved_m3)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatNumber(scenario.recovered_supply_volume_m3)} m³
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatNumber(scenario.leak_loss_avoided_m3)} m³
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatNumber(scenario.shortage_reduction_m3)} m³
                      </td>
                      <td className="w-36 px-3 py-3">
                        <p className="font-mono text-[11px]">
                          {formatPct(scenario.supply_efficiency_before_pct, 1)} →{" "}
                          {formatPct(scenario.supply_efficiency_after_pct, 1)}
                        </p>
                        <ProgressBar
                          value={scenario.supply_efficiency_after_pct / 100}
                          tone="info"
                          className="mt-1.5"
                        />
                      </td>
                      <td className="w-36 px-3 py-3">
                        <p className="font-mono text-[11px]">
                          {formatPct(scenario.allocation_efficiency_before_pct, 1)} →{" "}
                          {formatPct(scenario.allocation_efficiency_after_pct, 1)}
                        </p>
                        <ProgressBar
                          value={scenario.allocation_efficiency_after_pct / 100}
                          tone="ok"
                          className="mt-1.5"
                        />
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatNumber(scenario.energy_after_kwh_day)} kWh/day
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/simulation/${encodeURIComponent(scenario.scenario_id)}`}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Analysis
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card>
        <CardHeader
          title="How these figures are defined"
          description="Explicit formulas and model boundaries"
          action={<CircleGauge className="size-4 text-primary" aria-hidden />}
        />
        <ul className="grid gap-2.5 px-5 py-4 text-xs leading-relaxed text-muted lg:grid-cols-2">
          {data.assumptions.map((assumption) => (
            <li key={assumption} className="flex gap-2">
              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
              {assumption}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Droplets className="size-3.5 text-primary" aria-hidden />
            {humanize("simulated")} scenario estimates
          </span>
          <Link href="/simulation" className="ml-auto font-medium text-primary hover:underline">
            Run or optimize another scenario →
          </Link>
        </div>
      </Card>
    </div>
  );
}

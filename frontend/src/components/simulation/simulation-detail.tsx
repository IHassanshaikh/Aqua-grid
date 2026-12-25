"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CirclePlay,
  ClipboardList,
  Cpu,
  Droplets,
  Gauge,
  ListChecks,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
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
  ErrorPanel,
  InlineFeedback,
  KeyValue,
  LoadingPanel,
  PageHeader,
  StatCard,
} from "@/components/shared/ui";
import { errorMessage, useApi } from "@/hooks/use-api";
import {
  optimizeSimulation,
  resetSimulations,
  runSimulation,
} from "@/lib/api-client";
import { scenarioTypeLabel, severityTone, statusTone } from "@/lib/status";
import {
  formatBar,
  formatDateTime,
  formatNumber,
  formatPct,
  formatRate,
  formatVolume,
  humanize,
} from "@/lib/utils";
import type {
  ScenarioDetail,
  SimulationResults,
} from "@/types/api";

const TOOLTIP_STYLE = {
  backgroundColor: "#1d2d44",
  border: "1px solid #293a52",
  borderRadius: 8,
  fontSize: 12,
  color: "#f1f5f9",
};

function efficiency(supply: number, demand: number) {
  if (!demand) return 100;
  return Math.round((supply / demand) * 1000) / 10;
}

export function SimulationDetail({ scenarioId }: { scenarioId: string }) {
  const detail = useApi<ScenarioDetail>(
    `/simulations/${encodeURIComponent(scenarioId)}`,
  );
  const hasResults = Boolean(detail.data?.has_results);
  const results = useApi<SimulationResults>(
    hasResults
      ? `/simulations/${encodeURIComponent(scenarioId)}/results`
      : null,
  );

  const [pending, setPending] = useState<"run" | "optimize" | "reset" | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "crit" | "info";
    text: string;
  } | null>(null);

  async function refreshAll() {
    detail.reload();
    results.reload();
  }

  async function handleRun() {
    setPending("run");
    setFeedback(null);
    try {
      await runSimulation(scenarioId);
      setFeedback({
        tone: "ok",
        text: "Simulation completed. Impacted network state and alerts were recorded.",
      });
      await refreshAll();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setPending(null);
    }
  }

  async function handleOptimize() {
    setPending("optimize");
    setFeedback(null);
    try {
      await optimizeSimulation(scenarioId);
      setFeedback({
        tone: "ok",
        text: "Allocation optimizer finished. Optimized network state, allocations and water-saved estimates were recorded.",
      });
      await refreshAll();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setPending(null);
    }
  }

  async function handleReset() {
    setPending("reset");
    setFeedback(null);
    try {
      const reset = await resetSimulations();
      setFeedback({
        tone: "ok",
        text: `Network reset to baseline. ${reset.reset_scenarios} scenario(s) marked reset and ${reset.resolved_alerts} alert(s) resolved. Recorded results remain viewable here.`,
      });
      await refreshAll();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setPending(null);
    }
  }

  if (detail.loading && !detail.data) {
    return <LoadingPanel label="Loading scenario…" />;
  }
  if (detail.error && !detail.data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/simulation"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to simulation workbench
        </Link>
        <ErrorPanel message={detail.error} onRetry={detail.reload} />
      </div>
    );
  }
  if (!detail.data) return <LoadingPanel />;

  const scenario = detail.data;
  const data = results.data;
  const optimized = data?.optimized ?? null;
  const optimization = data?.optimization ?? null;
  const busy = pending !== null;
  const targetLabel =
    scenario.target_asset_id ??
    (scenario.scenario_type === "water_shortage" ? "Treatment source supply" : "—");

  const zoneChart =
    data?.baseline.zones.map((zone) => {
      const after = data.impacted.zones.find((row) => row.zone_id === zone.zone_id);
      const opt = data.optimized?.zones.find((row) => row.zone_id === zone.zone_id);
      return {
        name: zone.name,
        baseline: zone.supplied_m3_day,
        impacted: after?.supplied_m3_day ?? 0,
        optimized: opt?.supplied_m3_day ?? 0,
      };
    }) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link
        href="/simulation"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to simulation workbench
      </Link>

      <PageHeader
        title={scenario.name}
        subtitle={`${scenario.id} · ${scenarioTypeLabel(scenario.scenario_type)} · created ${formatDateTime(scenario.created_at)}`}
        actions={
          <>
            {hasResults && (
              <button
                type="button"
                onClick={handleRun}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink disabled:opacity-60"
              >
                <RefreshCw
                  className={`size-3.5 ${pending === "run" ? "animate-spin" : ""}`}
                  aria-hidden
                />
                {pending === "run" ? "Re-running…" : "Re-run simulation"}
              </button>
            )}
            {!hasResults ? (
              <button
                type="button"
                onClick={handleRun}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <CirclePlay className="size-3.5" aria-hidden />
                {pending === "run" ? "Running simulation…" : "Run simulation"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOptimize}
                disabled={busy || results.loading}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <Sparkles className="size-3.5" aria-hidden />
                {pending === "optimize"
                  ? "Optimizing…"
                  : optimization
                    ? "Re-run optimizer"
                    : "Optimize allocation"}
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={statusTone(scenario.status)}>{scenario.status}</StatusBadge>
        <StatusBadge tone="neutral" dot={false}>
          {scenarioTypeLabel(scenario.scenario_type)}
        </StatusBadge>
        {data?.optimization_available && <StatusBadge tone="info">Optimized state recorded</StatusBadge>}
        {scenario.status !== "reset" && hasResults && (
          <button
            type="button"
            onClick={handleReset}
            disabled={busy}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-primary/40 hover:text-ink disabled:opacity-60"
          >
            <RotateCcw className={`size-3.5 ${pending === "reset" ? "animate-spin" : ""}`} aria-hidden />
            {pending === "reset" ? "Resetting…" : "Reset network to baseline"}
          </button>
        )}
      </div>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      {data && (
        <DataNotice>
          <span className="font-medium text-ink">Simulated scenario data.</span>{" "}
          {data.event ?? "Impacted and optimized states are calculated from the AquaCity network model."}{" "}
          Baseline supply {formatRate(data.supply_before_m3_day)}; impacted supply{" "}
          {formatRate(data.supply_after_m3_day)}; estimated leak loss{" "}
          {formatVolume(data.estimated_water_loss_m3)}; estimated volume deficit{" "}
          {formatVolume(data.estimated_deficit_m3)} over {formatNumber(data.duration_hours)} hours.
        </DataNotice>
      )}

      <Card>
        <CardHeader
          title="Scenario parameters"
          description="Stored configuration and record metadata"
          action={
            results.loading && data ? (
              <span className="inline-flex items-center gap-2 text-xs text-muted">
                <RefreshCw className="size-3.5 animate-spin" aria-hidden />
                Refreshing results…
              </span>
            ) : undefined
          }
        />
        <dl className="grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <KeyValue label="Scenario ID" mono>{scenario.id}</KeyValue>
          <KeyValue label="Type">{scenarioTypeLabel(scenario.scenario_type)}</KeyValue>
          <KeyValue label="Target" mono>{targetLabel}</KeyValue>
          <KeyValue label="Severity">{formatPct(scenario.severity * 100)}</KeyValue>
          <KeyValue label="Duration">{formatNumber(scenario.duration_hours)} h</KeyValue>
          <KeyValue label="Created">{formatDateTime(scenario.created_at)}</KeyValue>
          {data && (
            <>
              <KeyValue label="Affected zones">
                {data.affected_zones.length ? data.affected_zones.join(", ") : "None"}
              </KeyValue>
              <KeyValue label="Affected assets" mono>
                {data.affected_assets.length ? data.affected_assets.join(", ") : "None"}
              </KeyValue>
              <KeyValue label="Average pressure before">{formatBar(data.average_pressure_before)}</KeyValue>
              <KeyValue label="Average pressure after">{formatBar(data.average_pressure_after)}</KeyValue>
              <KeyValue label="Demand before → after">
                {formatNumber(data.demand_before_m3_day)} → {formatNumber(data.demand_after_m3_day)} m³/day
              </KeyValue>
              <KeyValue label="Recorded">{formatDateTime(data.created_at)}</KeyValue>
            </>
          )}
        </dl>
      </Card>

      {!hasResults ? (
        <Card>
          <CardHeader
            title="Impacted state not calculated yet"
            description="Run the deterministic network model to record before/after flows, zone impacts and alerts"
          />
          <div className="space-y-4 p-5">
            <p className="max-w-3xl text-sm leading-relaxed text-muted">
              This scenario has been configured but not executed. Running it evaluates the impacted
              network with the event applied, compares it with the live baseline and stores the
              result. After that, the OR-Tools allocation optimizer can be run to calculate the
              priority-aware response.
            </p>
            <button
              type="button"
              onClick={handleRun}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <CirclePlay className="size-4" aria-hidden />
              {pending === "run" ? "Running simulation…" : "Run simulation"}
            </button>
          </div>
        </Card>
      ) : results.loading && !data ? (
        <LoadingPanel label="Loading recorded results…" />
      ) : results.error && !data ? (
        <ErrorPanel message={results.error} onRetry={results.reload} />
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Supply after event"
              value={formatNumber(data.supply_after_m3_day)}
              unit="m³/day"
              hint={`Baseline ${formatRate(data.supply_before_m3_day)}`}
              icon={Droplets}
              tone={data.supply_after_m3_day < data.supply_before_m3_day - 0.5 ? "warn" : "ok"}
            />
            <StatCard
              label="Demand during event"
              value={formatNumber(data.demand_after_m3_day)}
              unit="m³/day"
              hint={`Baseline ${formatRate(data.demand_before_m3_day)}`}
              icon={Waves}
              tone="neutral"
            />
            <StatCard
              label="Supply efficiency"
              value={formatPct(efficiency(data.supply_after_m3_day, data.demand_after_m3_day), 1)}
              hint={`Baseline ${formatPct(efficiency(data.supply_before_m3_day, data.demand_before_m3_day), 1)}`}
              icon={Gauge}
              tone={
                efficiency(data.supply_after_m3_day, data.demand_after_m3_day) >= 98
                  ? "ok"
                  : efficiency(data.supply_after_m3_day, data.demand_after_m3_day) >= 85
                    ? "warn"
                    : "crit"
              }
            />
            <StatCard
              label="Estimated leak loss"
              value={formatNumber(data.estimated_water_loss_m3)}
              unit="m³"
              hint={
                data.estimated_water_loss_m3 > 0
                  ? "Baseline pipe flow × severity × 0.25 × duration ÷ 24"
                  : "No pipeline leak in this scenario"
              }
              icon={ShieldAlert}
              tone={data.estimated_water_loss_m3 > 0 ? "crit" : "neutral"}
            />
            <StatCard
              label="Estimated volume deficit"
              value={formatNumber(data.estimated_deficit_m3)}
              unit="m³"
              hint="Unmet demand rate × duration ÷ 24"
              icon={ClipboardList}
              tone={data.estimated_deficit_m3 > 0 ? "warn" : "ok"}
            />
            <StatCard
              label="Average pressure (proxy)"
              value={formatNumber(data.average_pressure_after, 2)}
              unit="bar"
              hint={`Baseline ${formatBar(data.average_pressure_before)} · not a hydraulic solver`}
              icon={Gauge}
              tone={data.average_pressure_after >= 2.2 ? "ok" : data.average_pressure_after >= 1.5 ? "warn" : "crit"}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader
                title="Zone supply before / after"
                description="Baseline vs impacted vs optimized supplied volume (m³/day)"
              />
              <div className="h-80 px-2 pt-4 pb-2 sm:px-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={zoneChart} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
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
                        name === "baseline"
                          ? "Baseline"
                          : name === "impacted"
                            ? "Impacted"
                            : "Optimized",
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(value) =>
                        value === "baseline"
                          ? "Baseline"
                          : value === "impacted"
                            ? "Impacted"
                            : "Optimized"
                      }
                    />
                    <Bar dataKey="baseline" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="impacted" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    {optimized && (
                      <Bar dataKey="optimized" fill="#22d3ee" radius={4} maxBarSize={24} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader
                title="Rule-based explanation"
                description={`${data.explanation.provider} · ${data.explanation.generator}`}
              />
              <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-muted">
                {data.explanation.text.split("\n\n").map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Priority-aware optimization"
              description="OR-Tools linear program allocation with priority weights and a network lifeline floor"
              action={
                optimized && optimization ? (
                  <StatusBadge tone="info">Solved · {optimization.optimized_total_supplied_m3_day > optimization.impacted_total_supplied_m3_day ? "improved" : "no extra supply"}</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Not run</StatusBadge>
                )
              }
            />
            {optimized && optimization ? (
              <div className="space-y-5 p-5">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    label="Optimized supply"
                    value={formatRate(optimization.optimized_total_supplied_m3_day)}
                    hint={`Impacted ${formatRate(optimization.impacted_total_supplied_m3_day)}`}
                  />
                  <MetricTile
                    label="Estimated water saved"
                    value={formatVolume(optimization.water_saved_m3)}
                    hint={`Recovered ${formatNumber(optimization.recovered_supply_volume_m3)} m³ + leak avoided ${formatNumber(optimization.leak_loss_avoided_m3)} m³`}
                  />
                  <MetricTile
                    label="Shortage reduction"
                    value={formatVolume(optimization.shortage_reduction_m3)}
                    hint={`Unmet demand ${formatPct(optimization.unmet_reduction_pct, 1)} lower over the event`}
                  />
                  <MetricTile
                    label="Leak loss before → after"
                    value={`${formatNumber(optimization.leak_loss_before_m3)} → ${formatNumber(optimization.leak_loss_after_m3)} m³`}
                    hint={`Avoided ${formatNumber(optimization.leak_loss_avoided_m3)} m³`}
                  />
                  <MetricTile
                    label="Supply efficiency"
                    value={`${formatPct(optimization.supply_efficiency_before_pct, 1)} → ${formatPct(optimization.supply_efficiency_after_pct, 1)}`}
                    hint="Supplied ÷ demand for the event"
                  />
                  <MetricTile
                    label="Allocation efficiency"
                    value={`${formatPct(optimization.allocation_efficiency_before_pct, 1)} → ${formatPct(optimization.allocation_efficiency_after_pct, 1)}`}
                    hint="Priority-weighted demand served"
                  />
                  <MetricTile
                    label="Energy estimate (assumption)"
                    value={`${formatNumber(optimization.energy.impacted_kwh_day)} → ${formatNumber(optimization.energy.optimized_kwh_day)} kWh/day`}
                    hint={`${optimization.energy.energy_per_m3_kwh} kWh/m³ pumped assumed`}
                    wide
                  />
                </div>

                {optimization.actions.length > 0 && (
                  <div>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
                      <ListChecks className="size-3.5 text-primary" aria-hidden />
                      Recommended actions from the optimizer
                    </h3>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-muted">
                      {optimization.actions.map((action) => (
                        <li key={action} className="flex gap-2">
                          <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="bg-elevated/50 text-[10px] tracking-wide text-muted uppercase">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Zone</th>
                        <th className="px-3 py-2.5 text-right font-medium">Demand</th>
                        <th className="px-3 py-2.5 text-right font-medium">Priority</th>
                        <th className="px-3 py-2.5 text-right font-medium">Baseline</th>
                        <th className="px-3 py-2.5 text-right font-medium">Impacted</th>
                        <th className="px-3 py-2.5 text-right font-medium">Optimized</th>
                        <th className="px-3 py-2.5 text-right font-medium">Unmet before → after</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono">
                      {data.allocations.map((row) => (
                        <tr key={row.zone_id}>
                          <td className="px-3 py-2.5 font-sans text-ink">{row.zone_id}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(row.demand_m3_day)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(row.priority_weight, 2)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(row.baseline_supply_m3_day)}</td>
                          <td className="px-3 py-2.5 text-right text-warn">{formatNumber(row.impacted_supply_m3_day)}</td>
                          <td className="px-3 py-2.5 text-right text-primary">{formatNumber(row.optimized_supply_m3_day)}</td>
                          <td className="px-3 py-2.5 text-right">
                            {formatNumber(row.unmet_before_m3_day)} → {formatNumber(row.unmet_after_m3_day)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] leading-relaxed text-muted">
                  {optimization.energy.note} Water saved is an estimate for the scenario window, not
                  metered utility savings.
                </p>
              </div>
            ) : (
              <div className="space-y-4 p-5">
                <p className="max-w-3xl text-sm leading-relaxed text-muted">
                  The impacted state is recorded. Run the optimizer to solve a linear program that
                  maximizes priority-weighted demand served while keeping every zone above a
                  network-wide lifeline fraction. Standby pumps may be activated, failed pumps stay
                  unavailable and a leaking pipe keeps its reduced capacity.
                </p>
                <button
                  type="button"
                  onClick={handleOptimize}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  <Sparkles className="size-4" aria-hidden />
                  {pending === "optimize" ? "Solving allocation LP…" : "Run allocation optimizer"}
                </button>
                <div className="flex flex-wrap gap-2 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-2.5 py-1">
                    <Cpu className="size-3" aria-hidden /> OR-Tools LP (GLOP/CBC)
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-2.5 py-1">
                    Objective: priority-weighted fraction served
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-2.5 py-1">
                    Lifeline floor per zone
                  </span>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Network impact by pipeline"
              description="Daily flows before the event, after the event and after optimization (m³/day)"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="bg-elevated/50 text-[10px] tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Pipeline</th>
                    <th className="px-3 py-2.5 text-right font-medium">Capacity</th>
                    <th className="px-3 py-2.5 text-right font-medium">Baseline</th>
                    <th className="px-3 py-2.5 text-right font-medium">Impacted</th>
                    {optimized && (
                      <th className="px-3 py-2.5 text-right font-medium">Optimized</th>
                    )}
                    <th className="px-4 py-2.5 font-medium">Impacted status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono">
                  {data.comparison.map((row) => {
                    const changed =
                      Math.abs(row.impacted_flow_m3_day - row.baseline_flow_m3_day) > 1 ||
                      row.impacted_status === "leaking";
                    return (
                      <tr
                        key={row.pipeline_id}
                        className={changed ? "bg-warn/5" : undefined}
                      >
                        <td className="px-4 py-2.5 font-sans">
                          <Link
                            href={`/infrastructure/${row.pipeline_id}`}
                            className="font-mono text-primary hover:underline"
                          >
                            {row.pipeline_id}
                          </Link>
                          <span className="ml-2 text-muted">{row.name}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-muted">
                          {formatNumber(row.capacity_m3_day)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {formatNumber(row.baseline_flow_m3_day)}
                        </td>
                        <td className={`px-3 py-2.5 text-right ${changed ? "text-warn" : ""}`}>
                          {formatNumber(row.impacted_flow_m3_day)}
                        </td>
                        {optimized && (
                          <td className="px-3 py-2.5 text-right text-primary">
                            {row.optimized_flow_m3_day !== undefined
                              ? formatNumber(row.optimized_flow_m3_day)
                              : "—"}
                          </td>
                        )}
                        <td className="px-4 py-2.5 font-sans">
                          <StatusBadge tone={statusTone(row.impacted_status)}>
                            {humanize(row.impacted_status)}
                          </StatusBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Scenario alerts"
                description="Generated from the impacted network state"
              />
              {data.alerts.length === 0 ? (
                <p className="px-5 py-6 text-xs text-muted">No alerts were generated for this scenario.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.alerts.map((alert) => (
                    <li key={alert.id} className="px-5 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">{alert.title}</p>
                        <div className="flex shrink-0 gap-1.5">
                          <StatusBadge tone={severityTone(alert.severity)}>{alert.severity}</StatusBadge>
                          <StatusBadge tone={statusTone(alert.status)}>{alert.status}</StatusBadge>
                        </div>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">{alert.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Model assumptions"
                description="How these scenario estimates are produced"
              />
              <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-muted">
                {data.assumptions.map((assumption) => (
                  <li key={assumption} className="flex gap-2">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    {assumption}
                  </li>
                ))}
                {optimization?.assumptions.map((assumption) => (
                  <li key={assumption} className="flex gap-2">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    {assumption}
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/overview"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
            >
              View on overview
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/digital-twin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
            >
              Open digital twin
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/sustainability"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
            >
              Sustainability analytics
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </>
      ) : (
        <LoadingPanel label="Loading recorded results…" />
      )}
    </div>
  );
}

function MetricTile({
  label,
  value,
  hint,
  wide = false,
}: {
  label: string;
  value: string;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border border-line bg-elevated/40 px-3.5 py-3 ${wide ? "sm:col-span-2" : ""}`}
    >
      <p className="text-[10px] font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 font-mono text-sm font-semibold text-ink">{value}</p>
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

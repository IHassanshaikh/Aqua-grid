"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";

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
  StatCard,
} from "@/components/shared/ui";
import { errorMessage, useApi } from "@/hooks/use-api";
import { resolveAlert } from "@/lib/api-client";
import { severityTone, statusTone } from "@/lib/status";
import { formatDateTime, humanize } from "@/lib/utils";
import type { AlertRow, AlertsResponse } from "@/types/api";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "resolved", label: "Resolved" },
] as const;

const SEVERITY_FILTERS = [
  { value: "all", label: "All severities" },
  { value: "critical", label: "Critical" },
  { value: "warning", label: "Warning" },
] as const;

export function AlertsView() {
  const [status, setStatus] = useState<string>("all");
  const [severity, setSeverity] = useState<string>("all");
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "crit";
    text: string;
  } | null>(null);

  const path = useMemo(() => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (severity !== "all") params.set("severity", severity);
    const qs = params.toString();
    return `/alerts${qs ? `?${qs}` : ""}`;
  }, [status, severity]);

  const { data, error, loading, reload } = useApi<AlertsResponse>(path, {
    refreshMs: 15000,
  });

  async function handleResolve(alert: AlertRow) {
    setResolvingId(alert.id);
    setFeedback(null);
    try {
      await resolveAlert(alert.id);
      setFeedback({
        tone: "ok",
        text: `Alert “${alert.title}” marked resolved manually. The dashboard will update on its next refresh.`,
      });
      reload();
    } catch (caught) {
      setFeedback({ tone: "crit", text: errorMessage(caught) });
    } finally {
      setResolvingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Alerts"
        subtitle="Simulation-generated warnings for impacted zones, failed pumps and reduced source supply, with manual resolution."
        actions={
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary/40 hover:text-ink"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden />
            Refresh
          </button>
        }
      />

      <DataNotice>
        <span className="font-medium text-ink">Simulation alerts only.</span> Alerts are created when
        a scenario is run and reflect the modelled impacted network state. They are not real
        municipal emergency notifications. Resetting or optimizing a scenario resolves its active
        alerts; resolving an alert here does not alter the simulated network state.
      </DataNotice>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Active alerts"
          value={data ? String(data.active_count) : "—"}
          unit="active"
          hint="Across the whole database, regardless of list filters"
          icon={BellRing}
          tone={(data?.active_count ?? 0) > 0 ? "warn" : "ok"}
        />
        <StatCard
          label="Alerts in this view"
          value={data ? String(data.count) : "—"}
          unit="rows"
          hint={`${status === "all" ? "All statuses" : humanize(status)} · ${severity === "all" ? "all severities" : humanize(severity)}`}
          icon={ShieldAlert}
          tone="info"
        />
        <StatCard
          label="Latest alert source"
          value={
            data?.alerts[0]?.scenario_id
              ? data.alerts[0].scenario_id
              : data?.alerts.length
                ? "Historical"
                : "None"
          }
          hint={
            data?.alerts[0]
              ? formatDateTime(data.alerts[0].created_at)
              : "No alerts match these filters"
          }
          icon={Clock}
          tone="neutral"
        />
      </div>

      <Card>
        <CardHeader
          title="Alert log"
          description="Newest alerts first; status filters are applied by the API"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-line bg-elevated/40 p-0.5">
                {STATUS_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setStatus(option.value)}
                    aria-pressed={status === option.value}
                    className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                      status === option.value
                        ? "bg-primary/15 font-medium text-primary"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
                aria-label="Filter by severity"
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px] text-ink outline-none focus:border-primary/60"
              >
                {SEVERITY_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {loading && !data ? (
          <div className="p-5">
            <LoadingPanel label="Loading alerts…" />
          </div>
        ) : error && !data ? (
          <div className="p-5">
            <ErrorPanel message={error} onRetry={reload} />
          </div>
        ) : error && data ? (
          <div className="px-5 pt-4">
            <InlineFeedback tone="crit">{error}</InlineFeedback>
          </div>
        ) : !data || data.alerts.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title={
              status === "active" && data?.active_count
                ? "No active alerts match these filters"
                : "No alerts match these filters"
            }
            description="Alerts appear after a scenario run impacts zones or assets. Try switching status or severity filters, or run a scenario from the simulation workbench."
            action={
              <Link
                href="/simulation"
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
              >
                Open simulation workbench
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {data.alerts.map((alert) => (
              <li key={alert.id} className="px-5 py-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <TriangleAlert
                        className={`size-4 ${
                          alert.severity === "critical" ? "text-crit" : "text-warn"
                        }`}
                        aria-hidden
                      />
                      <h3 className="text-sm font-semibold text-ink">{alert.title}</h3>
                      <StatusBadge tone={severityTone(alert.severity)}>
                        {alert.severity}
                      </StatusBadge>
                      <StatusBadge tone={statusTone(alert.status)}>
                        {humanize(alert.status)}
                      </StatusBadge>
                    </div>
                    <p className="mt-1.5 max-w-4xl text-xs leading-relaxed text-muted">
                      {alert.message}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-muted">
                      <span>alert #{alert.id}</span>
                      <span>created {formatDateTime(alert.created_at)}</span>
                      {alert.resolved_at && (
                        <span>resolved {formatDateTime(alert.resolved_at)}</span>
                      )}
                      {alert.zone_id && <span>zone {alert.zone_id}</span>}
                      {alert.asset_id && <span>asset {alert.asset_id}</span>}
                      {alert.scenario_id && (
                        <Link
                          href={`/simulation/${encodeURIComponent(alert.scenario_id)}`}
                          className="font-sans text-primary hover:underline"
                        >
                          scenario {alert.scenario_id} →
                        </Link>
                      )}
                    </div>
                  </div>
                  {alert.status === "active" && (
                    <button
                      type="button"
                      onClick={() => handleResolve(alert)}
                      disabled={resolvingId === alert.id}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-ok/30 bg-ok/10 px-3 py-1.5 text-xs font-medium text-ok transition-colors hover:bg-ok/20 disabled:opacity-60"
                    >
                      <CheckCircle2
                        className={`size-3.5 ${resolvingId === alert.id ? "animate-pulse" : ""}`}
                        aria-hidden
                      />
                      {resolvingId === alert.id ? "Resolving…" : "Mark resolved"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

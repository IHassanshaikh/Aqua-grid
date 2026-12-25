import type { Tone } from "@/components/shared/status-badge";

const OK_STATUSES = new Set([
  "healthy",
  "ok",
  "active",
  "completed",
  "optimized",
  "resolved",
  "connected",
  "low",
]);

const WARN_STATUSES = new Set([
  "warning",
  "moderate",
  "created",
  "standby",
  "medium",
  "planned",
]);

const CRIT_STATUSES = new Set([
  "critical",
  "high",
  "failed",
  "leaking",
  "offline",
  "unreachable",
]);

export function statusTone(status: string | null | undefined): Tone {
  const value = (status ?? "").toLowerCase();
  if (OK_STATUSES.has(value)) return "ok";
  if (WARN_STATUSES.has(value)) return "warn";
  if (CRIT_STATUSES.has(value)) return "crit";
  if (value === "info") return "info";
  return "neutral";
}

export function severityTone(severity: string | null | undefined): Tone {
  const value = (severity ?? "").toLowerCase();
  if (value === "critical") return "crit";
  if (value === "warning") return "warn";
  if (value === "info") return "info";
  return "neutral";
}

export function riskTone(level: string | null | undefined): Tone {
  const value = (level ?? "").toLowerCase();
  if (value === "critical") return "crit";
  if (value === "high") return "crit";
  if (value === "moderate") return "warn";
  if (value === "low") return "ok";
  return "neutral";
}

export function scenarioTypeLabel(type: string): string {
  switch (type) {
    case "pipeline_leak":
      return "Pipeline leak";
    case "pump_failure":
      return "Pump failure";
    case "water_shortage":
      return "Water shortage";
    case "demand_surge":
      return "Demand surge";
    default:
      return type.replaceAll("_", " ");
  }
}

export const ZONE_COLORS: Record<string, string> = {
  healthy: "#22c55e",
  warning: "#f59e0b",
  critical: "#ef4444",
};

export const STATUS_HEX = {
  primary: "#22d3ee",
  blue: "#3b82f6",
  ok: "#22c55e",
  warn: "#f59e0b",
  crit: "#ef4444",
  muted: "#94a3b8",
  idle: "#475569",
  line: "#293a52",
  canvas: "#0b1220",
} as const;

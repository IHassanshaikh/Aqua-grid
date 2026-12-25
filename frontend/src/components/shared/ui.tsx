"use client";

import {
  AlertTriangle,
  Inbox,
  Info,
  Loader2,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function DataNotice({
  children,
  tone = "info",
  className,
}: {
  children: React.ReactNode;
  tone?: "info" | "warn";
  className?: string;
}) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
        tone === "warn"
          ? "border-warn/25 bg-warn/5"
          : "border-primary/25 bg-primary/5",
        className,
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "warn" ? "text-warn" : "text-primary",
        )}
        aria-hidden
      />
      <div className="min-w-0 text-muted">{children}</div>
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-line bg-surface",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = "info",
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: Tone;
  className?: string;
}) {
  const toneClass: Record<Tone, string> = {
    ok: "border-ok/25 bg-ok/10 text-ok",
    warn: "border-warn/25 bg-warn/10 text-warn",
    crit: "border-crit/25 bg-crit/10 text-crit",
    info: "border-primary/25 bg-primary/10 text-primary",
    neutral: "border-line bg-elevated text-muted",
  };
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface p-4",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">
          {label}
        </p>
        {Icon && (
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg border",
              toneClass[tone],
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink">
        {value}
        {unit && (
          <span className="ml-1.5 text-xs font-normal text-muted">{unit}</span>
        )}
      </p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "info",
  className,
}: {
  value: number;
  tone?: Tone | "primary";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const barTone: Record<Tone | "primary", string> = {
    ok: "bg-ok",
    warn: "bg-warn",
    crit: "bg-crit",
    info: "bg-primary",
    primary: "bg-primary",
    neutral: "bg-muted",
  };
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-elevated", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      <div
        className={cn("h-full rounded-full transition-[width]", barTone[tone])}
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  );
}

export function KeyValue({
  label,
  children,
  mono = false,
  className,
}: {
  label: string;
  children: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11px] font-medium tracking-wide text-muted uppercase">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 break-words text-sm text-ink",
          mono && "font-mono",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

export function LoadingPanel({ label = "Loading calculated data…" }: { label?: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface p-8 text-sm text-muted">
      <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-crit/30 bg-crit/5 p-8 text-center text-sm"
    >
      <AlertTriangle className="size-5 text-crit" aria-hidden />
      <div>
        <p className="font-medium text-ink">Could not load data</p>
        <p className="mt-1 max-w-xl text-muted">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-xl border border-line bg-elevated text-muted">
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function InlineFeedback({
  tone,
  children,
}: {
  tone: "ok" | "crit" | "info";
  children: React.ReactNode;
}) {
  const toneClass = {
    ok: "border-ok/30 bg-ok/10 text-ok",
    crit: "border-crit/30 bg-crit/10 text-crit",
    info: "border-primary/30 bg-primary/10 text-primary",
  }[tone];
  return (
    <p
      role={tone === "crit" ? "alert" : "status"}
      className={cn("rounded-lg border px-3 py-2 text-xs", toneClass)}
    >
      {children}
    </p>
  );
}

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const tone: Tone =
    status === "healthy" || status === "active" || status === "ok"
      ? "ok"
      : status === "warning" || status === "standby" || status === "created"
        ? "warn"
        : status === "critical" || status === "failed" || status === "leaking"
          ? "crit"
          : "neutral";
  return <StatusBadge tone={tone}>{label ?? status}</StatusBadge>;
}

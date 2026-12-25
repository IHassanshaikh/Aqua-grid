"use client";

import Link from "next/link";
import { Bell, CircleUser } from "lucide-react";

import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { useApi } from "@/hooks/use-api";
import type { AlertsResponse } from "@/types/api";

export function Topbar() {
  const alerts = useApi<AlertsResponse>("/alerts", { refreshMs: 20000 });
  const activeCount = alerts.data?.active_count ?? 0;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-canvas px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <MobileNavigation />
        <span className="text-sm font-semibold tracking-wider md:hidden">AQUAGRID</span>
        <p className="hidden text-sm text-muted md:block">
          City Water Intelligence <span className="mx-2 text-line">/</span>
          <span className="text-ink">Operations Workspace</span>
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/alerts"
          title="Active simulation alerts"
          className="relative flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs text-muted transition-colors hover:border-primary/40 hover:text-ink"
        >
          <Bell className="size-4" aria-hidden />
          <span className="hidden sm:inline">Alerts</span>
          {activeCount > 0 && (
            <span className="grid min-w-5 place-items-center rounded-full bg-crit px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
              {activeCount}
            </span>
          )}
        </Link>
        <div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs">
          <CircleUser className="size-4 text-primary" aria-hidden />
          <span className="hidden sm:inline">Operator</span>
        </div>
      </div>
    </header>
  );
}

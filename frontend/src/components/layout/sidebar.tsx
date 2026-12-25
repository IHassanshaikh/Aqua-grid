"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CITY_NAME, NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
      <div className="flex h-16 items-center gap-3 border-b border-line px-5">
        <div className="grid size-9 place-items-center rounded-lg bg-primary/15 font-mono text-sm font-bold text-primary">
          AQ
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-wider">AQUAGRID</p>
          <p className="text-[11px] text-muted">City Water Intelligence</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          if (!item.available) {
            return (
              <div
                key={item.href}
                aria-disabled="true"
                className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-muted/60"
              >
                <span className="flex items-center gap-3">
                  <Icon className="size-4" aria-hidden />
                  {item.label}
                </span>
                <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide">
                  Soon
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted hover:bg-elevated hover:text-ink",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line px-5 py-4">
        <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Demo city</p>
        <p className="mt-0.5 text-sm font-medium">{CITY_NAME}</p>
        <p className="text-[11px] text-muted">Synthetic network data</p>
      </div>
    </aside>
  );
}

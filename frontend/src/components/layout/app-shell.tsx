import { Suspense } from "react";

import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-canvas">
      <Suspense
        fallback={
          <div
            aria-hidden
            className="hidden w-64 shrink-0 border-r border-line bg-sidebar md:block"
          />
        }
      >
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense
          fallback={
            <div
              aria-hidden
              className="h-16 shrink-0 border-b border-line bg-canvas"
            />
          }
        >
          <Topbar />
        </Suspense>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

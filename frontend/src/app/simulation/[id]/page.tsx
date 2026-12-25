import { Suspense } from "react";
import type { Metadata } from "next";

import { SimulationDetail } from "@/components/simulation/simulation-detail";
import { LoadingPanel } from "@/components/shared/ui";

export const metadata: Metadata = {
  title: "Simulation analysis",
};

async function SimulationDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SimulationDetail scenarioId={decodeURIComponent(id)} />;
}

export default function SimulationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<LoadingPanel label="Loading scenario analysis…" />}>
      <SimulationDetailContent params={params} />
    </Suspense>
  );
}

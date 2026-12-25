import { Suspense } from "react";
import type { Metadata } from "next";

import { InfrastructureDetail } from "@/components/infrastructure/infrastructure-detail";
import { LoadingPanel } from "@/components/shared/ui";

export const metadata: Metadata = {
  title: "Infrastructure detail",
};

async function InfrastructureDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InfrastructureDetail assetId={decodeURIComponent(id)} />;
}

export default function InfrastructureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<LoadingPanel label="Loading infrastructure record…" />}>
      <InfrastructureDetailContent params={params} />
    </Suspense>
  );
}

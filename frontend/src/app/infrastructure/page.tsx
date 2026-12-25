import type { Metadata } from "next";

import { InfrastructureExplorer } from "@/components/infrastructure/infrastructure-explorer";

export const metadata: Metadata = {
  title: "Infrastructure",
};

export default function InfrastructurePage() {
  return <InfrastructureExplorer />;
}

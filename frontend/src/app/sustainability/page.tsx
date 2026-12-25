import type { Metadata } from "next";

import { SustainabilityView } from "@/components/sustainability/sustainability-view";

export const metadata: Metadata = {
  title: "Sustainability",
};

export default function SustainabilityPage() {
  return <SustainabilityView />;
}

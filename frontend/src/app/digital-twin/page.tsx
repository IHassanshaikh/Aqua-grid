import type { Metadata } from "next";

import { DigitalTwinView } from "@/components/digital-twin/digital-twin-view";

export const metadata: Metadata = {
  title: "Digital Twin",
};

export default function DigitalTwinPage() {
  return <DigitalTwinView />;
}

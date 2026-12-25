import type { Metadata } from "next";

import { GisMapView } from "@/components/gis/gis-map-view";

export const metadata: Metadata = {
  title: "GIS Map",
};

export default function GisMapPage() {
  return <GisMapView />;
}

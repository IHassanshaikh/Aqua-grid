import type { Metadata } from "next";

import { AiIntelligenceView } from "@/components/ai/ai-intelligence-view";

export const metadata: Metadata = {
  title: "AI Intelligence",
};

export default function AiIntelligencePage() {
  return <AiIntelligenceView />;
}

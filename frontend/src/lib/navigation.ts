import {
  BrainCircuit,
  Boxes,
  FlaskConical,
  LayoutDashboard,
  Leaf,
  Map,
  Bell,
  Network,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/overview", icon: LayoutDashboard, available: true },
  { label: "Digital Twin", href: "/digital-twin", icon: Boxes, available: true },
  { label: "GIS Map", href: "/gis-map", icon: Map, available: true },
  { label: "Infrastructure", href: "/infrastructure", icon: Network, available: true },
  { label: "Simulation", href: "/simulation", icon: FlaskConical, available: true },
  { label: "AI Intelligence", href: "/ai-intelligence", icon: BrainCircuit, available: true },
  { label: "Sustainability", href: "/sustainability", icon: Leaf, available: true },
  { label: "Alerts", href: "/alerts", icon: Bell, available: true },
  { label: "Settings", href: "/settings", icon: Settings, available: true },
];

export const CITY_NAME = "AquaCity";

"use client";

import { useEffect, useRef, useState } from "react";
import {
  Home,
  Loader2,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import * as pc from "playcanvas";

import { formatNumber, humanize } from "@/lib/utils";
import type { NetworkNode, NetworkPipeline, NetworkResponse } from "@/types/api";

export interface TwinLayers {
  zones: boolean;
  assets: boolean;
  pipelines: boolean;
  labels: boolean;
}

interface ControlsState {
  yaw: number;
  pitch: number;
  distance: number;
  autoRotate: boolean;
  target: pc.Vec3;
}

interface FlowDot {
  entity: pc.Entity;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  phase: number;
  speed: number;
}

interface SelectableEntry {
  material: pc.StandardMaterial;
}

const DEFAULT_CONTROLS = {
  yaw: -0.58,
  pitch: 0.62,
  distance: 31,
};

// Detailed architectural footprint per zone (towers, mid-rise blocks, podiums).
const ZONE_BLOCKS = [
  { x: -1.62, z: -0.72, w: 0.78, d: 0.64, base: 0.95, vary: 0.65, style: "tower" },
  { x: -0.68, z: -0.82, w: 0.66, d: 0.56, base: 0.62, vary: 0.45, style: "mid" },
  { x: 0.35, z: -0.68, w: 0.88, d: 0.66, base: 1.25, vary: 0.75, style: "tower" },
  { x: 1.42, z: -0.58, w: 0.62, d: 0.58, base: 0.72, vary: 0.42, style: "mid" },
  { x: -1.28, z: 0.58, w: 0.74, d: 0.58, base: 0.78, vary: 0.5, style: "mid" },
  { x: -0.1, z: 0.66, w: 0.84, d: 0.62, base: 1.05, vary: 0.62, style: "tower" },
  { x: 1.18, z: 0.62, w: 0.68, d: 0.56, base: 0.55, vary: 0.38, style: "low" },
  { x: 1.72, z: 0.14, w: 0.42, d: 0.42, base: 0.42, vary: 0.25, style: "low" },
] as const;

const BUILDING_PALETTE = [
  "#1e293b",
  "#263448",
  "#2f3f56",
  "#334155",
  "#1f2e42",
  "#384960",
];

const TREE_OFFSETS = [
  [-2.18, -1.2],
  [-2.05, -0.15],
  [-2.12, 1.1],
  [2.16, -1.18],
  [2.12, 1.16],
  [0.52, 1.32],
  [-0.78, 1.3],
];

function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    case "healthy":
    case "ok":
      return "#34d399";
    case "active":
      return "#22d3ee";
    case "warning":
    case "standby":
    case "moderate":
      return "#f59e0b";
    case "critical":
    case "failed":
    case "leaking":
      return "#ef4444";
    default:
      return "#64748b";
  }
}

function labelAnchorY(node: NetworkNode): number {
  switch (node.node_type) {
    case "zone":
      return 3.1;
    case "treatment_plant":
      return 2.65;
    case "reservoir":
      return 1.65;
    case "pump":
      return 2.05;
    default:
      return 1.35;
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function material(
  hex: string,
  options?: {
    opacity?: number;
    emissiveIntensity?: number;
    metalness?: number;
    gloss?: number;
  },
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(hex);
  mat.metalness = options?.metalness ?? 0.22;
  mat.gloss = options?.gloss ?? 0.5;
  mat.useLighting = true;
  if (options?.opacity !== undefined && options.opacity < 1) {
    mat.opacity = options.opacity;
    mat.blendType = pc.BLEND_NORMAL;
  }
  if (options?.emissiveIntensity) {
    mat.emissive = new pc.Color().fromString(hex);
    mat.emissiveIntensity = options.emissiveIntensity;
  }
  mat.update();
  return mat;
}

function addPart(
  parent: pc.Entity,
  mesh: pc.Mesh,
  mat: pc.StandardMaterial,
  position: [number, number, number],
  scale: [number, number, number],
  pickMap?: WeakMap<object, string>,
  selectableId?: string,
): pc.Entity {
  const meshInstance = new pc.MeshInstance(mesh, mat);
  const entity = new pc.Entity();
  entity.addComponent("render", { meshInstances: [meshInstance] });
  entity.setLocalPosition(position[0], position[1], position[2]);
  entity.setLocalScale(scale[0], scale[1], scale[2]);
  parent.addChild(entity);
  if (pickMap && selectableId) {
    pickMap.set(meshInstance, selectableId);
  }
  return entity;
}

export default function TwinScene({
  data,
  layers,
  selectedId,
  onSelect,
}: {
  data: NetworkResponse;
  layers: TwinLayers;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const controlsRef = useRef<ControlsState | null>(null);

  const layersRef = useRef(layers);
  const selectedIdRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const groupsRef = useRef<{
    zones: pc.Entity;
    assets: pc.Entity;
    pipelines: pc.Entity;
  } | null>(null);
  const selectablesRef = useRef<Map<string, SelectableEntry>>(new Map());
  const nodePositionsRef = useRef<Map<string, { x: number; z: number }>>(
    new Map(),
  );

  const [autoRotate, setAutoRotate] = useState(false);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    layersRef.current = layers;
    selectedIdRef.current = selectedId;
    onSelectRef.current = onSelect;
  }, [layers, selectedId, onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let app: pc.Application | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const cleanupFns: Array<() => void> = [];

    try {
      app = new pc.Application(canvas, {
        graphicsDeviceOptions: { antialias: true, alpha: false },
      });
      app.setCanvasFillMode(
        pc.FILLMODE_NONE,
        Math.max(container.clientWidth, 1),
        Math.max(container.clientHeight, 1),
      );
      app.setCanvasResolution(pc.RESOLUTION_AUTO);
      if (app.graphicsDevice) {
        app.graphicsDevice.maxPixelRatio = Math.min(
          window.devicePixelRatio || 1,
          2,
        );
      }

      const scene = app.scene as pc.Scene & {
        ambientLight: pc.Color;
        fog: { type: string; color: pc.Color; density: number };
      };
      scene.ambientLight = new pc.Color(0.32, 0.39, 0.52);
      if (scene.fog) {
        scene.fog.type = pc.FOG_EXP2;
        scene.fog.color = new pc.Color(0.039, 0.067, 0.12);
        scene.fog.density = 0.011;
      }
      app.start();
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : "PlayCanvas could not initialise WebGL in this browser.";
      queueMicrotask(() => setSceneError(message));
      return;
    }

    const application = app;
    const device = application.graphicsDevice;

    // Lighting
    const sun = new pc.Entity("sun");
    sun.addComponent("light", {
      type: "directional",
      color: new pc.Color(1, 0.96, 0.88),
      intensity: 1.7,
      castShadows: false,
    });
    sun.setLocalEulerAngles(48, 32, 0);
    application.root.addChild(sun);

    const rim = new pc.Entity("rim-light");
    rim.addComponent("light", {
      type: "directional",
      color: new pc.Color(0.35, 0.65, 1),
      intensity: 0.9,
      castShadows: false,
    });
    rim.setLocalEulerAngles(32, 210, 0);
    application.root.addChild(rim);

    const fill = new pc.Entity("fill-light");
    fill.addComponent("light", {
      type: "omni",
      color: new pc.Color(0.25, 0.72, 0.95),
      intensity: 0.7,
      range: 55,
      castShadows: false,
    });
    fill.setPosition(-8, 14, 10);
    application.root.addChild(fill);

    // Camera
    const camera = new pc.Entity("twin-camera");
    camera.addComponent("camera", {
      clearColor: new pc.Color(0.043, 0.071, 0.125),
      fov: 42,
      nearClip: 0.1,
      farClip: 240,
    });
    application.root.addChild(camera);

    const controls: ControlsState = {
      ...DEFAULT_CONTROLS,
      autoRotate: false,
      target: new pc.Vec3(0, 0.35, 0),
    };
    controlsRef.current = controls;

    const updateCamera = () => {
      const cosPitch = Math.cos(controls.pitch);
      const x = controls.target.x + Math.sin(controls.yaw) * cosPitch * controls.distance;
      const y = controls.target.y + Math.sin(controls.pitch) * controls.distance;
      const z = controls.target.z + Math.cos(controls.yaw) * cosPitch * controls.distance;
      camera.setPosition(x, y, z);
      camera.lookAt(controls.target);
    };
    updateCamera();

    // Shared unit meshes
    const unitBox = pc.Mesh.fromGeometry(
      device,
      new pc.BoxGeometry({ halfExtents: new pc.Vec3(0.5, 0.5, 0.5) }),
    );
    const unitCylinder = pc.Mesh.fromGeometry(
      device,
      new pc.CylinderGeometry({
        radius: 0.5,
        height: 1,
        heightSegments: 1,
        capSegments: 20,
      }),
    );
    const unitSphere = pc.Mesh.fromGeometry(
      device,
      new pc.SphereGeometry({
        radius: 0.5,
        latitudeBands: 10,
        longitudeBands: 14,
      }),
    );

    const pickMap = new WeakMap<object, string>();
    const selectables = new Map<string, SelectableEntry>();
    selectablesRef.current = selectables;

    const registerMaterial = (
      id: string,
      mat: pc.StandardMaterial,
    ) => {
      const existing = selectables.get(id);
      if (existing) {
        // The first material is used for selection highlight; keep it.
        return;
      }
      selectables.set(id, { material: mat });
    };

    const zonesGroup = new pc.Entity("zones-group");
    const assetsGroup = new pc.Entity("assets-group");
    const pipelinesGroup = new pc.Entity("pipelines-group");
    application.root.addChild(zonesGroup);
    application.root.addChild(assetsGroup);
    application.root.addChild(pipelinesGroup);
    groupsRef.current = {
      zones: zonesGroup,
      assets: assetsGroup,
      pipelines: pipelinesGroup,
    };

    // Ground / realistic urban pedestal with river, roads, and perimeter frame
    const pedestalMat = material("#080f1b", { metalness: 0.35, gloss: 0.25 });
    const rimMat = material("#1e2f48", { metalness: 0.45, gloss: 0.45 });
    const groundMat = material("#0f1a2c", { metalness: 0.08, gloss: 0.28 });
    const asphaltMat = material("#141e30", { metalness: 0.05, gloss: 0.18 });
    const laneMat = material("#25364f", { metalness: 0.05, gloss: 0.15 });
    const waterMat = material("#0c4a6e", {
      metalness: 0.65,
      gloss: 0.88,
      emissiveIntensity: 0.22,
    });
    const bankMat = material("#1b2a3f", { metalness: 0.06, gloss: 0.2 });

    // Bevelled base slab
    addPart(application.root, unitBox, pedestalMat, [0, -0.62, 0], [38, 0.55, 31]);
    addPart(application.root, unitBox, rimMat, [0, -0.32, 0], [36.4, 0.1, 29.4]);
    addPart(application.root, unitBox, groundMat, [0, -0.2, 0], [35.6, 0.18, 28.6]);

    // Subtle city road grid
    for (let x = -14; x <= 14; x += 3.5) {
      addPart(application.root, unitBox, asphaltMat, [x, -0.1, 0], [0.46, 0.02, 27.6]);
      addPart(application.root, unitBox, laneMat, [x, -0.088, 0], [0.03, 0.015, 27.2]);
    }
    for (let z = -10.5; z <= 10.5; z += 3.5) {
      addPart(application.root, unitBox, asphaltMat, [0, -0.1, z], [34.6, 0.02, 0.46]);
      addPart(application.root, unitBox, laneMat, [0, -0.088, z], [34.2, 0.015, 0.03]);
    }

    // AquaCity river channel along the south-east edge
    const riverSegs: Array<[number, number, number, number, number]> = [
      [-12, 9.8, 12, 2.2, 10],
      [-2.5, 8.9, 10, 2.3, -12],
      [6.5, 10.1, 12, 2.2, 14],
      [14.2, 8.8, 8, 2.1, -20],
    ];
    for (const [rx, rz, rw, rd, rot] of riverSegs) {
      const bank = addPart(application.root, unitBox, bankMat, [rx, -0.095, rz], [rw + 0.5, 0.03, rd + 0.5]);
      bank.setLocalEulerAngles(0, rot, 0);
      const river = addPart(application.root, unitBox, waterMat, [rx, -0.075, rz], [rw, 0.03, rd]);
      river.setLocalEulerAngles(0, rot, 0);
    }

    // Project geographic coordinates into a compact 3D city layout.
    const nodes = data.nodes;
    const lats = nodes.map((node) => node.lat);
    const lons = nodes.map((node) => node.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const latMid = (minLat + maxLat) / 2;
    const lonMid = (minLon + maxLon) / 2;
    const latSpan = Math.max(maxLat - minLat, 0.02);
    const lonSpan = Math.max(maxLon - minLon, 0.02);
    const scaleX = 22 / lonSpan;
    const scaleZ = 16 / latSpan;

    const positions = new Map<string, { x: number; z: number }>();
    for (const node of nodes) {
      positions.set(node.id, {
        x: (node.lon - lonMid) * scaleX,
        z: -(node.lat - latMid) * scaleZ,
      });
    }
    nodePositionsRef.current = positions;

    // Demand zones: realistic urban districts with slate towers, glass bands, podiums, and status perimeters.
    const concreteMat = material("#162336", { metalness: 0.08, gloss: 0.22 });
    const podiumMat = material("#1c2b40", { metalness: 0.14, gloss: 0.35 });
    const roofCapMat = material("#0f1927", { metalness: 0.28, gloss: 0.35 });
    const foliageMat = material("#14532d", { metalness: 0.02, gloss: 0.15 });
    const trunkMat = material("#27272a", { metalness: 0.05, gloss: 0.1 });
    const buildingMats = BUILDING_PALETTE.map((hex) =>
      material(hex, { metalness: 0.32, gloss: 0.62 }),
    );

    nodes.forEach((node, nodeIndex) => {
      if (node.node_type !== "zone") return;
      const center = positions.get(node.id);
      if (!center) return;
      const color = statusColor(node.status);
      const ratio = clamp(node.supply_ratio ?? 1, 0.2, 1);

      const borderMat = material(color, { opacity: 0.85, emissiveIntensity: 0.38 });
      const tintMat = material(color, { opacity: 0.14 });
      const accentMat = material(color, { opacity: 0.92, emissiveIntensity: 0.55 });
      registerMaterial(node.id, borderMat);

      // District slab & perimeter status border
      addPart(zonesGroup, unitBox, concreteMat, [center.x, -0.02, center.z], [5.1, 0.1, 3.65], pickMap, node.id);
      addPart(zonesGroup, unitBox, tintMat, [center.x, 0.04, center.z], [4.75, 0.04, 3.3], pickMap, node.id);
      addPart(zonesGroup, unitBox, borderMat, [center.x, 0.055, center.z - 1.78], [5.1, 0.05, 0.07]);
      addPart(zonesGroup, unitBox, borderMat, [center.x, 0.055, center.z + 1.78], [5.1, 0.05, 0.07]);
      addPart(zonesGroup, unitBox, borderMat, [center.x - 2.52, 0.055, center.z], [0.07, 0.05, 3.62]);
      addPart(zonesGroup, unitBox, borderMat, [center.x + 2.52, 0.055, center.z], [0.07, 0.05, 3.62]);

      // Architectural buildings
      ZONE_BLOCKS.forEach((block, blockIndex) => {
        const height =
          block.base +
          block.vary *
            ratio *
            (0.78 + ((nodeIndex * 3 + blockIndex) % 5) * 0.08);
        const bx = center.x + block.x;
        const bz = center.z + block.z;
        const bMat = buildingMats[(nodeIndex + blockIndex) % buildingMats.length];

        // Ground podium
        addPart(zonesGroup, unitBox, podiumMat, [bx, 0.14, bz], [block.w * 1.12, 0.16, block.d * 1.12], pickMap, node.id);
        // Main shaft
        addPart(zonesGroup, unitBox, bMat, [bx, 0.22 + height / 2, bz], [block.w, height, block.d], pickMap, node.id);
        // Rooftop parapet / mechanical penthouse
        addPart(zonesGroup, unitBox, roofCapMat, [bx, 0.22 + height + 0.03, bz], [block.w * 1.03, 0.06, block.d * 1.03]);

        if (block.style === "tower") {
          const crownH = 0.28 + ((nodeIndex + blockIndex) % 2) * 0.18;
          addPart(zonesGroup, unitBox, bMat, [bx, 0.22 + height + 0.06 + crownH / 2, bz], [block.w * 0.62, crownH, block.d * 0.62], pickMap, node.id);
          // Subtle glowing roofline beacon strip tied to zone health
          addPart(zonesGroup, unitBox, accentMat, [bx, 0.22 + height + 0.06 + crownH + 0.015, bz], [block.w * 0.65, 0.035, block.d * 0.65]);
        } else {
          // Subtle roof edge accent
          addPart(zonesGroup, unitBox, accentMat, [bx, 0.22 + height + 0.065, bz], [block.w * 0.72, 0.025, 0.06]);
        }
      });

      // Stylized low-poly trees around district plaza edges
      TREE_OFFSETS.forEach(([ox, oz], ti) => {
        const tx = center.x + ox;
        const tz = center.z + oz;
        const canopy = 0.22 + (ti % 2) * 0.06;
        addPart(zonesGroup, unitCylinder, trunkMat, [tx, 0.1, tz], [0.05, 0.14, 0.05]);
        addPart(zonesGroup, unitSphere, foliageMat, [tx, 0.24, tz], [canopy, canopy * 1.05, canopy]);
      });
    });

    // Assets: realistic industrial models per facility type.
    const steelMat = material("#334155", { metalness: 0.65, gloss: 0.65 });
    const tankWallMat = material("#253347", { metalness: 0.35, gloss: 0.45 });
    const clarifierWaterMat = material("#0284c7", {
      metalness: 0.55,
      gloss: 0.9,
      emissiveIntensity: 0.38,
    });
    const darkPadMat = material("#142032", { metalness: 0.1, gloss: 0.25 });

    nodes.forEach((node) => {
      if (node.node_type === "zone") return;
      const center = positions.get(node.id);
      if (!center) return;
      const color = statusColor(node.status);
      const statusMat = material(color, { emissiveIntensity: 0.55 });
      registerMaterial(node.id, statusMat);
      const { x, z } = center;

      if (node.node_type === "treatment_plant") {
        // Concrete compound pad
        addPart(assetsGroup, unitBox, darkPadMat, [x, -0.02, z], [4.6, 0.12, 3.0], pickMap, node.id);
        // Main control hall + glass roof accent
        addPart(assetsGroup, unitBox, steelMat, [x, 0.68, z - 0.35], [2.1, 1.25, 1.2], pickMap, node.id);
        addPart(assetsGroup, unitBox, statusMat, [x, 1.32, z - 0.35], [2.14, 0.06, 0.12]);
        // Twin circular clarifier basins with blue water surface
        for (const ox of [-1.45, 1.45]) {
          addPart(assetsGroup, unitCylinder, tankWallMat, [x + ox, 0.44, z + 0.15], [1.18, 0.78, 1.18], pickMap, node.id);
          addPart(assetsGroup, unitCylinder, clarifierWaterMat, [x + ox, 0.84, z + 0.15], [1.02, 0.06, 1.02], pickMap, node.id);
          addPart(assetsGroup, unitCylinder, statusMat, [x + ox, 0.88, z + 0.15], [0.16, 0.08, 0.16]);
        }
        // Chemical storage silos
        addPart(assetsGroup, unitCylinder, steelMat, [x - 0.6, 0.82, z + 0.9], [0.46, 1.5, 0.46], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, steelMat, [x + 0.05, 0.82, z + 0.9], [0.46, 1.5, 0.46], pickMap, node.id);
        addPart(assetsGroup, unitBox, darkPadMat, [x + 0.8, 0.28, z + 0.9], [0.85, 0.42, 0.55], pickMap, node.id);
      } else if (node.node_type === "reservoir") {
        // Concrete foundation ring + basin wall + recessed glowing water
        addPart(assetsGroup, unitCylinder, darkPadMat, [x, 0.02, z], [2.65, 0.12, 2.65], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, tankWallMat, [x, 0.42, z], [2.32, 0.74, 2.32], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, clarifierWaterMat, [x, 0.8, z], [2.04, 0.06, 2.04], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, statusMat, [x, 0.86, z], [0.34, 0.12, 0.34]);
        // Walkway rim cap
        addPart(assetsGroup, unitCylinder, steelMat, [x, 0.78, z], [2.42, 0.05, 2.42]);
      } else if (node.node_type === "pump") {
        // Industrial pump station building + vertical pressure vessel + beacon
        addPart(assetsGroup, unitBox, darkPadMat, [x, -0.02, z], [1.9, 0.1, 1.5], pickMap, node.id);
        addPart(assetsGroup, unitBox, steelMat, [x - 0.18, 0.44, z], [1.1, 0.78, 0.9], pickMap, node.id);
        addPart(assetsGroup, unitBox, statusMat, [x - 0.18, 0.86, z], [1.14, 0.06, 0.94]);
        addPart(assetsGroup, unitCylinder, tankWallMat, [x + 0.56, 0.7, z], [0.44, 1.25, 0.44], pickMap, node.id);
        addPart(assetsGroup, unitSphere, statusMat, [x + 0.56, 1.38, z], [0.24, 0.24, 0.24]);
      } else {
        // Underground valve chamber junction with steel manifold collar
        addPart(assetsGroup, unitCylinder, darkPadMat, [x, 0.05, z], [1.05, 0.14, 1.05], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, steelMat, [x, 0.28, z], [0.66, 0.4, 0.66], pickMap, node.id);
        addPart(assetsGroup, unitCylinder, statusMat, [x, 0.5, z], [0.42, 0.08, 0.42]);
      }
    });

    // Pipelines: matte industrial steel pipes with status collar flanges and animated flow pulses.
    const pipeSteelMat = material("#2b3b52", { metalness: 0.7, gloss: 0.6 });
    const flowDots: FlowDot[] = [];
    data.pipelines.forEach((pipe: NetworkPipeline, index) => {
      const source = positions.get(pipe.source_node_id);
      const target = positions.get(pipe.target_node_id);
      if (!source || !target) return;
      const dx = target.x - source.x;
      const dz = target.z - source.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.01) return;
      const color = statusColor(pipe.current_status);
      const utilization = clamp(pipe.utilization ?? 0, 0, 1.2);
      const thickness = 0.09 + utilization * 0.2 + (pipe.current_status === "leaking" ? 0.08 : 0);
      const statusMat = material(color, {
        opacity: 0.95,
        emissiveIntensity: pipe.current_status === "leaking" ? 0.95 : 0.45,
      });
      registerMaterial(pipe.id, statusMat);
      const yaw = Math.atan2(dx, dz);
      const yawDeg = (yaw * 180) / Math.PI;
      const midX = (source.x + target.x) / 2;
      const midZ = (source.z + target.z) / 2;

      // Steel outer pipe casing
      const casing = addPart(
        pipelinesGroup,
        unitBox,
        pipeSteelMat,
        [midX, 0.31, midZ],
        [thickness + 0.06, 0.14, length],
        pickMap,
        pipe.id,
      );
      casing.setLocalEulerAngles(0, yawDeg, 0);

      // Glowing status flow strip on top of pipe
      const strip = addPart(
        pipelinesGroup,
        unitBox,
        statusMat,
        [midX, 0.39, midZ],
        [Math.max(0.05, thickness * 0.55), 0.04, length],
        pickMap,
        pipe.id,
      );
      strip.setLocalEulerAngles(0, yawDeg, 0);

      // Pipe flange collar at source & midpoint stanchion
      addPart(
        pipelinesGroup,
        unitCylinder,
        statusMat,
        [source.x, 0.3, source.z],
        [0.3, 0.16, 0.3],
        pickMap,
        pipe.id,
      );
      if (length > 2.5) {
        addPart(pipelinesGroup, unitCylinder, pipeSteelMat, [midX, 0.12, midZ], [0.16, 0.28, 0.16]);
      }

      if (utilization > 0.005 && pipe.current_status !== "idle") {
        const dotMat = material(color, { emissiveIntensity: 1.0 });
        const phase = (index * 0.37) % 1;
        const speed = 0.14 + utilization * 0.22;
        const dot = addPart(
          pipelinesGroup,
          unitSphere,
          dotMat,
          [source.x, 0.48, source.z],
          [0.16, 0.16, 0.16],
        );
        flowDots.push({
          entity: dot,
          fromX: source.x,
          fromZ: source.z,
          toX: target.x,
          toZ: target.z,
          phase,
          speed,
        });
      }
    });

    // Labels are DOM buttons updated from the camera each frame.
    const labelWorld = new pc.Vec3();
    const forward = new pc.Vec3();
    const screen = new pc.Vec3();
    let elapsed = 0;

    const onUpdate = (dt: number) => {
      const safeDt = Math.min(dt, 0.05);
      elapsed += safeDt;
      if (controls.autoRotate) {
        controls.yaw += safeDt * 0.16;
      }
      updateCamera();

      for (const dot of flowDots) {
        const t = (elapsed * dot.speed + dot.phase) % 1;
        dot.entity.setPosition(
          dot.fromX + (dot.toX - dot.fromX) * t,
          0.48,
          dot.fromZ + (dot.toZ - dot.fromZ) * t,
        );
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) return;
      const camPosition = camera.getPosition();
      const rotation = camera.getRotation();
      rotation.transformVector(pc.Vec3.FORWARD, forward);
      const layerState = layersRef.current;

      for (const node of nodes) {
        const element = labelRefs.current.get(node.id);
        if (!element) continue;
        const position = positions.get(node.id);
        const activeLayer =
          node.node_type === "zone" ? layerState.zones : layerState.assets;
        if (!layerState.labels || !activeLayer || !position) {
          element.style.visibility = "hidden";
          continue;
        }

        labelWorld.set(position.x, labelAnchorY(node), position.z);
        const vx = labelWorld.x - camPosition.x;
        const vy = labelWorld.y - camPosition.y;
        const vz = labelWorld.z - camPosition.z;
        if (vx * forward.x + vy * forward.y + vz * forward.z <= 0.2) {
          element.style.visibility = "hidden";
          continue;
        }
        const cameraComponent = camera.camera;
        if (!cameraComponent) {
          element.style.visibility = "hidden";
          continue;
        }
        cameraComponent.worldToScreen(labelWorld, screen, width, height);
        if (
          !Number.isFinite(screen.x) ||
          !Number.isFinite(screen.y) ||
          screen.x < -40 ||
          screen.y < -20 ||
          screen.x > width + 40 ||
          screen.y > height + 20
        ) {
          element.style.visibility = "hidden";
          continue;
        }
        element.style.left = `${screen.x}px`;
        element.style.top = `${screen.y}px`;
        element.style.visibility = "visible";
      }
    };

    application.on("update", onUpdate);

    // Orbit / zoom / pick interactions.
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      dragging = true;
      moved = false;
      lastX = event.clientX;
      lastY = event.clientY;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort.
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      controls.yaw -= dx * 0.007;
      controls.pitch = clamp(controls.pitch + dy * 0.006, 0.2, 1.32);
    };

    const pickAt = (clientX: number, clientY: number) => {
      try {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const pixelX = Math.round(
          ((clientX - rect.left) / rect.width) * canvas.width,
        );
        const pixelY = Math.round(
          ((clientY - rect.top) / rect.height) * canvas.height,
        );
        const cameraComponent = camera.camera;
        if (!cameraComponent) return;
        const picker = new pc.Picker(application, canvas.width, canvas.height);
        picker.prepare(cameraComponent, application.scene);
        const hits = picker.getSelection(pixelX, pixelY, 1, 1);
        for (const hit of hits) {
          const id = pickMap.get(hit as object);
          if (id) {
            onSelectRef.current(id);
            picker.destroy();
            return;
          }
        }
        picker.destroy();
      } catch {
        // Picking is an enhancement; the side list and labels remain usable.
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
      if (!moved) pickAt(event.clientX, event.clientY);
    };

    const onPointerCancel = () => {
      dragging = false;
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      controls.distance = clamp(
        controls.distance * Math.exp(event.deltaY * 0.0012),
        16,
        60,
      );
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    cleanupFns.push(() => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("wheel", onWheel);
    });

    resizeObserver = new ResizeObserver(() => {
      application.resizeCanvas(
        Math.max(container.clientWidth, 1),
        Math.max(container.clientHeight, 1),
      );
    });
    resizeObserver.observe(container);

    // Apply initial layer/selection state.
    zonesGroup.enabled = layersRef.current.zones;
    assetsGroup.enabled = layersRef.current.assets;
    pipelinesGroup.enabled = layersRef.current.pipelines;
    applySelection(selectablesRef.current, selectedIdRef.current);
    queueMicrotask(() => setReady(true));

    return () => {
      queueMicrotask(() => setReady(false));
      if (resizeObserver) resizeObserver.disconnect();
      cleanupFns.forEach((fn) => fn());
      application.off("update", onUpdate);
      groupsRef.current = null;
      selectablesRef.current = new Map();
      nodePositionsRef.current = new Map();
      controlsRef.current = null;
      try {
        application.destroy();
      } catch {
        // Scene teardown is best-effort during navigation.
      }
    };
  }, [data]);

  // Update layer visibility when the toggle changes.
  useEffect(() => {
    const groups = groupsRef.current;
    if (!groups) return;
    groups.zones.enabled = layers.zones;
    groups.assets.enabled = layers.assets;
    groups.pipelines.enabled = layers.pipelines;
  }, [layers, data]);

  // Highlight the selected feature.
  useEffect(() => {
    applySelection(selectablesRef.current, selectedId);
  }, [selectedId, data]);

  function resetView() {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.yaw = DEFAULT_CONTROLS.yaw;
    controls.pitch = DEFAULT_CONTROLS.pitch;
    controls.distance = DEFAULT_CONTROLS.distance;
  }

  function zoomBy(factor: number) {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.distance = clamp(controls.distance * factor, 16, 60);
  }

  function toggleAutoRotate() {
    const controls = controlsRef.current;
    if (!controls) return;
    const next = !autoRotate;
    controls.autoRotate = next;
    setAutoRotate(next);
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[600px] min-h-[460px] w-full overflow-hidden bg-[#0b1220]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab touch-none outline-none active:cursor-grabbing"
        aria-label="AquaCity interactive 3D digital twin. Drag to orbit, scroll to zoom, click a feature to select it."
      />

      {sceneError && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-canvas/95 p-6 text-center">
          <div className="max-w-md">
            <p className="text-sm font-semibold text-crit">3D view could not start</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {sceneError}. WebGL2 may be disabled in this browser. The GIS map and
              infrastructure pages show the same network data in 2D.
            </p>
          </div>
        </div>
      )}

      {!ready && !sceneError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center gap-2 bg-canvas/80 text-xs text-muted">
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
          Building AquaCity scene…
        </div>
      )}

      {/* Projected DOM labels */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {data.nodes.map((node) => {
          const active = node.id === selectedId;
          const color = statusColor(node.status);
          return (
            <button
              key={node.id}
              type="button"
              ref={(element) => {
                if (element) labelRefs.current.set(node.id, element);
                else labelRefs.current.delete(node.id);
              }}
              onClick={() => onSelectRef.current(node.id)}
              title={`${node.id} · ${node.name} · ${humanize(node.status)}`}
              style={{
                visibility: "hidden",
                transform: "translate(-50%, -100%)",
              }}
              className={`pointer-events-auto absolute top-0 left-0 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-medium whitespace-nowrap shadow-md backdrop-blur transition-colors ${
                active
                  ? "border-primary bg-primary/25 text-white"
                  : "border-line/70 bg-canvas/85 text-ink/95 hover:border-primary/60"
              }`}
            >
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              {node.name}
            </button>
          );
        })}
      </div>

      {/* Interaction hint */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg border border-line/70 bg-canvas/80 px-3 py-2 text-[11px] text-muted backdrop-blur">
        <span className="font-medium text-ink">Drag</span> to orbit ·{" "}
        <span className="font-medium text-ink">Scroll</span> to zoom ·{" "}
        <span className="font-medium text-ink">Click</span> a node or label to select
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden rounded-lg border border-line/70 bg-canvas/85 px-3 py-2 text-[10px] text-muted backdrop-blur sm:block">
        <p className="mb-1 font-medium tracking-wide text-ink uppercase">Scene legend</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-[#34d399]" aria-hidden /> Healthy / ok
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-[#22d3ee]" aria-hidden /> Active flow
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-[#f59e0b]" aria-hidden /> Warning / standby
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-[#ef4444]" aria-hidden /> Critical / failed
          </span>
        </div>
        <p className="mt-1.5 text-[10px] text-muted/80">
          Building height ∝ supply ratio · pipe thickness ∝ utilisation · glowing dots mark flow direction
        </p>
      </div>

      {/* Camera controls */}
      <div className="absolute right-3 bottom-3 z-20 flex items-center gap-1 rounded-lg border border-line bg-canvas/90 p-1 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={toggleAutoRotate}
          aria-pressed={autoRotate}
          title={autoRotate ? "Pause auto-rotation" : "Auto-rotate camera"}
          className={`grid size-8 place-items-center rounded-md transition-colors ${
            autoRotate
              ? "bg-primary/15 text-primary"
              : "text-muted hover:bg-elevated hover:text-ink"
          }`}
        >
          <RotateCw className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.82)}
          title="Zoom in"
          className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
        >
          <ZoomIn className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(1.22)}
          title="Zoom out"
          className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
        >
          <ZoomOut className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Reset camera view"
          className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
        >
          <Home className="size-4" aria-hidden />
        </button>
        <span className="hidden pr-2 pl-1 font-mono text-[10px] text-muted xl:inline">
          {formatNumber(data.nodes.length)} nodes
        </span>
      </div>
    </div>
  );
}

function applySelection(
  selectables: Map<string, SelectableEntry>,
  selectedId: string | null,
) {
  for (const [id, entry] of selectables) {
    const selected = id === selectedId;
    entry.material.emissive = selected
      ? new pc.Color(0.08, 0.62, 0.7)
      : new pc.Color(0, 0, 0);
    entry.material.emissiveIntensity = selected ? 1.0 : 0;
    entry.material.update();
  }
}

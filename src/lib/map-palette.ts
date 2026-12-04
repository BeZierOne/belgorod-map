import type { Map } from "maplibre-gl";
import { DEFAULT_MAP_STYLE } from "@/lib/default-style";
import { BUILDING_AGE_LAYER_IDS } from "@/lib/building-age-style";

/** localStorage key for guest palette overrides. */
export const MAP_PALETTE_STORAGE_KEY = "belgorod-map-palette-v1";

export type PaletteCategoryId =
  | "background"
  | "water"
  | "parks"
  | "landuse"
  | "roads"
  | "paths"
  | "footways"
  | "pedestrian"
  | "cycleways"
  | "railway"
  | "buildings"
  | "boundaries"
  | "labels";

export type PaletteTarget = {
  layerId: string;
  paintProperty: string;
};

export type PaletteCategory = {
  id: PaletteCategoryId;
  /** Russian label shown in the panel. */
  labelRu: string;
  /** Short English hint. */
  labelEn: string;
  targets: PaletteTarget[];
  /** Default hex used in the color input (normalized from style). */
  defaultColor: string;
  /** Optional note under the English hint (e.g. age choropleth). */
  noteRu?: string;
  /**
   * When set, the panel shows this as a section header above the row
   * (only for the first category in a visual group).
   */
  groupRu?: string;
};

type StyleLayerSpec = {
  id?: string;
  type?: string;
  paint?: Record<string, unknown>;
};

function isHexColor(value: unknown): boolean {
  return typeof value === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);
}

/** Expand #abc → #aabbcc; leave 6-digit hex alone. */
export function normalizeHex(hex: string): string {
  const raw = hex.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  return raw;
}

/** Best-effort hsl()/rgb() → #rrggbb for `<input type="color">`. */
export function cssColorToHex(value: string): string | null {
  const v = value.trim();
  if (isHexColor(v)) return normalizeHex(v);

  const hsl = v.match(
    /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i,
  );
  if (hsl) {
    const h = Number(hsl[1]) / 360;
    const s = Number(hsl[2]) / 100;
    const l = Number(hsl[3]) / 100;
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    let r: number;
    let g: number;
    let b: number;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    const toHex = (n: number) =>
      Math.round(n * 255)
        .toString(16)
        .padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  return null;
}

function firstPaintColor(
  layers: StyleLayerSpec[],
  layerId: string,
  paintProperty: string,
  fallback: string,
): string {
  const layer = layers.find((l) => l.id === layerId);
  const raw = layer?.paint?.[paintProperty];
  if (typeof raw === "string") {
    return cssColorToHex(raw) ?? fallback;
  }
  // fill-extrusion-color interpolate → pick a mid stop if present
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        const hex = cssColorToHex(item);
        if (hex) return hex;
      }
    }
  }
  return fallback;
}

function paintTargets(
  layerIds: string[],
  paintProperty: string,
): PaletteTarget[] {
  return layerIds.map((layerId) => ({ layerId, paintProperty }));
}

/** MapLibre paint key for a live layer, with preferred override. */
export function resolvePaintProperty(
  layer: { type?: string } | StyleLayerSpec | undefined,
  preferred?: string,
): string | null {
  if (!layer?.type) return preferred ?? null;
  const byType: Record<string, string> = {
    background: "background-color",
    fill: "fill-color",
    line: "line-color",
    symbol: "text-color",
    "fill-extrusion": "fill-extrusion-color",
    circle: "circle-color",
  };
  const inferred = byType[layer.type];
  if (preferred && inferred && preferred !== inferred) {
    // Prefer the key that matches the live layer type (m207 building is fill, not extrusion).
    return inferred;
  }
  return preferred ?? inferred ?? null;
}

const styleLayers = (DEFAULT_MAP_STYLE.layers ?? []) as StyleLayerSpec[];

/**
 * Semantic paint groups for the active m207 2D basemap.
 * One color overrides every listed layer paint property (live preview).
 *
 * Path details are split by OpenMapTiles `subclass` (no separate sidewalk class —
 * OSM sidewalks typically land as subclass=footway).
 */
export const PALETTE_CATEGORIES: PaletteCategory[] = [
  {
    id: "background",
    labelRu: "Фон",
    labelEn: "Background",
    targets: paintTargets(["background"], "background-color"),
    defaultColor: firstPaintColor(
      styleLayers,
      "background",
      "background-color",
      "#1f1f1f",
    ),
  },
  {
    id: "water",
    labelRu: "Реки / вода",
    labelEn: "Water",
    targets: [
      ...paintTargets(["water"], "fill-color"),
      ...paintTargets(["waterway"], "line-color"),
      ...paintTargets(
        ["waterway_line_label", "water_name_line_label"],
        "text-color",
      ),
    ],
    defaultColor: firstPaintColor(styleLayers, "water", "fill-color", "#2a3a42"),
  },
  {
    id: "parks",
    labelRu: "Зелень",
    labelEn: "Parks / greenery",
    targets: paintTargets(["park", "landcover_wood"], "fill-color"),
    defaultColor: firstPaintColor(styleLayers, "park", "fill-color", "#1a2a1a"),
  },
  {
    id: "landuse",
    labelRu: "Землепользование",
    labelEn: "Landuse",
    targets: paintTargets(
      ["landuse_residential", "landcover_ice_shelf", "landcover_glacier"],
      "fill-color",
    ),
    defaultColor: firstPaintColor(
      styleLayers,
      "landuse_residential",
      "fill-color",
      "#222222",
    ),
  },
  {
    id: "roads",
    labelRu: "Дороги",
    labelEn: "Roads",
    targets: [
      ...paintTargets(
        [
          "tunnel_motorway_casing",
          "tunnel_motorway_inner",
          "road_pier",
          "highway_minor",
          "highway_major_casing",
          "highway_major_inner",
          "highway_major_subtle",
          "highway_motorway_casing",
          "highway_motorway_inner",
          "highway_motorway_subtle",
          "highway_motorway_bridge_casing",
          "highway_motorway_bridge_inner",
        ],
        "line-color",
      ),
      ...paintTargets(["road_area_pier"], "fill-color"),
    ],
    defaultColor: firstPaintColor(
      styleLayers,
      "highway_minor",
      "line-color",
      "#484b4d",
    ),
  },
  {
    id: "paths",
    labelRu: "Дорожки",
    labelEn: "Paths / steps",
    groupRu: "Мелкие пути",
    targets: paintTargets(
      ["highway_path", "highway_path_other"],
      "line-color",
    ),
    defaultColor: firstPaintColor(
      styleLayers,
      "highway_path",
      "line-color",
      "#5a5e62",
    ),
  },
  {
    id: "footways",
    labelRu: "Тротуары",
    labelEn: "Footways",
    noteRu: "В тайлах OMT тротуары = subclass footway",
    targets: paintTargets(["highway_footway"], "line-color"),
    defaultColor: firstPaintColor(
      styleLayers,
      "highway_footway",
      "line-color",
      "#6a6e72",
    ),
  },
  {
    id: "pedestrian",
    labelRu: "Пешеходные",
    labelEn: "Pedestrian",
    targets: [
      ...paintTargets(["highway_pedestrian"], "line-color"),
      ...paintTargets(["road_area_pedestrian"], "fill-color"),
    ],
    defaultColor: firstPaintColor(
      styleLayers,
      "highway_pedestrian",
      "line-color",
      "#7a7e82",
    ),
  },
  {
    id: "cycleways",
    labelRu: "Велодорожки",
    labelEn: "Cycleways",
    targets: paintTargets(["highway_cycleway"], "line-color"),
    defaultColor: firstPaintColor(
      styleLayers,
      "highway_cycleway",
      "line-color",
      "#4a6a5a",
    ),
  },
  {
    id: "railway",
    labelRu: "Железная дорога",
    labelEn: "Railway",
    // Dash gap layers stay background-colored (see syncLabelHalos).
    targets: paintTargets(
      ["railway_transit", "railway_service", "railway"],
      "line-color",
    ),
    defaultColor: firstPaintColor(
      styleLayers,
      "railway",
      "line-color",
      "#3a3d40",
    ),
  },
  {
    id: "buildings",
    labelRu: "Здания",
    labelEn: "Buildings",
    noteRu: "Возраст зданий (хороплет) перекрывает базовый цвет",
    // m207 basemap uses fill (2D), not fill-extrusion. Age overlay
    // `buildings-fill` keeps data-driven year colors on purpose.
    targets: [
      ...paintTargets(["building"], "fill-color"),
      ...paintTargets(["building"], "fill-outline-color"),
    ],
    defaultColor: firstPaintColor(
      styleLayers,
      "building",
      "fill-color",
      "#2a2c2e",
    ),
  },
  {
    id: "boundaries",
    labelRu: "Границы",
    labelEn: "Boundaries",
    targets: paintTargets(
      ["boundary_3", "boundary_2", "boundary_disputed"],
      "line-color",
    ),
    defaultColor: cssColorToHex("hsl(0,0%,70%)") ?? "#b3b3b3",
  },
  {
    id: "labels",
    labelRu: "Подписи",
    labelEn: "Labels",
    targets: paintTargets(
      ["highway-name-minor", "highway-name-major", "label_other"],
      "text-color",
    ),
    defaultColor: firstPaintColor(
      styleLayers,
      "label_other",
      "text-color",
      "#8f8f8f",
    ),
  },
];

export type PaletteOverrides = Partial<Record<PaletteCategoryId, string>>;

export function defaultPaletteColors(): Record<PaletteCategoryId, string> {
  const out = {} as Record<PaletteCategoryId, string>;
  for (const cat of PALETTE_CATEGORIES) {
    out[cat.id] = cat.defaultColor;
  }
  return out;
}

export function loadPaletteOverrides(): PaletteOverrides {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MAP_PALETTE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: PaletteOverrides = {};
    for (const cat of PALETTE_CATEGORIES) {
      const value = (parsed as Record<string, unknown>)[cat.id];
      if (typeof value === "string" && isHexColor(value)) {
        out[cat.id] = normalizeHex(value);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePaletteOverrides(overrides: PaletteOverrides): void {
  if (typeof window === "undefined") return;
  const cleaned: PaletteOverrides = {};
  for (const cat of PALETTE_CATEGORIES) {
    const value = overrides[cat.id];
    if (!value) continue;
    const hex = normalizeHex(value);
    if (hex.toLowerCase() === cat.defaultColor.toLowerCase()) continue;
    if (isHexColor(hex)) cleaned[cat.id] = hex;
  }
  try {
    if (Object.keys(cleaned).length === 0) {
      window.localStorage.removeItem(MAP_PALETTE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        MAP_PALETTE_STORAGE_KEY,
        JSON.stringify(cleaned),
      );
    }
  } catch {
    /* quota / private mode */
  }
}

export function clearPaletteOverrides(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MAP_PALETTE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

const LABEL_HALO_LAYER_IDS = [
  "waterway_line_label",
  "water_name_line_label",
  "highway-name-minor",
  "highway-name-major",
  "label_other",
] as const;

const RAIL_DASH_LAYER_IDS = [
  "railway_transit_dashline",
  "railway_service_dashline",
  "railway_dashline",
] as const;

/** Keep label halos + rail dash gaps readable when the map background changes. */
function syncLabelHalos(map: Map, backgroundHex: string): void {
  for (const layerId of LABEL_HALO_LAYER_IDS) {
    if (!map.getLayer(layerId)) continue;
    try {
      map.setPaintProperty(layerId, "text-halo-color", backgroundHex);
    } catch {
      /* ignore */
    }
  }
  for (const layerId of RAIL_DASH_LAYER_IDS) {
    if (!map.getLayer(layerId)) continue;
    try {
      map.setPaintProperty(layerId, "line-color", backgroundHex);
    } catch {
      /* ignore */
    }
  }
}

function setLayerPaint(
  map: Map,
  layerId: string,
  preferredProperty: string,
  value: unknown,
): void {
  const layer = map.getLayer(layerId);
  if (!layer) return;
  const paintProperty = resolvePaintProperty(layer, preferredProperty);
  if (!paintProperty) return;
  try {
    map.setPaintProperty(layerId, paintProperty as "fill-color", value as never);
  } catch {
    /* layer type mismatch / style mid-swap */
  }
}

/** Apply one category color to every target layer that currently exists. */
export function applyCategoryColor(
  map: Map,
  categoryId: PaletteCategoryId,
  color: string,
): void {
  const cat = PALETTE_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return;
  const hex = normalizeHex(color);
  for (const { layerId, paintProperty } of cat.targets) {
    setLayerPaint(map, layerId, paintProperty, hex);
  }
  if (categoryId === "background") {
    syncLabelHalos(map, hex);
  }
}

/** Restore style-default paint for one category (or all). */
export function resetCategoryToDefault(
  map: Map,
  categoryId?: PaletteCategoryId,
): void {
  const cats = categoryId
    ? PALETTE_CATEGORIES.filter((c) => c.id === categoryId)
    : PALETTE_CATEGORIES;

  const layers = (DEFAULT_MAP_STYLE.layers ?? []) as StyleLayerSpec[];

  for (const cat of cats) {
    for (const { layerId, paintProperty } of cat.targets) {
      if (!map.getLayer(layerId)) continue;
      const layer = layers.find((l) => l.id === layerId);
      const resolved = resolvePaintProperty(layer, paintProperty);
      if (!resolved) continue;
      const original = layer?.paint?.[resolved] ?? layer?.paint?.[paintProperty];
      if (original === undefined) continue;
      setLayerPaint(map, layerId, resolved, original);
    }
  }

  // Re-sync halos/dashes to current background (default or still overridden).
  const bg =
    loadPaletteOverrides().background ??
    PALETTE_CATEGORIES.find((c) => c.id === "background")?.defaultColor;
  if (bg) syncLabelHalos(map, bg);
}

/** Re-apply stored overrides after map load / setStyle. */
export function applyPaletteOverrides(
  map: Map,
  overrides: PaletteOverrides,
): void {
  for (const cat of PALETTE_CATEGORIES) {
    const color = overrides[cat.id];
    if (color) applyCategoryColor(map, cat.id, color);
  }
  // Background last so rail dash gaps / label halos win after railway paint.
  if (overrides.background) {
    syncLabelHalos(map, normalizeHex(overrides.background));
  }
}

/** True when the GeoJSON age choropleth is present (palette won't recolor those fills). */
export function buildingAgeChoroplethActive(map: Map): boolean {
  return Boolean(map.getLayer(BUILDING_AGE_LAYER_IDS.fill));
}

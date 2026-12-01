import belgorodLightStyle from "./belgorod-light-style.json";

/**
 * Clean light MapLibre basemap (OpenFreeMap / OpenMapTiles).
 * No POI icons, shop symbols, tourist landmarks, or place-label clutter —
 * streets, buildings, water, parks, and neighbourhood names only.
 */
export const DEFAULT_MAP_STYLE = belgorodLightStyle as unknown as {
  version: 8;
  name: string;
  metadata?: Record<string, unknown>;
  sources: Record<string, unknown>;
  glyphs?: string;
  sprite?: string;
  layers: unknown[];
};

/**
 * Style used for the very first Map constructor call.
 * Always the local constant — never sessionStorage / network — so first paint
 * cannot be slowed by a cached custom style or JSON.parse.
 */
export const BOOT_MAP_STYLE = DEFAULT_MAP_STYLE;

export const BELGOROD_CENTER: [number, number] = [36.587, 50.595];
export const BELGOROD_ZOOM = 15.4;

/** Soft pitch so fill-extrusion buildings read as volumetric (still within maxBounds). */
export const BELGOROD_PITCH = 42;
export const BELGOROD_BEARING = -18;

/** Lowest zoom that still keeps the city in view (blocks country-scale zoom-out). */
export const BELGOROD_MIN_ZOOM = 12;

/**
 * Soft pad around Belgorod urban area (SW → NE).
 * MapLibre keeps the viewport inside these bounds so panning/zoom cannot leave the city.
 */
export const BELGOROD_MAX_BOUNDS: [[number, number], [number, number]] = [
  [36.4, 50.48],
  [36.78, 50.7],
];

/**
 * First buildings fetch: bbox covering the initial Belgorod viewport (+ modest pad).
 * Full city GeoJSON loads after map idle so tile bandwidth wins the first race.
 * west,south,east,north
 */
export const BELGOROD_INITIAL_BUILDINGS_BBOX: [number, number, number, number] = [
  36.5766, 50.5909, 36.5974, 50.5991,
];

/**
 * Integer zoom used for vector tile preload around BELGOROD_ZOOM.
 * OpenFreeMap planet maxzoom is 14; MapLibre overzooms above that.
 */
export const BELGOROD_BOOT_TILE_ZOOM = 14;

const OPENFREEMAP_TILE_TEMPLATE =
  "https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf";

function lngLatToTile(
  lng: number,
  lat: number,
  z: number,
): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y };
}

/** Center + 3×3 neighbors at boot zoom — for `<link rel="preload" as="fetch">`. */
export function belgorodBootTileUrls(): string[] {
  const z = BELGOROD_BOOT_TILE_ZOOM;
  const { x: cx, y: cy } = lngLatToTile(
    BELGOROD_CENTER[0],
    BELGOROD_CENTER[1],
    z,
  );
  const urls: string[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      urls.push(
        OPENFREEMAP_TILE_TEMPLATE.replace("{z}", String(z))
          .replace("{x}", String(cx + dx))
          .replace("{y}", String(cy + dy)),
      );
    }
  }
  return urls;
}

/** Bump when shipped basemap paint/schema should replace stale DB/session copies. */
export const SHIPPED_STYLE_VERSION = 11;

/** True for the previous OSM-raster «исторический» default (and similar). */
export function isLegacyRasterBasemap(style: unknown): boolean {
  if (!style || typeof style !== "object") return false;
  const sources = (style as { sources?: Record<string, { type?: string; tiles?: string[] }> })
    .sources;
  if (!sources || typeof sources !== "object") return false;
  const osm = sources.osm;
  if (!osm || osm.type !== "raster") return false;
  const tiles = osm.tiles ?? [];
  return tiles.some((t) => t.includes("tile.openstreetmap.org"));
}

function styleVersion(style: unknown): number {
  if (!style || typeof style !== "object") return 0;
  const meta = (style as { metadata?: Record<string, unknown> }).metadata;
  const v = meta?.["belgorod:styleVersion"];
  return typeof v === "number" ? v : Number(v) || 0;
}

/** True when active style is our light theme but behind the shipped constant. */
export function isStaleShippedBasemap(style: unknown): boolean {
  if (!style || typeof style !== "object") return false;
  if (isLegacyRasterBasemap(style)) return true;
  const meta = (style as { metadata?: Record<string, unknown> }).metadata;
  if (meta?.["belgorod:theme"] !== "light-clean") return false;
  return styleVersion(style) < SHIPPED_STYLE_VERSION;
}

/** Prefer shipped light style over stale DB / session cache of old defaults. */
export function resolveMapStyle(style: unknown): object {
  if (isLegacyRasterBasemap(style) || isStaleShippedBasemap(style)) {
    return DEFAULT_MAP_STYLE;
  }
  if (style && typeof style === "object") return style as object;
  return DEFAULT_MAP_STYLE;
}

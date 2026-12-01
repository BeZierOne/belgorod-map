/** Historical-toned MapLibre style over free OSM raster tiles (no Mapbox token). */
export const DEFAULT_MAP_STYLE = {
  version: 8 as const,
  name: "Белгород — исторический",
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "osm",
      type: "raster" as const,
      source: "osm",
      paint: {
        "raster-saturation": -0.35,
        "raster-contrast": 0.08,
        "raster-brightness-min": 0.05,
        "raster-brightness-max": 0.95,
      },
    },
  ],
  // Glyphs only needed if a style adds symbol/text layers; omit on the raster default
  // so first paint never touches demotiles font ranges.
};

/**
 * Style used for the very first Map constructor call.
 * Always the local constant — never sessionStorage / network — so first paint
 * cannot be slowed by a cached custom style or JSON.parse.
 */
export const BOOT_MAP_STYLE = DEFAULT_MAP_STYLE;

export const BELGOROD_CENTER: [number, number] = [36.587, 50.595];
export const BELGOROD_ZOOM = 15.4;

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

/** Integer zoom used for OSM raster around BELGOROD_ZOOM (MapLibre rounds down). */
export const BELGOROD_BOOT_TILE_ZOOM = 15;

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

/** Center + 3×3 neighbors at boot zoom — for `<link rel="preload" as="image">`. */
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
        `https://tile.openstreetmap.org/${z}/${cx + dx}/${cy + dy}.png`,
      );
    }
  }
  return urls;
}

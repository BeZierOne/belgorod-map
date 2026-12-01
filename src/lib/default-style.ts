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

export const BELGOROD_CENTER: [number, number] = [36.587, 50.595];
export const BELGOROD_ZOOM = 15.4;

/** Lowest zoom that still keeps the city in view (blocks country-scale zoom-out). */
export const BELGOROD_MIN_ZOOM = 12;

/**
 * Soft pad around Belgorod urban area (SW → NE).
 * MapLibre keeps the viewport inside these bounds so panning/zoom cannot leave the city.
 */
export const BELGOROD_MAX_BOUNDS: [[number, number], [number, number]] = [
  [36.40, 50.48],
  [36.78, 50.70],
];

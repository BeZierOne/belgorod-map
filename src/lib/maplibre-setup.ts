import * as maplibregl from "maplibre-gl";

let configured = false;

/**
 * Turbopack/webpack often break MapLibre's default worker URL resolution
 * ("Worker failed to load"), which leaves GeoJSON layers undrawn while raster
 * tiles still appear. Point workers at a static file in /public.
 */
export function ensureMapLibreWorker() {
  if (configured || typeof window === "undefined") return;
  maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
  configured = true;
}

export { maplibregl };

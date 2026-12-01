import * as maplibregl from "maplibre-gl";

let configured = false;

/**
 * Turbopack/webpack often break MapLibre's default worker URL resolution
 * ("Worker failed to load"), which leaves GeoJSON layers undrawn while basemap
 * tiles still appear. Point workers at a static file in /public.
 *
 * Call as early as this module evaluates on the client so Map() never waits.
 */
export function ensureMapLibreWorker() {
  if (configured || typeof window === "undefined") return;
  maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
  configured = true;
}

if (typeof window !== "undefined") {
  ensureMapLibreWorker();
}

export { maplibregl };

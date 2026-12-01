import type { Feature, FeatureCollection, Polygon, MultiPolygon, Position } from "geojson";

export type BuildingGeom = Polygon | MultiPolygon;

export function ringCentroid(ring: Position[]): { lat: number; lng: number } {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j];
    const [x1, y1] = ring[i];
    const f = x0 * y1 - x1 * y0;
    area += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-12) {
    const lng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return { lat, lng };
  }
  return { lng: cx / (6 * area), lat: cy / (6 * area) };
}

export function geometryCentroid(geom: BuildingGeom): { lat: number; lng: number } {
  if (geom.type === "Polygon") {
    return ringCentroid(geom.coordinates[0]);
  }
  // MultiPolygon — use first polygon outer ring
  return ringCentroid(geom.coordinates[0][0]);
}

export function buildingsToFeatureCollection(
  buildings: Array<{
    id: string;
    name: string | null;
    geometry: unknown;
    centroidLat: number;
    centroidLng: number;
    photoCount?: number;
    coverUrl?: string | null;
  }>,
): FeatureCollection {
  // Map paint only needs id/centroid/cover + geometry — address lives on detail API.
  // Omit nullish name/cover to keep first GeoJSON payloads smaller.
  const features: Feature[] = buildings.map((b) => {
    const photoCount = b.photoCount ?? 0;
    const properties: Feature["properties"] = {
      id: b.id,
      centroidLat: b.centroidLat,
      centroidLng: b.centroidLng,
      photoCount,
      // Explicit flag for MapLibre filters (avoid to-number edge cases).
      hasMarker: photoCount > 0,
    };
    if (b.name) properties.name = b.name;
    if (b.coverUrl) properties.coverUrl = b.coverUrl;
    return {
      type: "Feature",
      id: b.id,
      properties,
      geometry: b.geometry as BuildingGeom,
    };
  });
  return { type: "FeatureCollection", features };
}

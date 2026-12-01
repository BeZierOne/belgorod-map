import type { Feature, FeatureCollection, Polygon, MultiPolygon, Position } from "geojson";

export type BuildingGeom = Polygon | MultiPolygon;

/** Soft pad around Belgorod (matches map maxBounds). */
export const BELGOROD_GEO_BOUNDS = {
  west: 36.4,
  south: 50.48,
  east: 36.78,
  north: 50.7,
} as const;

const MAX_BUILDING_VERTICES = 128;
/** ~1.1 km at Belgorod latitudes — rejects city-scale junk polygons. */
const MAX_EXTENT_DEG = 0.01;

export type GeometryValidation =
  | { ok: true; geometry: BuildingGeom }
  | { ok: false; error: string };

function isFinitePos(p: unknown): p is Position {
  return (
    Array.isArray(p) &&
    p.length >= 2 &&
    typeof p[0] === "number" &&
    typeof p[1] === "number" &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1])
  );
}

function ringClosed(ring: Position[]): boolean {
  if (ring.length < 4) return false;
  const a = ring[0]!;
  const b = ring[ring.length - 1]!;
  return a[0] === b[0] && a[1] === b[1];
}

function countRingVertices(ring: Position[]): number {
  // Closed rings repeat the first point — count unique corners.
  return Math.max(0, ring.length - 1);
}

function ringExtentOk(ring: Position[]): boolean {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ring) {
    minX = Math.min(minX, p[0]!);
    maxX = Math.max(maxX, p[0]!);
    minY = Math.min(minY, p[1]!);
    maxY = Math.max(maxY, p[1]!);
  }
  return maxX - minX <= MAX_EXTENT_DEG && maxY - minY <= MAX_EXTENT_DEG;
}

function pointInBelgorod(lng: number, lat: number): boolean {
  return (
    lng >= BELGOROD_GEO_BOUNDS.west &&
    lng <= BELGOROD_GEO_BOUNDS.east &&
    lat >= BELGOROD_GEO_BOUNDS.south &&
    lat <= BELGOROD_GEO_BOUNDS.north
  );
}

/**
 * Validate guest-supplied building footprints before persisting.
 * Rejects open rings, huge vertex counts, non-finite coords, and out-of-city shapes.
 */
export function validateBuildingGeometry(raw: unknown): GeometryValidation {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректная геометрия" };
  }
  const type = (raw as { type?: string }).type;
  const coordinates = (raw as { coordinates?: unknown }).coordinates;

  if (type !== "Polygon" && type !== "MultiPolygon") {
    return { ok: false, error: "Ожидается Polygon или MultiPolygon" };
  }
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return { ok: false, error: "Пустая геометрия" };
  }

  let vertices = 0;
  const walkRing = (ring: unknown): string | null => {
    if (!Array.isArray(ring) || ring.length < 4) {
      return "Кольцо полигона слишком короткое";
    }
    const positions: Position[] = [];
    for (const p of ring) {
      if (!isFinitePos(p)) return "Координаты должны быть числами";
      positions.push([p[0], p[1]]);
    }
    if (!ringClosed(positions)) return "Кольцо полигона должно быть замкнуто";
    if (!ringExtentOk(positions)) return "Геометрия слишком большая";
    vertices += countRingVertices(positions);
    if (vertices > MAX_BUILDING_VERTICES) {
      return "Слишком много вершин";
    }
    return null;
  };

  if (type === "Polygon") {
    for (const ring of coordinates) {
      const err = walkRing(ring);
      if (err) return { ok: false, error: err };
    }
    const geom = raw as BuildingGeom;
    const c = geometryCentroid(geom);
    if (!pointInBelgorod(c.lng, c.lat)) {
      return { ok: false, error: "Геометрия вне Белгорода" };
    }
    return { ok: true, geometry: geom };
  }

  for (const polygon of coordinates) {
    if (!Array.isArray(polygon) || polygon.length === 0) {
      return { ok: false, error: "Пустой MultiPolygon" };
    }
    for (const ring of polygon) {
      const err = walkRing(ring);
      if (err) return { ok: false, error: err };
    }
  }
  const geom = raw as BuildingGeom;
  const c = geometryCentroid(geom);
  if (!pointInBelgorod(c.lng, c.lat)) {
    return { ok: false, error: "Геометрия вне Белгорода" };
  }
  return { ok: true, geometry: geom };
}

export function isPointInBelgorod(lng: number, lat: number): boolean {
  return pointInBelgorod(lng, lat);
}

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

/** Ray-cast point-in-ring (lng/lat). Ring may be open or closed. */
function pointInRing(lng: number, lat: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0]!;
    const yi = ring[i]![1]!;
    const xj = ring[j]![0]!;
    const yj = ring[j]![1]!;
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** True when lng/lat lies inside a Polygon or MultiPolygon. */
export function pointInBuildingGeometry(
  lng: number,
  lat: number,
  geometry: unknown,
): boolean {
  if (!geometry || typeof geometry !== "object") return false;
  const g = geometry as { type?: string; coordinates?: unknown };
  if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
    const ring = g.coordinates[0] as Position[] | undefined;
    return Boolean(ring && pointInRing(lng, lat, ring));
  }
  if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
    for (const poly of g.coordinates as Position[][][]) {
      const ring = poly?.[0];
      if (ring && pointInRing(lng, lat, ring)) return true;
    }
  }
  return false;
}

/**
 * OpenMapTiles often packs many OSM parts into one MultiPolygon feature.
 * For black highlight, take only the single polygon part that contains the
 * marker — never the whole multi-part feature (that blacks half the block).
 */
export function polygonPartContainingPoint(
  lng: number,
  lat: number,
  geometry: unknown,
): Polygon | null {
  if (!geometry || typeof geometry !== "object") return null;
  const g = geometry as { type?: string; coordinates?: unknown };

  if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
    const ring = g.coordinates[0] as Position[] | undefined;
    if (ring && pointInRing(lng, lat, ring)) {
      return g as Polygon;
    }
    return null;
  }

  if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
    for (const poly of g.coordinates as Position[][][]) {
      const ring = poly?.[0];
      if (ring && pointInRing(lng, lat, ring)) {
        return { type: "Polygon", coordinates: poly };
      }
    }
  }
  return null;
}

/**
 * Expand a polygon slightly so a black overlay's walls aren't coplanar with
 * the basemap extrusion (avoids gray z-fighting flecks on sides).
 */
export function inflatePolygon(polygon: Polygon, meters = 0.6): Polygon {
  const ring = polygon.coordinates[0];
  if (!ring || ring.length < 4) return polygon;
  const c = ringCentroid(ring);
  // meters → degrees (approx at Belgorod latitude)
  const dLng = meters / (111_320 * Math.cos((c.lat * Math.PI) / 180));
  const dLat = meters / 110_540;
  const inflated = ring.map(([lng, lat]) => {
    const dx = (lng ?? c.lng) - c.lng;
    const dy = (lat ?? c.lat) - c.lat;
    const len = Math.hypot(dx, dy) || 1;
    return [c.lng + dx + (dx / len) * dLng, c.lat + dy + (dy / len) * dLat];
  }) as Position[];
  // Keep ring closed.
  inflated[inflated.length - 1] = inflated[0]!;
  return {
    type: "Polygon",
    coordinates: [inflated, ...polygon.coordinates.slice(1)],
  };
}

/**
 * Prefer the OpenMapTiles polygon part under the marker centroid so black
 * paint covers that full footprint (not a smaller DB OSM fragment).
 */
export function preferBasemapFootprint(
  feature: Feature,
  basemapGeometries: unknown[],
): Feature {
  const props = (feature.properties ?? {}) as {
    hasMarker?: boolean;
    photoCount?: number;
    centroidLng?: number;
    centroidLat?: number;
  };
  const marked =
    props.hasMarker === true ||
    (typeof props.photoCount === "number" && props.photoCount > 0);
  if (!marked) return feature;

  const lng = props.centroidLng;
  const lat = props.centroidLat;
  if (
    typeof lng !== "number" ||
    typeof lat !== "number" ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat)
  ) {
    return feature;
  }

  for (const geom of basemapGeometries) {
    const part = polygonPartContainingPoint(lng, lat, geom);
    if (part) return { ...feature, geometry: part };
  }
  return feature;
}

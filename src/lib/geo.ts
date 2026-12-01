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

/** Explode Polygon / MultiPolygon geometries into individual Polygon parts. */
export function explodeBuildingPolygons(geometries: unknown[]): Polygon[] {
  const out: Polygon[] = [];
  for (const geom of geometries) {
    if (!geom || typeof geom !== "object") continue;
    const g = geom as { type?: string; coordinates?: unknown };
    if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
      out.push(g as Polygon);
    } else if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
      for (const poly of g.coordinates as Position[][][]) {
        if (poly?.[0]?.length) {
          out.push({ type: "Polygon", coordinates: poly });
        }
      }
    }
  }
  return out;
}

function ringBBox(ring: Position[]): [number, number, number, number] {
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
  return [minX, minY, maxX, maxY];
}

function bboxPads(
  a: [number, number, number, number],
  b: [number, number, number, number],
  pad: number,
): boolean {
  return !(
    a[2] + pad < b[0] ||
    b[2] + pad < a[0] ||
    a[3] + pad < b[1] ||
    b[3] + pad < a[1]
  );
}

function degGap(meters: number, lat: number): { dLng: number; dLat: number } {
  return {
    dLng: meters / (111_320 * Math.cos((lat * Math.PI) / 180)),
    dLat: meters / 110_540,
  };
}

function pointToSegDist2(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return ex * ex + ey * ey;
}

/** True when rings share a vertex or come within `gapMeters` (edge proximity). */
export function polygonsTouchOrNear(
  a: Polygon,
  b: Polygon,
  gapMeters = 2.5,
): boolean {
  const ra = a.coordinates[0];
  const rb = b.coordinates[0];
  if (!ra?.length || !rb?.length) return false;
  const ca = ringCentroid(ra);
  const { dLng, dLat } = degGap(gapMeters, ca.lat);
  const pad = Math.max(dLng, dLat);
  const ba = ringBBox(ra);
  const bb = ringBBox(rb);
  if (!bboxPads(ba, bb, pad)) return false;

  // Axis-aligned gap threshold in deg² space (conservative).
  const thresh2 = Math.max(dLng, dLat) * Math.max(dLng, dLat);

  for (const pa of ra) {
    for (const pb of rb) {
      const dx = pa[0]! - pb[0]!;
      const dy = pa[1]! - pb[1]!;
      if (dx * dx + dy * dy <= thresh2) return true;
    }
  }

  for (let i = 0; i < ra.length - 1; i++) {
    const a0 = ra[i]!;
    const a1 = ra[i + 1]!;
    for (let j = 0; j < rb.length - 1; j++) {
      const b0 = rb[j]!;
      const b1 = rb[j + 1]!;
      // Sample endpoints against opposite segments.
      if (
        pointToSegDist2(a0[0]!, a0[1]!, b0[0]!, b0[1]!, b1[0]!, b1[1]!) <=
          thresh2 ||
        pointToSegDist2(a1[0]!, a1[1]!, b0[0]!, b0[1]!, b1[0]!, b1[1]!) <=
          thresh2 ||
        pointToSegDist2(b0[0]!, b0[1]!, a0[0]!, a0[1]!, a1[0]!, a1[1]!) <=
          thresh2 ||
        pointToSegDist2(b1[0]!, b1[1]!, a0[0]!, a0[1]!, a1[0]!, a1[1]!) <=
          thresh2
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Rough polygon area in deg² (absolute shoelace). */
export function polygonAreaDeg2(polygon: Polygon): number {
  const ring = polygon.coordinates[0];
  if (!ring || ring.length < 4) return 0;
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j]![0]! * ring[i]![1]! - ring[i]![0]! * ring[j]![1]!;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Flood-fill contiguous building parts starting from the polygon under the pin.
 * Caps growth so a bad tile merge can't blacken half the city.
 */
export function growContiguousBuildingParts(
  seed: Polygon,
  candidates: Polygon[],
  opts?: { gapMeters?: number; maxParts?: number; maxAreaFactor?: number },
): Polygon[] {
  const gapMeters = opts?.gapMeters ?? 2.75;
  const maxParts = opts?.maxParts ?? 48;
  const maxAreaFactor = opts?.maxAreaFactor ?? 64;
  const seedArea = Math.max(polygonAreaDeg2(seed), 1e-14);
  const maxArea = seedArea * maxAreaFactor;

  const cluster: Polygon[] = [seed];
  const used = new Set<number>();
  const seedRing = seed.coordinates[0]!;
  const seedC = ringCentroid(seedRing);
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i]!;
    const area = polygonAreaDeg2(cand);
    if (
      pointInBuildingGeometry(seedC.lng, seedC.lat, cand) &&
      Math.abs(area - seedArea) / seedArea < 0.08
    ) {
      used.add(i);
    }
  }

  let grew = true;
  while (grew && cluster.length < maxParts) {
    grew = false;
    for (let i = 0; i < candidates.length; i++) {
      if (used.has(i)) continue;
      const cand = candidates[i]!;
      // Skip exact seed duplicate by centroid-in check already belonging
      let touches = false;
      for (const part of cluster) {
        if (polygonsTouchOrNear(part, cand, gapMeters)) {
          touches = true;
          break;
        }
      }
      if (!touches) continue;
      const nextArea =
        cluster.reduce((s, p) => s + polygonAreaDeg2(p), 0) +
        polygonAreaDeg2(cand);
      if (nextArea > maxArea) continue;
      used.add(i);
      cluster.push(cand);
      grew = true;
      if (cluster.length >= maxParts) break;
    }
  }
  return cluster;
}

/** Build a MultiPolygon (or Polygon) from contiguous parts. */
export function partsToBuildingGeom(parts: Polygon[]): BuildingGeom {
  if (parts.length === 1) return parts[0]!;
  return {
    type: "MultiPolygon",
    coordinates: parts.map((p) => p.coordinates),
  };
}

/** Min distance² from point to ring edges/vertices in deg space. */
function pointToRingDist2(lng: number, lat: number, ring: Position[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    best = Math.min(
      best,
      pointToSegDist2(lng, lat, a[0]!, a[1]!, b[0]!, b[1]!),
    );
  }
  return best;
}

function polygonCentroid(polygon: Polygon): { lng: number; lat: number } {
  return ringCentroid(polygon.coordinates[0]!);
}

/**
 * Under a marker: seed polygon + touching flood-fill + every part that
 * intersects a buffered seed bbox (covers L-shaped blocks / courtyard gaps).
 */
export function contiguousFootprintUnderPoint(
  lng: number,
  lat: number,
  basemapGeometries: unknown[],
  opts?: { radiusMeters?: number },
): BuildingGeom | null {
  const parts = explodeBuildingPolygons(basemapGeometries);
  const seed =
    parts.find((p) => pointInBuildingGeometry(lng, lat, p)) ?? null;
  if (!seed) return null;

  const cluster = growContiguousBuildingParts(seed, parts);
  const inCluster = new Set(cluster);
  const radiusMeters = opts?.radiusMeters ?? 18;
  const { dLng, dLat } = degGap(radiusMeters, lat);
  const seedArea = Math.max(polygonAreaDeg2(seed), 1e-14);
  const maxArea = seedArea * 80;
  let area = cluster.reduce((s, p) => s + polygonAreaDeg2(p), 0);

  // Buffered bbox around the current cluster — pull in L-wings across gaps.
  const clusterBBox = (): [number, number, number, number] => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const part of cluster) {
      const [a, b, c, d] = ringBBox(part.coordinates[0]!);
      minX = Math.min(minX, a);
      minY = Math.min(minY, b);
      maxX = Math.max(maxX, c);
      maxY = Math.max(maxY, d);
    }
    return [minX - dLng, minY - dLat, maxX + dLng, maxY + dLat];
  };

  let grew = true;
  while (grew && cluster.length < 64) {
    grew = false;
    const bb = clusterBBox();
    for (const cand of parts) {
      if (inCluster.has(cand)) continue;
      const cb = ringBBox(cand.coordinates[0]!);
      if (!bboxPads(bb, cb, 0)) continue;
      // Must touch cluster or sit inside the padded cluster bbox with nearness.
      let ok = false;
      for (const part of cluster) {
        if (polygonsTouchOrNear(part, cand, radiusMeters)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        const c = polygonCentroid(cand);
        // Centroid inside padded cluster bbox → treat as same structure wing.
        if (c.lng >= bb[0] && c.lng <= bb[2] && c.lat >= bb[1] && c.lat <= bb[3]) {
          ok = true;
        }
      }
      if (!ok) continue;
      const next = area + polygonAreaDeg2(cand);
      if (next > maxArea) continue;
      cluster.push(cand);
      inCluster.add(cand);
      area = next;
      grew = true;
      if (cluster.length >= 64) break;
    }
  }

  return partsToBuildingGeom(cluster);
}

/**
 * Drop line segments whose midpoint lies inside a building footprint so road
 * centerlines cannot run through extrusions (layer order alone is not enough).
 */
export function clipLineCoordsOutsideBuildings(
  coords: Position[],
  buildings: Polygon[],
): Position[][] {
  if (coords.length < 2 || buildings.length === 0) {
    return coords.length >= 2 ? [coords] : [];
  }
  const inside = (lng: number, lat: number) =>
    buildings.some((b) => pointInBuildingGeometry(lng, lat, b));

  const chains: Position[][] = [];
  let cur: Position[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    const midLng = (a[0]! + b[0]!) / 2;
    const midLat = (a[1]! + b[1]!) / 2;
    // Only drop when the segment midpoint is inside a footprint (keeps
    // centerlines that merely graze a building edge).
    if (inside(midLng, midLat)) {
      if (cur.length >= 2) chains.push(cur);
      cur = [];
      continue;
    }
    if (cur.length === 0) cur.push(a);
    cur.push(b);
  }
  if (cur.length >= 2) chains.push(cur);
  return chains;
}

export function clipTransportFeatureCollection(
  features: Array<{
    geometry?: GeoJSON.Geometry | null;
    properties?: GeoJSON.GeoJsonProperties;
  }>,
  buildings: Polygon[],
): GeoJSON.FeatureCollection {
  const out: GeoJSON.Feature[] = [];
  let id = 0;
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    const props = f.properties ?? {};
    if (g.type === "LineString") {
      for (const line of clipLineCoordsOutsideBuildings(
        g.coordinates as Position[],
        buildings,
      )) {
        out.push({
          type: "Feature",
          id: id++,
          properties: props,
          geometry: { type: "LineString", coordinates: line },
        });
      }
    } else if (g.type === "MultiLineString") {
      for (const part of g.coordinates as Position[][]) {
        for (const line of clipLineCoordsOutsideBuildings(part, buildings)) {
          out.push({
            type: "Feature",
            id: id++,
            properties: props,
            geometry: { type: "LineString", coordinates: line },
          });
        }
      }
    }
  }
  return { type: "FeatureCollection", features: out };
}

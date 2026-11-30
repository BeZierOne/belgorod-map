/**
 * Import OSM building footprints for Belgorod center via Overpass API.
 * Geometry stored as GeoJSON Json fields (no PostGIS required for MVP).
 */
import { PrismaClient } from "@prisma/client";
import { geometryCentroid, type BuildingGeom } from "../src/lib/geo";

const prisma = new PrismaClient();

// ~1.2 km bbox around Belgorod center (50.595, 36.587)
const SOUTH = 50.585;
const WEST = 36.575;
const NORTH = 50.605;
const EAST = 36.600;

const OVERPASS = "https://overpass-api.de/api/interpreter";

const QUERY = `
[out:json][timeout:90];
(
  way["building"](${SOUTH},${WEST},${NORTH},${EAST});
  relation["building"](${SOUTH},${WEST},${NORTH},${EAST});
);
out body;
>;
out skel qt;
`;

type OsmNode = { type: "node"; id: number; lat: number; lon: number };
type OsmWay = {
  type: "way";
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
};
type OsmRel = {
  type: "relation";
  id: number;
  members: Array<{ type: string; ref: number; role: string }>;
  tags?: Record<string, string>;
};

function buildingName(tags?: Record<string, string>): string | null {
  if (!tags) return null;
  return tags.name || tags["addr:housename"] || null;
}

function buildingAddress(tags?: Record<string, string>): string | null {
  if (!tags) return null;
  const street = tags["addr:street"];
  const housenumber = tags["addr:housenumber"];
  if (street && housenumber) return `${street}, ${housenumber}`;
  if (street) return street;
  if (housenumber) return `д. ${housenumber}`;
  return null;
}

async function fetchOverpass() {
  console.log("Fetching OSM buildings from Overpass…");
  const res = await fetch(OVERPASS, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `data=${encodeURIComponent(QUERY)}`,
  });
  if (!res.ok) {
    throw new Error(`Overpass error ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<{ elements: Array<OsmNode | OsmWay | OsmRel> }>;
}

async function main() {
  const data = await fetchOverpass();
  const nodes = new Map<number, OsmNode>();
  const ways: OsmWay[] = [];
  const relations: OsmRel[] = [];

  for (const el of data.elements) {
    if (el.type === "node") nodes.set(el.id, el);
    else if (el.type === "way") ways.push(el);
    else if (el.type === "relation") relations.push(el);
  }

  const wayGeom = (way: OsmWay): BuildingGeom | null => {
    const coords: [number, number][] = [];
    for (const nid of way.nodes) {
      const n = nodes.get(nid);
      if (!n) return null;
      coords.push([n.lon, n.lat]);
    }
    if (coords.length < 4) return null;
    // close ring
    const first = coords[0];
    const last = coords[coords.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      coords.push([...first]);
    }
    return { type: "Polygon", coordinates: [coords] };
  };

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const way of ways) {
    if (!way.tags?.building) continue;
    const geom = wayGeom(way);
    if (!geom) {
      skipped++;
      continue;
    }
    const c = geometryCentroid(geom);
    const osmId = `way/${way.id}`;
    const payload = {
      name: buildingName(way.tags),
      address: buildingAddress(way.tags),
      geometry: geom as object,
      centroidLat: c.lat,
      centroidLng: c.lng,
      year: way.tags["start_date"]
        ? parseInt(way.tags["start_date"], 10) || null
        : null,
    };

    const existing = await prisma.building.findUnique({ where: { osmId } });
    if (existing) {
      await prisma.building.update({ where: { osmId }, data: payload });
      updated++;
    } else {
      await prisma.building.create({ data: { osmId, ...payload } });
      created++;
    }
  }

  // Multipolygon relations
  for (const rel of relations) {
    if (!rel.tags?.building) continue;
    const outerWays = rel.members.filter(
      (m) => m.type === "way" && (m.role === "outer" || m.role === ""),
    );
    const polygons: [number, number][][] = [];
    for (const m of outerWays) {
      const way = ways.find((w) => w.id === m.ref);
      if (!way) continue;
      const g = wayGeom(way);
      if (g && g.type === "Polygon") {
        polygons.push(g.coordinates[0] as [number, number][]);
      }
    }
    if (!polygons.length) {
      skipped++;
      continue;
    }
    const geom: BuildingGeom =
      polygons.length === 1
        ? { type: "Polygon", coordinates: [polygons[0]] }
        : { type: "MultiPolygon", coordinates: polygons.map((p) => [p]) };
    const c = geometryCentroid(geom);
    const osmId = `relation/${rel.id}`;
    const payload = {
      name: buildingName(rel.tags),
      address: buildingAddress(rel.tags),
      geometry: geom as object,
      centroidLat: c.lat,
      centroidLng: c.lng,
    };
    const existing = await prisma.building.findUnique({ where: { osmId } });
    if (existing) {
      await prisma.building.update({ where: { osmId }, data: payload });
      updated++;
    } else {
      await prisma.building.create({ data: { osmId, ...payload } });
      created++;
    }
  }

  console.log(
    `OSM import done: created=${created} updated=${updated} skipped=${skipped}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

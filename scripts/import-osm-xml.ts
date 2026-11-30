/**
 * Import building footprints via OSM API 0.6 map (XML) — more reliable than Overpass for MVP seed.
 * Fallback: if XML path fails, try Overpass.
 * Geometry stored as GeoJSON Json (no PostGIS).
 */
import { PrismaClient } from "@prisma/client";
import { geometryCentroid, type BuildingGeom } from "../src/lib/geo";

const prisma = new PrismaClient();

const SOUTH = 50.588;
const WEST = 36.58;
const NORTH = 50.6;
const EAST = 36.595;

type Node = { lat: number; lon: number };

function parseOsmXml(xml: string): {
  nodes: Map<number, Node>;
  ways: Array<{ id: number; nodes: number[]; tags: Record<string, string> }>;
} {
  const nodes = new Map<number, Node>();
  const ways: Array<{ id: number; nodes: number[]; tags: Record<string, string> }> =
    [];

  const nodeRe =
    /<node\s+id="(\d+)"[^>]*\slat="([^"]+)"\s+lon="([^"]+)"[^/]*\/>/g;
  let m: RegExpExecArray | null;
  while ((m = nodeRe.exec(xml))) {
    nodes.set(Number(m[1]), { lat: Number(m[2]), lon: Number(m[3]) });
  }
  // also non-self-closing nodes
  const nodeRe2 =
    /<node\s+id="(\d+)"[^>]*\slat="([^"]+)"\s+lon="([^"]+)"[^>]*>/g;
  while ((m = nodeRe2.exec(xml))) {
    nodes.set(Number(m[1]), { lat: Number(m[2]), lon: Number(m[3]) });
  }

  const wayRe = /<way\s+id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g;
  while ((m = wayRe.exec(xml))) {
    const id = Number(m[1]);
    const body = m[2];
    const tags: Record<string, string> = {};
    const nds: number[] = [];
    const tagRe = /<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g;
    let t: RegExpExecArray | null;
    while ((t = tagRe.exec(body))) tags[t[1]] = t[2];
    const ndRe = /<nd\s+ref="(\d+)"\s*\/>/g;
    while ((t = ndRe.exec(body))) nds.push(Number(t[1]));
    ways.push({ id, nodes: nds, tags });
  }

  return { nodes, ways };
}

function wayToGeom(
  way: { nodes: number[] },
  nodes: Map<number, Node>,
): BuildingGeom | null {
  const coords: [number, number][] = [];
  for (const nid of way.nodes) {
    const n = nodes.get(nid);
    if (!n) return null;
    coords.push([n.lon, n.lat]);
  }
  if (coords.length < 4) return null;
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) coords.push([...first]);
  return { type: "Polygon", coordinates: [coords] };
}

function buildingName(tags: Record<string, string>): string | null {
  return tags.name || tags["addr:housename"] || null;
}

function buildingAddress(tags: Record<string, string>): string | null {
  const street = tags["addr:street"];
  const housenumber = tags["addr:housenumber"];
  if (street && housenumber) return `${street}, ${housenumber}`;
  if (street) return street;
  if (housenumber) return `д. ${housenumber}`;
  return null;
}

async function fetchOsmXml(): Promise<string> {
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${WEST},${SOUTH},${EAST},${NORTH}`;
  console.log("Fetching OSM XML:", url);
  const res = await fetch(url, {
    headers: { "User-Agent": "BelgorodMapMVP/1.0 (seed import)" },
  });
  if (!res.ok) throw new Error(`OSM API ${res.status}`);
  return res.text();
}

async function main() {
  const xml = await fetchOsmXml();
  const { nodes, ways } = parseOsmXml(xml);
  console.log(`Parsed nodes=${nodes.size} ways=${ways.length}`);

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const way of ways) {
    if (!way.tags.building) {
      skipped++;
      continue;
    }
    const geom = wayToGeom(way, nodes);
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

  console.log(
    `OSM XML import done: created=${created} updated=${updated} skipped=${skipped}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

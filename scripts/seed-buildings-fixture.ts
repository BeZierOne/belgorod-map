/**
 * Seed Building rows from the offline Belgorod fixture (no network).
 * Prefers plain JSON so security review can inspect contents; accepts legacy .gz.
 */
import { PrismaClient } from "@prisma/client";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const prisma = new PrismaClient();

type FixtureBuilding = {
  name: string | null;
  address: string | null;
  note: string | null;
  year: number | null;
  status: string | null;
  geometry: unknown;
  centroidLat: number;
  centroidLng: number;
  osmId: string | null;
};

function loadFixture(): FixtureBuilding[] {
  const jsonPath = resolve("data/fixtures/belgorod-buildings.json");
  const gzPath = resolve("data/fixtures/belgorod-buildings.json.gz");

  let raw: string;
  if (existsSync(jsonPath)) {
    raw = readFileSync(jsonPath, "utf8");
  } else if (existsSync(gzPath)) {
    raw = gunzipSync(readFileSync(gzPath)).toString("utf8");
  } else {
    throw new Error("Missing data/fixtures/belgorod-buildings.json");
  }

  const payload = JSON.parse(raw) as { buildings: FixtureBuilding[] };
  return payload.buildings ?? [];
}

async function main() {
  const buildings = loadFixture();
  if (buildings.length === 0) {
    throw new Error("Fixture contains no buildings");
  }

  const batchSize = 50;
  let created = 0;
  for (let i = 0; i < buildings.length; i += batchSize) {
    const slice = buildings.slice(i, i + batchSize);
    const result = await prisma.building.createMany({
      data: slice.map((b) => ({
        name: b.name,
        address: b.address,
        note: b.note,
        year: b.year,
        status: b.status,
        geometry: b.geometry as object,
        centroidLat: b.centroidLat,
        centroidLng: b.centroidLng,
        osmId: b.osmId,
      })),
      skipDuplicates: true,
    });
    created += result.count;
  }
  console.log(`Fixture seed: created=${created} from ${buildings.length} rows`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

/**
 * Idempotent seed for local + hosted builds.
 * Tags/style always upserted; OSM buildings imported only when the table is empty.
 */
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const prisma = new PrismaClient();

function runScript(file: string) {
  const tsxBin = resolve("node_modules", ".bin", "tsx");
  const result = spawnSync(tsxBin, [resolve("scripts", file)], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(`Seed step failed: ${file} (exit ${result.status ?? "null"})`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.log("ensure-seed: DATABASE_URL unset, skipping");
    return;
  }

  runScript("seed-tags.ts");
  runScript("seed-style.ts");

  const buildingCount = await prisma.building.count();
  if (buildingCount > 0) {
    console.log(`ensure-seed: ${buildingCount} buildings already present, skip OSM`);
    return;
  }

  console.log("ensure-seed: no buildings — importing OSM footprints");
  runScript("import-osm-xml.ts");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

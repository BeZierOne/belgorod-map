/**
 * Idempotent seed for local + hosted builds.
 * Tags/style always upserted; buildings from offline fixture when empty
 * (OSM network import is a fallback only — must not break hosted builds).
 */
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const prisma = new PrismaClient();

function runScript(file: string, opts?: { allowFail?: boolean }) {
  const tsxBin = resolve("node_modules", ".bin", "tsx");
  const result = spawnSync(tsxBin, [resolve("scripts", file)], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    const msg = `Seed step failed: ${file} (exit ${result.status ?? "null"})`;
    if (opts?.allowFail) {
      console.warn(`ensure-seed: ${msg}`);
      return false;
    }
    throw new Error(msg);
  }
  return true;
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.log("ensure-seed: DATABASE_URL unset, skipping");
    return;
  }

  // Soft-fail seed steps so a flaky DB blip cannot take down hosted `npm run build`.
  runScript("seed-tags.ts", { allowFail: true });
  runScript("seed-style.ts", { allowFail: true });

  let buildingCount = 0;
  try {
    buildingCount = await prisma.building.count();
  } catch (e) {
    console.warn("ensure-seed: building count failed", e);
    return;
  }
  if (buildingCount > 0) {
    console.log(`ensure-seed: ${buildingCount} buildings already present, skip`);
    return;
  }

  console.log("ensure-seed: no buildings — loading offline fixture");
  if (runScript("seed-buildings-fixture.ts", { allowFail: true })) {
    return;
  }

  console.warn("ensure-seed: fixture failed — trying OSM XML (may be blocked on host)");
  if (!runScript("import-osm-xml.ts", { allowFail: true })) {
    console.warn(
      "ensure-seed: continuing without buildings; map may be empty until reseed",
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

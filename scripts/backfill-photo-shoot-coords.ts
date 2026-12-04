/**
 * BM-28: ensure every photo has shoot lat/lng + PhotoBuilding link.
 * Missing coords → building centroid (slight jitter so bubbles aren't stacked).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function jitter(n: number, meters = 18): number {
  // ~meters at Belgorod latitude
  const deg = meters / 111_320;
  return n + (Math.random() * 2 - 1) * deg;
}

async function main() {
  const photos = await prisma.photo.findMany({
    select: {
      id: true,
      lat: true,
      lng: true,
      buildingId: true,
      building: { select: { centroidLat: true, centroidLng: true } },
      buildings: { select: { buildingId: true } },
    },
  });

  let coords = 0;
  let links = 0;
  for (const p of photos) {
    const needsCoords = p.lat == null || p.lng == null;
    if (needsCoords) {
      await prisma.photo.update({
        where: { id: p.id },
        data: {
          lat: jitter(p.building.centroidLat),
          lng: jitter(p.building.centroidLng),
        },
      });
      coords += 1;
    }

    const hasLink = p.buildings.some((l) => l.buildingId === p.buildingId);
    if (!hasLink) {
      await prisma.photoBuilding.upsert({
        where: {
          photoId_buildingId: { photoId: p.id, buildingId: p.buildingId },
        },
        create: { photoId: p.id, buildingId: p.buildingId },
        update: {},
      });
      links += 1;
    }
  }

  console.log(
    `backfill-photo-shoot-coords: photos=${photos.length} coordsSet=${coords} linksAdded=${links}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

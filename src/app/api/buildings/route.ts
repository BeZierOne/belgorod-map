import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { buildingsToFeatureCollection } from "@/lib/geo";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tag = searchParams.get("tag");

  const session = await getSession();
  const isTeam = isTeamEmail(session?.user?.email);
  const visibilityFilter = isTeam
    ? undefined
    : { visibility: PhotoVisibility.public };

  const buildings = await prisma.building.findMany({
    include: {
      photos: {
        where: {
          ...(visibilityFilter ?? {}),
          ...(tag
            ? { tags: { some: { tag: { slug: tag } } } }
            : {}),
        },
        select: { id: true },
      },
    },
  });

  // When filtering by tag, only buildings that have matching photos
  const filtered = tag
    ? buildings.filter((b) => b.photos.length > 0)
    : buildings;

  const fc = buildingsToFeatureCollection(
    filtered.map((b) => ({
      id: b.id,
      name: b.name,
      address: b.address,
      geometry: b.geometry,
      centroidLat: b.centroidLat,
      centroidLng: b.centroidLng,
      photoCount: b.photos.length,
    })),
  );

  return NextResponse.json(fc);
}

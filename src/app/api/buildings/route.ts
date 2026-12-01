import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { buildingsToFeatureCollection } from "@/lib/geo";
import { photoMediaUrl } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";

function parseBbox(
  raw: string | null,
): [number, number, number, number] | null {
  if (!raw) return null;
  const parts = raw.split(",").map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [west, south, east, north] = parts;
  if (west >= east || south >= north) return null;
  return [west, south, east, north];
}

/**
 * GET /api/buildings?tags=slug1,slug2&bbox=west,south,east,north
 * Multi-select OR: building appears if any of its (visible) photos has any listed tag.
 * Empty / omitted tags → all buildings. Optional bbox filters by centroid.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tagsParam = searchParams.get("tags") ?? searchParams.get("tag");
  const tagSlugs = tagsParam
    ? tagsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const bbox = parseBbox(searchParams.get("bbox"));

  const session = await getSession();
  const isTeam = isTeamEmail(session?.user?.email);
  const visibilityFilter = isTeam
    ? undefined
    : { visibility: PhotoVisibility.public };

  const photoWhere = {
    ...(visibilityFilter ?? {}),
    ...(tagSlugs.length > 0
      ? { tags: { some: { tag: { slug: { in: tagSlugs } } } } }
      : {}),
  };

  const centroidWhere = bbox
    ? {
        centroidLng: { gte: bbox[0], lte: bbox[2] },
        centroidLat: { gte: bbox[1], lte: bbox[3] },
      }
    : undefined;

  // When filtering by tags, only fetch buildings that have at least one matching photo (OR).
  // Cover = first matching photo; photoCount via filtered relation ids (select id only).
  // Hard cap so unbounded guest creates cannot blow up the GeoJSON response.
  const MAX_BUILDINGS = 2_000;
  const buildings = await prisma.building.findMany({
    where: {
      ...(centroidWhere ?? {}),
      ...(tagSlugs.length > 0
        ? {
            photos: {
              some: photoWhere,
            },
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      year: true,
      geometry: true,
      centroidLat: true,
      centroidLng: true,
      photos: {
        where: photoWhere,
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        select: { id: true },
      },
    },
    take: MAX_BUILDINGS,
  });

  const fc = buildingsToFeatureCollection(
    buildings.map((b) => ({
      id: b.id,
      name: b.name,
      year: b.year,
      geometry: b.geometry,
      centroidLat: b.centroidLat,
      centroidLng: b.centroidLng,
      photoCount: b.photos.length,
      coverUrl: b.photos[0] ? photoMediaUrl(b.photos[0].id) : null,
    })),
  );

  // Browser can reuse briefly; Vary so team vs guest never share a wrong body.
  const headers: HeadersInit = {
    "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
    Vary: "Cookie",
  };

  return NextResponse.json(fc, { headers });
}

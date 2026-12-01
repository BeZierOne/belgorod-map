import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { buildingsToFeatureCollection } from "@/lib/geo";
import { photoPublicUrl } from "@/lib/photo-url";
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
 * Multi-select OR: building appears if any linked (visible) photo has any listed tag.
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

  const MAX_BUILDINGS = 2_000;
  const buildings = await prisma.building.findMany({
    where: {
      ...(centroidWhere ?? {}),
      ...(tagSlugs.length > 0
        ? {
            OR: [
              { photos: { some: photoWhere } },
              { photoLinks: { some: { photo: photoWhere } } },
            ],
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
        select: { id: true, url: true },
      },
      photoLinks: {
        where: { photo: photoWhere },
        select: { photo: { select: { id: true, url: true } } },
      },
    },
    take: MAX_BUILDINGS,
  });

  const fc = buildingsToFeatureCollection(
    buildings.map((b) => {
      const byId = new Map<string, { id: string; url: string }>();
      for (const p of b.photos) byId.set(p.id, p);
      for (const link of b.photoLinks) byId.set(link.photo.id, link.photo);
      const photos = [...byId.values()];
      return {
        id: b.id,
        name: b.name,
        year: b.year,
        geometry: b.geometry,
        centroidLat: b.centroidLat,
        centroidLng: b.centroidLng,
        photoCount: photos.length,
        coverUrl: photos[0] ? photoPublicUrl(photos[0]) : null,
      };
    }),
  );

  const headers: HeadersInit = {
    "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
    Vary: "Cookie",
  };

  return NextResponse.json(fc, { headers });
}

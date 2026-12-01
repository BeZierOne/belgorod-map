import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { buildingsToFeatureCollection } from "@/lib/geo";
import { photoMediaUrl } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/buildings?tags=slug1,slug2
 * Multi-select OR: building appears if any of its (visible) photos has any listed tag.
 * Empty / omitted tags → all buildings. Same tag slugs as card/popup photo tags.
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

  // When filtering by tags, only fetch buildings that have at least one matching photo (OR).
  // Cover = first matching photo; photoCount via filtered relation ids (select id only).
  const buildings = await prisma.building.findMany({
    where:
      tagSlugs.length > 0
        ? {
            photos: {
              some: photoWhere,
            },
          }
        : undefined,
    select: {
      id: true,
      name: true,
      geometry: true,
      centroidLat: true,
      centroidLng: true,
      photos: {
        where: photoWhere,
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        select: { id: true },
      },
    },
  });

  const fc = buildingsToFeatureCollection(
    buildings.map((b) => ({
      id: b.id,
      name: b.name,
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

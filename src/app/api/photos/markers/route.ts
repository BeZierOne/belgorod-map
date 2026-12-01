import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { photoPublicUrl } from "@/lib/photo-url";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/photos/markers?tags=slug1,slug2
 * One map bubble per photo that has shoot coordinates.
 * Marker UI is the existing Figma thumbnail pin (client-side).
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

  const photos = await prisma.photo.findMany({
    where: {
      lat: { not: null },
      lng: { not: null },
      ...(isTeam ? {} : { visibility: PhotoVisibility.public }),
      ...(tagSlugs.length > 0
        ? { tags: { some: { tag: { slug: { in: tagSlugs } } } } }
        : {}),
    },
    select: {
      id: true,
      url: true,
      caption: true,
      lat: true,
      lng: true,
      buildingId: true,
      buildings: { select: { buildingId: true } },
    },
    orderBy: [{ createdAt: "asc" }],
    take: 2_000,
  });

  const markers = photos.map((p) => {
    const linked = new Set<string>([
      p.buildingId,
      ...p.buildings.map((l) => l.buildingId),
    ]);
    return {
      id: p.id,
      url: photoPublicUrl(p),
      caption: p.caption,
      lat: p.lat as number,
      lng: p.lng as number,
      /** Primary building for panel open (legacy buildingId). */
      buildingId: p.buildingId,
      buildingIds: [...linked],
    };
  });

  return NextResponse.json(
    { markers },
    {
      headers: {
        "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
        Vary: "Cookie",
      },
    },
  );
}

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { geometryCentroid, type BuildingGeom } from "@/lib/geo";
import { z } from "zod";

export const dynamic = "force-dynamic";

/** ~45 m at Belgorod latitudes — match click to an existing OSM footprint. */
const MATCH_PAD_DEG = 0.00045;

const bodySchema = z.object({
  lng: z.number().finite(),
  lat: z.number().finite(),
  geometry: z.unknown().optional(),
});

function isBuildingGeom(g: unknown): g is BuildingGeom {
  if (!g || typeof g !== "object") return false;
  const t = (g as { type?: string }).type;
  return t === "Polygon" || t === "MultiPolygon";
}

function dist2(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dLat = aLat - bLat;
  const dLng = aLng - bLng;
  return dLat * dLat + dLng * dLng;
}

/**
 * POST /api/buildings/resolve
 * Map click → existing Building near the point, or create one from footprint geometry.
 * Guests may open empty cards; team later adds photos on the same id.
 */
export async function POST(req: Request) {
  const body = bodySchema.parse(await req.json());
  const { lng, lat } = body;

  const nearby = await prisma.building.findMany({
    where: {
      centroidLat: { gte: lat - MATCH_PAD_DEG, lte: lat + MATCH_PAD_DEG },
      centroidLng: { gte: lng - MATCH_PAD_DEG, lte: lng + MATCH_PAD_DEG },
    },
    select: { id: true, centroidLat: true, centroidLng: true },
    take: 40,
  });

  if (nearby.length > 0) {
    nearby.sort(
      (a, b) =>
        dist2(lat, lng, a.centroidLat, a.centroidLng) -
        dist2(lat, lng, b.centroidLat, b.centroidLng),
    );
    return NextResponse.json({ id: nearby[0].id, created: false });
  }

  if (!isBuildingGeom(body.geometry)) {
    return NextResponse.json(
      { error: "Нет здания рядом и нет геометрии для создания" },
      { status: 404 },
    );
  }

  const centroid = geometryCentroid(body.geometry);
  const created = await prisma.building.create({
    data: {
      geometry: body.geometry as unknown as Prisma.InputJsonValue,
      centroidLat: centroid.lat,
      centroidLng: centroid.lng,
    },
    select: { id: true },
  });

  return NextResponse.json({ id: created.id, created: true }, { status: 201 });
}

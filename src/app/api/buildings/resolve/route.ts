import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  geometryCentroid,
  isPointInBelgorod,
  validateBuildingGeometry,
} from "@/lib/geo";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export const dynamic = "force-dynamic";

/** ~45 m at Belgorod latitudes — match click to an existing OSM footprint. */
const MATCH_PAD_DEG = 0.00045;
/** JSON body with a modest footprint — reject oversized payloads early. */
const MAX_BODY_BYTES = 32 * 1024;

const bodySchema = z.object({
  lng: z.number().finite(),
  lat: z.number().finite(),
  geometry: z.unknown().optional(),
});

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
  const limited = rateLimit(`buildings-resolve:${clientKey(req)}`, 30, 15 * 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов. Попробуйте позже." },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      },
    );
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Запрос слишком большой" }, { status: 413 });
  }

  const rawText = await req.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Запрос слишком большой" }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Некорректный JSON" }, { status: 400 });
  }

  const body = bodySchema.parse(parsed);
  const { lng, lat } = body;

  if (!isPointInBelgorod(lng, lat)) {
    return NextResponse.json(
      { error: "Точка вне области карты" },
      { status: 400 },
    );
  }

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

  if (body.geometry === undefined || body.geometry === null) {
    return NextResponse.json(
      { error: "Нет здания рядом и нет геометрии для создания" },
      { status: 404 },
    );
  }

  const validated = validateBuildingGeometry(body.geometry);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const centroid = geometryCentroid(validated.geometry);
  const created = await prisma.building.create({
    data: {
      geometry: validated.geometry as unknown as Prisma.InputJsonValue,
      centroidLat: centroid.lat,
      centroidLng: centroid.lng,
    },
    select: { id: true },
  });

  return NextResponse.json({ id: created.id, created: true }, { status: 201 });
}

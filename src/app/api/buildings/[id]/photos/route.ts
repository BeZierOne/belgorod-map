import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { photoMediaUrl, saveUpload, UploadError } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_BYTES = 8 * 1024 * 1024;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }

  const { id: buildingId } = await ctx.params;
  const building = await prisma.building.findUnique({ where: { id: buildingId } });
  if (!building) {
    return NextResponse.json({ error: "Здание не найдено" }, { status: 404 });
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл обязателен" }, { status: 400 });
  }

  const caption = (form.get("caption") as string) || null;
  const yearRaw = form.get("year") as string | null;
  const year = yearRaw ? parseInt(yearRaw, 10) : null;
  const visibility =
    form.get("visibility") === "team_only"
      ? PhotoVisibility.team_only
      : PhotoVisibility.public;
  const tagsRaw = (form.get("tags") as string) || "";
  const tagSlugs = tagsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let storageKey: string;
  try {
    const saved = await saveUpload(file, { maxBytes: MAX_FILE_BYTES });
    storageKey = saved.storageKey;
  } catch (e) {
    if (e instanceof UploadError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }

  const tags = tagSlugs.length
    ? await prisma.tag.findMany({ where: { slug: { in: tagSlugs } } })
    : [];

  const maxOrder = await prisma.photo.aggregate({
    where: { buildingId },
    _max: { order: true },
  });

  // Optional shoot coords from form; default to building centroid (map bubble position).
  const latRaw = form.get("lat") as string | null;
  const lngRaw = form.get("lng") as string | null;
  const latParsed = latRaw != null && latRaw !== "" ? Number(latRaw) : NaN;
  const lngParsed = lngRaw != null && lngRaw !== "" ? Number(lngRaw) : NaN;
  const lat = Number.isFinite(latParsed) ? latParsed : building.centroidLat;
  const lng = Number.isFinite(lngParsed) ? lngParsed : building.centroidLng;

  // Extra building ids (M2M) — always include the upload target.
  const extraIdsRaw = (form.get("buildingIds") as string) || "";
  const extraBuildingIds = [
    buildingId,
    ...extraIdsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ];
  const uniqueBuildingIds = [...new Set(extraBuildingIds)];

  const photo = await prisma.photo.create({
    data: {
      buildingId,
      url: storageKey,
      caption,
      year: Number.isFinite(year) ? year : null,
      visibility,
      order: (maxOrder._max.order ?? -1) + 1,
      lat,
      lng,
      tags: {
        create: tags.map((t) => ({ tagId: t.id })),
      },
      buildings: {
        create: uniqueBuildingIds.map((id) => ({ buildingId: id })),
      },
    },
    include: { tags: { include: { tag: true } }, buildings: true },
  });

  return NextResponse.json({
    ...photo,
    url: photoMediaUrl(photo.id),
    tags: photo.tags.map((t) => t.tag),
  });
}

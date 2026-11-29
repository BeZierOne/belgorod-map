import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { saveUpload } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

  const { url } = await saveUpload(file);

  const tags = tagSlugs.length
    ? await prisma.tag.findMany({ where: { slug: { in: tagSlugs } } })
    : [];

  const maxOrder = await prisma.photo.aggregate({
    where: { buildingId },
    _max: { order: true },
  });

  const photo = await prisma.photo.create({
    data: {
      buildingId,
      url,
      caption,
      year: Number.isFinite(year) ? year : null,
      visibility,
      order: (maxOrder._max.order ?? -1) + 1,
      tags: {
        create: tags.map((t) => ({ tagId: t.id })),
      },
    },
    include: { tags: { include: { tag: true } } },
  });

  return NextResponse.json({
    ...photo,
    tags: photo.tags.map((t) => t.tag),
  });
}

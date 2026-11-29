import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { deleteUpload, photoMediaUrl } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";
import { z } from "zod";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  caption: z.string().nullable().optional(),
  year: z.number().int().nullable().optional(),
  visibility: z.enum(["public", "team_only"]).optional(),
  order: z.number().int().optional(),
  tagSlugs: z.array(z.string()).optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = patchSchema.parse(await req.json());

  if (body.tagSlugs) {
    const tags = await prisma.tag.findMany({
      where: { slug: { in: body.tagSlugs } },
    });
    await prisma.photoTag.deleteMany({ where: { photoId: id } });
    await prisma.photoTag.createMany({
      data: tags.map((t) => ({ photoId: id, tagId: t.id })),
    });
  }

  const photo = await prisma.photo.update({
    where: { id },
    data: {
      caption: body.caption,
      year: body.year,
      visibility: body.visibility as PhotoVisibility | undefined,
      order: body.order,
    },
    include: { tags: { include: { tag: true } } },
  });

  return NextResponse.json({
    ...photo,
    url: photoMediaUrl(photo.id),
    tags: photo.tags.map((t) => t.tag),
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const existing = await prisma.photo.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
  await prisma.photo.delete({ where: { id } });
  const key = existing.url.startsWith("/uploads/")
    ? existing.url.slice("/uploads/".length)
    : existing.url.startsWith("/")
      ? null
      : existing.url;
  await deleteUpload(key);
  return NextResponse.json({ ok: true });
}

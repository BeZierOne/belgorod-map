import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail, requireTeam } from "@/lib/auth";
import { photoPublicUrl } from "@/lib/photo-url";
import { PhotoVisibility } from "@prisma/client";
import { z } from "zod";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  const isTeam = isTeamEmail(session?.user?.email);
  const visibilityWhere = isTeam
    ? undefined
    : { visibility: PhotoVisibility.public };

  const building = await prisma.building.findUnique({
    where: { id },
    include: {
      photos: {
        where: visibilityWhere,
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: { tags: { include: { tag: true } } },
      },
      photoLinks: {
        include: {
          photo: {
            include: { tags: { include: { tag: true } } },
          },
        },
      },
    },
  });

  if (!building) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  // Merge legacy 1:N photos + M2M links (dedupe by id).
  const byId = new Map<
    string,
    (typeof building.photos)[number] & { tags: { tag: { id: string; slug: string; nameRu: string } }[] }
  >();
  for (const p of building.photos) {
    byId.set(p.id, p);
  }
  for (const link of building.photoLinks) {
    const p = link.photo;
    if (!isTeam && p.visibility !== PhotoVisibility.public) continue;
    if (!byId.has(p.id)) byId.set(p.id, p);
  }

  const photos = [...byId.values()]
    .sort((a, b) => a.order - b.order || a.createdAt.getTime() - b.createdAt.getTime())
    .map((p) => ({
      ...p,
      url: photoPublicUrl(p),
      tags: p.tags.map((t) => t.tag),
    }));

  const { photoLinks: _links, photos: _legacy, ...rest } = building;

  return NextResponse.json({
    ...rest,
    photos,
    isTeam,
  });
}

const patchSchema = z.object({
  name: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  year: z.number().int().nullable().optional(),
  status: z.string().nullable().optional(),
  geometry: z.unknown().optional(),
  centroidLat: z.number().optional(),
  centroidLng: z.number().optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = patchSchema.parse(await req.json());

  const building = await prisma.building.update({
    where: { id },
    data: body as Record<string, unknown>,
  });
  return NextResponse.json(building);
}

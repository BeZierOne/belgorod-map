import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail, requireTeam } from "@/lib/auth";
import { photoMediaUrl } from "@/lib/storage";
import { PhotoVisibility } from "@prisma/client";
import { z } from "zod";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  const isTeam = isTeamEmail(session?.user?.email);

  const building = await prisma.building.findUnique({
    where: { id },
    include: {
      photos: {
        where: isTeam ? undefined : { visibility: PhotoVisibility.public },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: { tags: { include: { tag: true } } },
      },
    },
  });

  if (!building) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  return NextResponse.json({
    ...building,
    photos: building.photos.map((p) => ({
      ...p,
      url: photoMediaUrl(p.id),
      tags: p.tags.map((t) => t.tag),
    })),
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

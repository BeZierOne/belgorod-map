import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { DEFAULT_MAP_STYLE, resolveMapStyle } from "@/lib/default-style";
import { z } from "zod";

export const dynamic = "force-dynamic";

export async function GET() {
  const active = await prisma.mapStyle.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: "desc" },
  });
  if (active) {
    return NextResponse.json({
      ...active,
      // Never re-apply the old OSM-raster default after the light basemap ships.
      styleJson: resolveMapStyle(active.styleJson),
      name:
        resolveMapStyle(active.styleJson) === DEFAULT_MAP_STYLE
          ? DEFAULT_MAP_STYLE.name
          : active.name,
    });
  }

  return NextResponse.json({
    id: "default",
    name: DEFAULT_MAP_STYLE.name,
    styleJson: DEFAULT_MAP_STYLE,
    isActive: true,
    isDraft: false,
  });
}

const saveSchema = z.object({
  name: z.string().min(1).default("Стиль"),
  styleJson: z.unknown(),
  isActive: z.boolean().optional(),
  isDraft: z.boolean().optional(),
  id: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const body = saveSchema.parse(await req.json());

  if (body.isActive) {
    await prisma.mapStyle.updateMany({ data: { isActive: false } });
  }

  if (body.id && body.id !== "default") {
    const updated = await prisma.mapStyle.update({
      where: { id: body.id },
      data: {
        name: body.name,
        styleJson: body.styleJson as object,
        isActive: body.isActive ?? false,
        isDraft: body.isDraft ?? false,
      },
    });
    return NextResponse.json(updated);
  }

  const created = await prisma.mapStyle.create({
    data: {
      name: body.name,
      styleJson: body.styleJson as object,
      isActive: body.isActive ?? true,
      isDraft: body.isDraft ?? false,
    },
  });
  return NextResponse.json(created);
}

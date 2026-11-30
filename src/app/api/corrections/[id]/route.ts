import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { CorrectionStatus } from "@prisma/client";
import { z } from "zod";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = patchSchema.parse(await req.json());

  const item = await prisma.correctionRequest.update({
    where: { id },
    data: { status: body.status as CorrectionStatus },
  });
  return NextResponse.json(item);
}

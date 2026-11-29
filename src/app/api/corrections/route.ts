import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail, requireTeam } from "@/lib/auth";
import { CorrectionType } from "@prisma/client";
import { z } from "zod";
import { saveUpload } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const createSchema = z.object({
  type: z.enum(["building", "photo", "tag", "other"]).default("other"),
  text: z.string().min(3),
  contact: z.string().optional().nullable(),
  buildingId: z.string().optional().nullable(),
});

export async function GET(req: Request) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "pending";

  const items = await prisma.correctionRequest.findMany({
    where: status === "all" ? undefined : { status: status as "pending" },
    orderBy: { createdAt: "desc" },
    include: { building: { select: { id: true, name: true, address: true } } },
  });
  return NextResponse.json(items);
}

export async function POST(req: Request) {
  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const text = String(form.get("text") ?? "");
    const contact = (form.get("contact") as string) || null;
    const buildingId = (form.get("buildingId") as string) || null;
    const type = (form.get("type") as string) || "other";
    if (text.trim().length < 3) {
      return NextResponse.json({ error: "Текст слишком короткий" }, { status: 400 });
    }
    let attachmentUrl: string | null = null;
    const file = form.get("file");
    if (file instanceof File && file.size > 0) {
      const saved = await saveUpload(file);
      attachmentUrl = saved.url;
    }
    const item = await prisma.correctionRequest.create({
      data: {
        text: text.trim(),
        contact,
        buildingId,
        type: (["building", "photo", "tag", "other"].includes(type)
          ? type
          : "other") as CorrectionType,
        attachmentUrl,
      },
    });
    return NextResponse.json(item);
  }

  const body = createSchema.parse(await req.json());
  const item = await prisma.correctionRequest.create({
    data: {
      text: body.text,
      contact: body.contact ?? null,
      buildingId: body.buildingId ?? null,
      type: body.type as CorrectionType,
    },
  });
  return NextResponse.json(item);
}

// silence unused imports in some builds
void getSession;
void isTeamEmail;

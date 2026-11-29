import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import {
  absoluteUploadPath,
  mimeForStorageKey,
} from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Correction attachments are team-only; never public static files. */
export async function GET(_req: Request, ctx: Ctx) {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const item = await prisma.correctionRequest.findUnique({ where: { id } });
  if (!item?.attachmentUrl) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  const key = item.attachmentUrl.startsWith("/uploads/")
    ? item.attachmentUrl.slice("/uploads/".length)
    : item.attachmentUrl.startsWith("/")
      ? null
      : item.attachmentUrl;

  if (!key) {
    return NextResponse.json({ error: "Файл недоступен" }, { status: 404 });
  }

  try {
    const buf = await readFile(absoluteUploadPath(key));
    const mime = mimeForStorageKey(key);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(buf.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }
}

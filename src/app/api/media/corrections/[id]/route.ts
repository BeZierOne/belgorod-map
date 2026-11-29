import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { normalizeStorageKey, readUpload, UploadError } from "@/lib/storage";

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

  const key = normalizeStorageKey(item.attachmentUrl);
  if (!key) {
    return NextResponse.json({ error: "Файл недоступен" }, { status: 404 });
  }

  try {
    const { bytes, mime } = await readUpload(key);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (e) {
    if (e instanceof UploadError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }
}

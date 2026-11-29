import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import { normalizeStorageKey, readUpload, UploadError } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const photo = await prisma.photo.findUnique({ where: { id } });
  if (!photo) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  if (photo.visibility === "team_only") {
    const session = await getSession();
    if (!isTeamEmail(session?.user?.email)) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 403 });
    }
  }

  const key = normalizeStorageKey(photo.url);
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
        "Cache-Control":
          photo.visibility === "team_only"
            ? "private, no-store"
            : "private, max-age=3600",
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

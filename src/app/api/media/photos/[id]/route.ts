import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { getSession, isTeamEmail } from "@/lib/auth";
import {
  absoluteUploadPath,
  mimeForStorageKey,
} from "@/lib/storage";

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

  // Legacy rows may still point at /uploads/...; refuse static public paths.
  const key = photo.url.startsWith("/uploads/")
    ? photo.url.slice("/uploads/".length)
    : photo.url.startsWith("/")
      ? null
      : photo.url;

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
        "Cache-Control":
          photo.visibility === "team_only"
            ? "private, no-store"
            : "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";
import { CorrectionType } from "@prisma/client";
import { z } from "zod";
import {
  correctionMediaUrl,
  saveUpload,
  UploadError,
} from "@/lib/storage";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_TEXT = 2000;
const MAX_CONTACT = 200;
/** Tip attachments stay small — enough for a photo, not a dump. */
const MAX_FILE_BYTES = 512 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 16 * 1024;

const createSchema = z.object({
  type: z.enum(["building", "photo", "tag", "other"]).default("other"),
  text: z.string().min(3).max(MAX_TEXT),
  contact: z.string().max(MAX_CONTACT).optional().nullable(),
  buildingId: z.string().optional().nullable(),
});

function mapItem<T extends { id: string; attachmentUrl: string | null }>(item: T) {
  return {
    ...item,
    attachmentUrl: item.attachmentUrl ? correctionMediaUrl(item.id) : null,
  };
}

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
  return NextResponse.json(items.map(mapItem));
}

export async function POST(req: Request) {
  const limited = rateLimit(`corrections:${clientKey(req)}`, 5, 15 * 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Слишком много заявок. Попробуйте позже." },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      },
    );
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (!Number.isFinite(contentLength) || contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: "Запрос слишком большой" }, { status: 413 });
    }
  }

  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const text = String(form.get("text") ?? "").trim();
    const contactRaw = (form.get("contact") as string) || "";
    const contact = contactRaw.trim() ? contactRaw.trim().slice(0, MAX_CONTACT) : null;
    const buildingId = (form.get("buildingId") as string) || null;
    const type = (form.get("type") as string) || "other";
    if (text.length < 3) {
      return NextResponse.json({ error: "Текст слишком короткий" }, { status: 400 });
    }
    if (text.length > MAX_TEXT) {
      return NextResponse.json({ error: "Текст слишком длинный" }, { status: 400 });
    }

    let attachmentKey: string | null = null;
    const file = form.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json({ error: "Файл слишком большой" }, { status: 413 });
      }
      const approx =
        text.length +
        (contact?.length ?? 0) +
        file.size +
        String(buildingId ?? "").length;
      if (approx > MAX_REQUEST_BYTES) {
        return NextResponse.json({ error: "Запрос слишком большой" }, { status: 413 });
      }
      try {
        const saved = await saveUpload(file, { maxBytes: MAX_FILE_BYTES });
        attachmentKey = saved.storageKey;
      } catch (e) {
        if (e instanceof UploadError) {
          return NextResponse.json({ error: e.message }, { status: e.status });
        }
        throw e;
      }
    }

    const item = await prisma.correctionRequest.create({
      data: {
        text,
        contact,
        buildingId,
        type: (["building", "photo", "tag", "other"].includes(type)
          ? type
          : "other") as CorrectionType,
        attachmentUrl: attachmentKey,
      },
    });
    return NextResponse.json(mapItem(item));
  }

  const rawText = await req.text();
  if (rawText.length > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Запрос слишком большой" }, { status: 413 });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Некорректный JSON" }, { status: 400 });
  }
  const body = createSchema.parse(parsed);
  const item = await prisma.correctionRequest.create({
    data: {
      text: body.text,
      contact: body.contact ?? null,
      buildingId: body.buildingId ?? null,
      type: body.type as CorrectionType,
    },
  });
  return NextResponse.json(mapItem(item));
}

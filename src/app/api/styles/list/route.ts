import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeam } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** List saved styles (team). Active style remains GET /api/styles. */
export async function GET() {
  const session = await requireTeam();
  if (!session) {
    return NextResponse.json({ error: "Требуется вход команды" }, { status: 401 });
  }
  const styles = await prisma.mapStyle.findMany({ orderBy: { updatedAt: "desc" } });
  return NextResponse.json(styles);
}

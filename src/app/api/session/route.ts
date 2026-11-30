import { NextResponse } from "next/server";
import { getSession, isTeamEmail } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  const email = session?.user?.email ?? null;
  return NextResponse.json({
    authenticated: Boolean(email),
    email,
    isTeam: isTeamEmail(email),
  });
}

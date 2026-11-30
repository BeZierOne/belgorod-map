import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Block legacy static /uploads paths — media is only via /api/media. */
export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/uploads")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/uploads/:path*"],
};

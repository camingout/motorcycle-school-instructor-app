import { NextRequest, NextResponse } from "next/server";

/**
 * Only the Ukrainian and English marketing landing pages are indexable.
 * All application/workspace routes remain excluded from search engines.
 */
export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname.replace(/\/$/, "") || "/";
  if (pathname === "/" || pathname === "/en") {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  response.headers.set(
    "X-Robots-Tag",
    "noindex, nofollow, noarchive, nosnippet"
  );
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};

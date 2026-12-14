import { NextRequest, NextResponse } from "next/server";

/**
 * Keep the public landing page indexable, but tell crawlers not to index
 * any other route. Search crawlers must still be able to fetch those routes
 * so they can observe the X-Robots-Tag and remove existing URLs from indexes.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};

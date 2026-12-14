import { NextRequest, NextResponse } from "next/server";

/**
 * Keep the public landing page indexable, but tell crawlers not to index
 * any other route. Search crawlers must still be able to fetch those routes
 * so they can observe the X-Robots-Tag and remove existing URLs from indexes.
 */
export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Keep old bookmarks working while making /workspace the public app route.
  if (pathname === "/private-test" || pathname.startsWith("/private-test/")) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/workspace" + pathname.slice("/private-test".length);
    const response = NextResponse.redirect(destination, 308);
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    return response;
  }

  // Existing role pages stay native; other workspace URLs reuse the established
  // route implementation during the migration.
  const workspaceParts = pathname.split("/");
  const firstWorkspaceSegment = workspaceParts[2];
  const reservedWorkspacePages = ["personal", "owner", "admin", "instructor"];
  if (pathname === "/workspace" || (pathname.startsWith("/workspace/") && !reservedWorkspacePages.includes(firstWorkspaceSegment))) {
    const destination = request.nextUrl.clone();
    destination.pathname = pathname === "/workspace" ? "/private-test" : "/private-test" + pathname.slice("/workspace".length);
    const response = NextResponse.rewrite(destination);
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    return response;
  }

  if (pathname === "/") {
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

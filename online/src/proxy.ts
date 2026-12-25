import { NextRequest, NextResponse } from "next/server";

/**
 * Public marketing, download and interactive demo pages are indexable.
 * Private application/workspace routes remain excluded from search engines.
 */
export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname.replace(/\/$/, "") || "/";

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

  // Pass the URL-derived locale to the server root layout so the initial HTML
  // (not just the hydrated document) advertises the correct language.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-motoinstructor-locale", pathname === "/en" || pathname.startsWith("/en/") ? "en" : "uk");

  // Public landing and download pages (UA + EN) must remain indexable.
  const indexablePublicPages = new Set(["/", "/en", "/download", "/en/download", "/demo", "/en/demo"]);
  if (indexablePublicPages.has(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(
    "X-Robots-Tag",
    "noindex, nofollow, noarchive, nosnippet"
  );
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};

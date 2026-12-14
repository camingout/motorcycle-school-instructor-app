import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Public marketing pages can be crawled; application routes return noindex headers.
      { userAgent: "Googlebot", allow: "/" },
      { userAgent: "Bingbot", allow: "/" },
      { userAgent: "*", disallow: "/" },
    ],
    sitemap: "https://motoinstructor.app/sitemap.xml",
    host: "https://motoinstructor.app",
  };
}

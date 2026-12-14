import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Search engines need to crawl pages to see X-Robots-Tag: noindex.
      { userAgent: "Googlebot", allow: "/" },
      { userAgent: "Bingbot", allow: "/" },
      // Block general-purpose and third-party crawlers from the site.
      { userAgent: "*", disallow: "/" },
    ],
  };
}

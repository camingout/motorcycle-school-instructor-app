import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/"],
      disallow: [
        "/workspace",
        "/private-test",
        "/platform-admin",
        "/sign-in",
        "/onboarding",
        "/invite",
      ],
    },
    sitemap: "https://motoinstructor.app/sitemap.xml",
    host: "https://motoinstructor.app",
  };
}

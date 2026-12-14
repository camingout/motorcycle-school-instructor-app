import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: "https://motoinstructor.app/",
      lastModified,
      changeFrequency: "monthly",
      priority: 1,
      alternates: { languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en/" } },
    },
    {
      url: "https://motoinstructor.app/en/",
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en/" } },
    },
  ];
}

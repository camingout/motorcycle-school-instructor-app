import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://motoinstructor.app/",
      changeFrequency: "monthly",
      priority: 1,
      alternates: {
        languages: {
          uk: "https://motoinstructor.app/",
          en: "https://motoinstructor.app/en",
        },
      },
    },
    {
      url: "https://motoinstructor.app/en",
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          uk: "https://motoinstructor.app/",
          en: "https://motoinstructor.app/en",
        },
      },
    },
    {
      url: "https://motoinstructor.app/download/",
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: {
        languages: {
          uk: "https://motoinstructor.app/download/",
          en: "https://motoinstructor.app/en/download/",
        },
      },
    },
    {
      url: "https://motoinstructor.app/en/download/",
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: {
        languages: {
          uk: "https://motoinstructor.app/download/",
          en: "https://motoinstructor.app/en/download/",
        },
      },
    },
  ];
}

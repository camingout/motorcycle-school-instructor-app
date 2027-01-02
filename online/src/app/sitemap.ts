import type { MetadataRoute } from "next";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { organizations } from "@/lib/db/schema";
import { getArticlePairs } from "./knowledge/knowledge-data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = getDb();
  const publishedSchools = await db.select({ slug: organizations.publicSlug, updatedAt: organizations.updatedAt })
    .from(organizations).where(and(
      eq(organizations.publicPagePublished, true),
      eq(organizations.organizationType, "school"),
      isNull(organizations.deletedAt),
    ));
  const schoolEntries: MetadataRoute.Sitemap = publishedSchools
    .filter((school) => !!school.slug && /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(school.slug))
    .map((school) => ({
      url: `https://motoinstructor.app/school/${school.slug}`,
      lastModified: school.updatedAt,
      changeFrequency: "monthly",
      priority: 0.65,
    }));
  const knowledgeEntries: MetadataRoute.Sitemap = [
    { url: "https://motoinstructor.app/knowledge", changeFrequency: "monthly", priority: 0.65, alternates: { languages: { uk: "https://motoinstructor.app/knowledge", en: "https://motoinstructor.app/en/knowledge" } } },
    { url: "https://motoinstructor.app/en/knowledge", changeFrequency: "monthly", priority: 0.65, alternates: { languages: { uk: "https://motoinstructor.app/knowledge", en: "https://motoinstructor.app/en/knowledge" } } },
    ...getArticlePairs().flatMap((pair) => [
      { url: `https://motoinstructor.app${pair.uk}`, changeFrequency: "monthly" as const, priority: 0.7, alternates: { languages: { uk: `https://motoinstructor.app${pair.uk}`, en: `https://motoinstructor.app${pair.en}` } } },
      { url: `https://motoinstructor.app${pair.en}`, changeFrequency: "monthly" as const, priority: 0.7, alternates: { languages: { uk: `https://motoinstructor.app${pair.uk}`, en: `https://motoinstructor.app${pair.en}` } } },
    ])
  ];
  return [
    {
      url: "https://motoinstructor.app/",
      changeFrequency: "monthly",
      priority: 1,
      alternates: { languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en" } },
    },
    {
      url: "https://motoinstructor.app/en",
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en" } },
    },
    {
      url: "https://motoinstructor.app/download",
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { uk: "https://motoinstructor.app/download", en: "https://motoinstructor.app/en/download" } },
    },
    {
      url: "https://motoinstructor.app/demo",
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: { languages: { uk: "https://motoinstructor.app/demo", en: "https://motoinstructor.app/en/demo" } },
    },
    {
      url: "https://motoinstructor.app/en/demo",
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: { languages: { uk: "https://motoinstructor.app/demo", en: "https://motoinstructor.app/en/demo" } },
    },
    {
      url: "https://motoinstructor.app/en/download",
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { uk: "https://motoinstructor.app/download", en: "https://motoinstructor.app/en/download" } },
    },
    ...knowledgeEntries,
    ...schoolEntries,
  ];
}

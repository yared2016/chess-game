import type { MetadataRoute } from "next";
import { GUIDE_ARTICLES } from "@/lib/guides";
import { canonicalUrl } from "@/lib/seo";

const STATIC_PLATFORM_LAST_MODIFIED = new Date("2026-12-01T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: canonicalUrl("/"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: canonicalUrl("/online-chess"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/ai-chess"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/ethiopia"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/leaderboard"),
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: canonicalUrl("/guides"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: canonicalUrl("/legal"),
      lastModified: STATIC_PLATFORM_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: canonicalUrl("/legal/terms"),
      lastModified: new Date("2026-11-01T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: canonicalUrl("/legal/privacy"),
      lastModified: new Date("2026-11-01T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: canonicalUrl("/legal/payments"),
      lastModified: new Date("2026-11-01T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  const guideRoutes: MetadataRoute.Sitemap = GUIDE_ARTICLES.map((guide) => ({
    url: canonicalUrl(`/guides/${guide.slug}`),
    lastModified: new Date(`${guide.updatedAt}T00:00:00.000Z`),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [...staticRoutes, ...guideRoutes];
}

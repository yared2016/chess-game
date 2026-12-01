// @vitest-environment node
import { Chess } from "chess.js";
import { makeFunctionReference } from "convex/server";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildWebApplicationSchema,
  buildWebSiteSchema,
  serializeJsonLd,
} from "@/components/seo/json-ld";
import { GUIDE_ARTICLES } from "@/lib/guides";
import { fetchPublicConvexQuery } from "@/lib/public-convex";
import {
  DEFAULT_PRODUCTION_URL,
  SITE_URL,
  buildPublicMetadata,
  canonicalUrl,
} from "@/lib/seo";

describe("Abay Chess SEO foundation", () => {
  it("resolves canonical URLs to https://abaychess.com without double slashes or Vercel preview hosts", () => {
    expect(SITE_URL).toBe(DEFAULT_PRODUCTION_URL);
    expect(canonicalUrl("/")).toBe("https://abaychess.com/");
    expect(canonicalUrl("/online-chess")).toBe("https://abaychess.com/online-chess");
    expect(canonicalUrl("ai-chess/")).toBe("https://abaychess.com/ai-chess");
  });

  it("generates a valid robots.txt allowing public hubs and blocking private/disabled routes", () => {
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;

    expect(config.sitemap).toBe("https://abaychess.com/sitemap.xml");
    expect(config.host).toBe("https://abaychess.com");
    expect(rule?.allow).toEqual(
      expect.arrayContaining(["/", "/online-chess", "/ai-chess", "/ethiopia", "/leaderboard", "/guides"]),
    );
    expect(rule?.disallow).toEqual(
      expect.arrayContaining([
        "/api/",
        "/admin",
        "/owner",
        "/wallet",
        "/play",
        "/game",
        "/puzzles",
        "/tournaments",
        "/pro",
        "/sign-in",
        "/sign-up",
      ]),
    );
  });

  it("generates a canonical sitemap excluding private, auth, and disabled feature URLs", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    // No duplicates
    expect(new Set(urls).size).toBe(urls.length);

    // Required public canonical pages
    expect(urls).toEqual(
      expect.arrayContaining([
        "https://abaychess.com/",
        "https://abaychess.com/online-chess",
        "https://abaychess.com/ai-chess",
        "https://abaychess.com/ethiopia",
        "https://abaychess.com/leaderboard",
        "https://abaychess.com/guides",
        "https://abaychess.com/legal",
        "https://abaychess.com/legal/terms",
        "https://abaychess.com/legal/privacy",
        "https://abaychess.com/legal/payments",
      ]),
    );

    // All guide URLs present
    for (const guide of GUIDE_ARTICLES) {
      expect(urls).toContain(`https://abaychess.com/guides/${guide.slug}`);
    }

    // Forbidden private / disabled / redirected URLs absent
    const forbiddenFragments = [
      "/play",
      "/game",
      "/wallet",
      "/profile",
      "/puzzles",
      "/tournaments",
      "/pro",
      "/sign-in",
      "/sign-up",
      "/admin",
      "/owner",
      "/dev",
      "/legal/licenses",
    ];
    for (const url of urls) {
      expect(url.startsWith("https://abaychess.com/")).toBe(true);
      for (const forbidden of forbiddenFragments) {
        expect(url).not.toContain(forbidden);
      }
    }
  });

  it("builds non-duplicated Open Graph, Twitter, and canonical metadata", () => {
    const meta = buildPublicMetadata({
      title: "Online Multiplayer Chess",
      description: "Play chess online in 3D and 2D.",
      path: "/online-chess",
    });

    expect(meta.title).toBe("Online Multiplayer Chess");
    expect(meta.alternates?.canonical).toBe("https://abaychess.com/online-chess");
    expect(meta.openGraph?.title).toBe("Online Multiplayer Chess | Abay Chess");
    expect(meta.openGraph?.url).toBe("https://abaychess.com/online-chess");
    expect(meta.twitter?.title).toBe("Online Multiplayer Chess | Abay Chess");
  });

  it("keeps all guide articles valid with parseable FEN diagrams and unique slugs/SEO metadata", () => {
    const slugs = new Set<string>();
    const seoTitles = new Set<string>();
    const metaDescriptions = new Set<string>();

    for (const article of GUIDE_ARTICLES) {
      expect(slugs.has(article.slug)).toBe(false);
      slugs.add(article.slug);

      expect(seoTitles.has(article.seoTitle)).toBe(false);
      seoTitles.add(article.seoTitle);

      expect(metaDescriptions.has(article.metaDescription)).toBe(false);
      metaDescriptions.add(article.metaDescription);

      expect(article.seoTitle).not.toContain("Abay Chess");
      expect(article.metaDescription.length).toBeGreaterThanOrEqual(80);
      expect(article.metaDescription.length).toBeLessThanOrEqual(170);

      for (const section of article.sections) {
        if (section.diagram) {
          expect(() => new Chess(section.diagram!.fen)).not.toThrow();
        }
      }
    }
  });

  it("serializes valid JSON-LD schemas without fabricated ratings or XSS risk", () => {
    const schemas = [
      buildOrganizationSchema(),
      buildWebSiteSchema(),
      buildWebApplicationSchema(),
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Online Chess", path: "/online-chess" },
      ]),
      buildArticleSchema({
        title: "Test Guide",
        description: "Test description",
        path: "/guides/how-to-play-chess-online",
        publishedAt: "2026-12-01",
        updatedAt: "2026-12-01",
        author: "Abay Chess Editorial Team",
        section: "Online Chess",
      }),
    ];

    const raw = serializeJsonLd(schemas);
    expect(raw).not.toContain("<script");
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    expect(parsed).toHaveLength(5);
    expect(parsed[0]?.["@type"]).toBe("Organization");
    expect(parsed[2]?.["@type"]).toBe("WebApplication");
    expect(parsed[2]).not.toHaveProperty("aggregateRating");
    expect(parsed[4]?.["@type"]).toBe("Article");
  });

  it("safely degrades to null when NEXT_PUBLIC_CONVEX_URL is absent or unreachable", async () => {
    const queryRef = makeFunctionReference<"query", Record<string, never>, unknown>(
      "stats:getPublicStats",
    );
    const prevUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
    try {
      delete process.env.NEXT_PUBLIC_CONVEX_URL;
      await expect(fetchPublicConvexQuery(queryRef, {})).resolves.toBeNull();

      process.env.NEXT_PUBLIC_CONVEX_URL = "https://invalid.convex.invalid";
      await expect(fetchPublicConvexQuery(queryRef, {}, 100)).resolves.toBeNull();
    } finally {
      if (prevUrl === undefined) {
        delete process.env.NEXT_PUBLIC_CONVEX_URL;
      } else {
        process.env.NEXT_PUBLIC_CONVEX_URL = prevUrl;
      }
    }
  });
});

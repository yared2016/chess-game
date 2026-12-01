import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGE_URL, canonicalUrl } from "@/lib/seo";

export type JsonLdValue = Record<string, unknown>;

/**
 * Safely serializes JSON-LD so `<` cannot terminate the enclosing `<script>` tag.
 */
export function serializeJsonLd(data: JsonLdValue | JsonLdValue[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function JsonLd({ data }: { data: JsonLdValue | JsonLdValue[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

export function buildOrganizationSchema(): JsonLdValue {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/images/brand/abay-chess-emblem.png`,
    image: DEFAULT_OG_IMAGE_URL,
    description:
      "Online 3D and 2D chess platform featuring real-time rated matchmaking, five Stockfish-backed AI opponents with move commentary, local pass-and-play, and Ethiopian Birr (ETB) support.",
  };
}

export function buildWebSiteSchema(): JsonLdValue {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    publisher: { "@id": `${SITE_URL}/#organization` },
    inLanguage: "en",
  };
}

export function buildWebApplicationSchema(): JsonLdValue {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${SITE_URL}/#webapp`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    applicationCategory: "GameApplication",
    operatingSystem: "Any (Web Browser)",
    browserRequirements: "Requires JavaScript; optional WebGL2 for 3D board (2D fallback included)",
    description:
      "Play chess online in physically lit 3D rooms or 2D mode. Supports free rated matchmaking, direct player challenges, optional ETB-staked matches, local pass-and-play, and five AI opponents powered by Stockfish.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free online multiplayer, AI practice, and pass-and-play chess in your browser.",
    },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>,
): JsonLdValue {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: canonicalUrl(item.path),
    })),
  };
}

export function buildArticleSchema(params: {
  title: string;
  description: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
  author: string;
  section: string;
}): JsonLdValue {
  const url = canonicalUrl(params.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: params.title,
    description: params.description,
    url,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    image: DEFAULT_OG_IMAGE_URL,
    datePublished: `${params.publishedAt}T00:00:00.000Z`,
    dateModified: `${params.updatedAt}T00:00:00.000Z`,
    articleSection: params.section,
    author: {
      "@type": "Organization",
      name: params.author,
      url: `${SITE_URL}/`,
    },
    publisher: {
      "@id": `${SITE_URL}/#organization`,
    },
    inLanguage: "en",
  };
}

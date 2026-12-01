import type { Metadata } from "next";

export const SITE_NAME = "Abay Chess";
export const DEFAULT_PRODUCTION_URL = "https://abaychess.com";

/**
 * Resolves the canonical production origin for metadata, canonicals, sitemaps,
 * robots.txt, and structured data.
 *
 * Intentionally avoids falling back to localhost or ephemeral *.vercel.app URLs
 * when NEXT_PUBLIC_APP_URL is configured for local/callback testing.
 */
export function resolveCanonicalSiteUrl(): string {
  const explicitSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicitSiteUrl) {
    try {
      return new URL(explicitSiteUrl).origin;
    } catch {
      // Ignore malformed explicit override and fall back safely.
    }
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (
        parsed.protocol === "https:" &&
        !parsed.hostname.endsWith(".vercel.app") &&
        parsed.hostname !== "localhost" &&
        parsed.hostname !== "127.0.0.1"
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed URL and fall back safely.
    }
  }

  return DEFAULT_PRODUCTION_URL;
}

export const SITE_URL = resolveCanonicalSiteUrl();
export const DEFAULT_OG_IMAGE_PATH = "/og-image.png";
export const DEFAULT_OG_IMAGE_URL = `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`;

export const DEFAULT_SITE_DESCRIPTION =
  "Play chess online in physically lit 3D rooms or crisp 2D view. Compete in free and ETB-staked multiplayer matches, challenge five Stockfish-backed AI opponents with move commentary, or play locally.";

export const NOINDEX_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
};

export const INDEXABLE_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
};

export function canonicalUrl(path = "/"): string {
  if (!path || path === "/") {
    return `${SITE_URL}/`;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized.replace(/\/+$/, "")}`;
}

export interface PublicMetadataOptions {
  /** Page title segment (layout template appends `| Abay Chess`). */
  title?: string;
  /** Full custom title bypassing the layout template. */
  absoluteTitle?: string;
  description: string;
  path: string;
  keywords?: string[];
  ogType?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  imageAlt?: string;
}

export function buildPublicMetadata({
  title,
  absoluteTitle,
  description,
  path,
  keywords,
  ogType = "website",
  publishedTime,
  modifiedTime,
  authors,
  imageAlt = "Abay Chess — 3D Multiplayer and AI Chess Platform",
}: PublicMetadataOptions): Metadata {
  const url = canonicalUrl(path);
  const fullTitle = absoluteTitle ?? (title ? `${title} | ${SITE_NAME}` : SITE_NAME);

  return {
    title: absoluteTitle ? { absolute: absoluteTitle } : title,
    description,
    keywords,
    alternates: {
      canonical: url,
    },
    robots: INDEXABLE_ROBOTS,
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: "en_US",
      type: ogType,
      ...(ogType === "article"
        ? {
            publishedTime,
            modifiedTime: modifiedTime ?? publishedTime,
            authors,
          }
        : {}),
      images: [
        {
          url: DEFAULT_OG_IMAGE_URL,
          width: 1200,
          height: 630,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [DEFAULT_OG_IMAGE_URL],
    },
  };
}

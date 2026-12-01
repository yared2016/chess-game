import crypto from "node:crypto";

/**
 * Resolve the configured Convex deployment URL or fail closed if unset.
 */
export function getRequiredConvexUrl(): string {
  const url = (process.env.CONVEX_CLOUD_URL || process.env.NEXT_PUBLIC_CONVEX_URL || "").trim();
  if (!url) {
    throw new Error("system_misconfigured_missing_convex_url");
  }
  return url;
}

/**
 * Constant-time string comparison using fixed-length SHA-256 digests so string
 * lengths are not leaked through early return.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Constant-time HMAC-SHA256 hex signature verifier.
 */
export function verifyHmacSha256Hex(rawBody: string, providedHex: string, secret: string): boolean {
  if (!providedHex || !secret) return false;
  const normalized = providedHex.trim().replace(/^sha256=/i, "");
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return timingSafeEqualStrings(normalized.toLowerCase(), expected.toLowerCase());
}

/**
 * Escape HTML special characters before interpolating user or event strings into email HTML.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Restrict links inside emails/notifications to verified Abay Chess origin paths.
 */
export function resolveSafeAppUrl(link: unknown): string {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://abaychess.com")
    .trim()
    .replace(/\/+$/, "");

  if (typeof link !== "string" || !link.trim()) {
    return "";
  }

  const trimmed = link.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return `${baseUrl}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const allowedOrigin = new URL(baseUrl).origin;
    if (parsed.origin === allowedOrigin && (parsed.protocol === "https:" || parsed.protocol === "http:")) {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }

  return "";
}

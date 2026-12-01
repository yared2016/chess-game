/**
 * Centralized platform feature availability controls.
 *
 * Owner directive (2026-12-01):
 * Keep Tournaments and Puzzles completely disabled until explicitly authorized
 * for reactivation. All source code, Convex schemas, and historical database
 * records remain preserved intact while entry points, routes, APIs, and
 * background reads are disabled.
 */
export type FeatureFlagKey = "tournaments" | "puzzles";

export const FEATURE_FLAGS: Record<FeatureFlagKey, boolean> = {
  tournaments: false,
  puzzles: false,
};

export function isFeatureEnabled(feature: FeatureFlagKey): boolean {
  return Boolean(FEATURE_FLAGS[feature]);
}

export function assertFeatureEnabled(feature: FeatureFlagKey): void {
  if (!isFeatureEnabled(feature)) {
    throw new Error("feature-disabled");
  }
}

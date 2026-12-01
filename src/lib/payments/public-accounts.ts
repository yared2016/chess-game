// src/lib/payments/public-accounts.ts
// Client-safe public beneficiary and official deposit account identifiers.
// Overridable via NEXT_PUBLIC_* environment variables without bundling server payment secrets.

export const OFFICIAL_RECEIVER_NAME =
  process.env.NEXT_PUBLIC_BENEFICIARY_NAME || "Yared Tekleye";

export const OFFICIAL_BENEFICIARY_LABEL =
  process.env.NEXT_PUBLIC_BENEFICIARY_LABEL || `Abay Chess / ${OFFICIAL_RECEIVER_NAME}`;

export const OFFICIAL_RECEIVER_PHONE =
  process.env.NEXT_PUBLIC_TELEBIRR_ACCOUNT ||
  process.env.NEXT_PUBLIC_TELEBIRR_MERCHANT_ID ||
  "0987678228";

export const OFFICIAL_CBE_ACCOUNT =
  process.env.NEXT_PUBLIC_CBE_ACCOUNT || "1000456789123";

/**
 * CBE Birr remains disabled under OD-04; keep opt-in via env rather than advertising a hardcoded fallback.
 */
export const OFFICIAL_CBE_BIRR_NUMBER =
  process.env.NEXT_PUBLIC_CBE_BIRR_ACCOUNT || "";

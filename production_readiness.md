# Abay Chess — Production Readiness Assessment

> **Platform:** Abay Chess (`https://abaychess.com`)  
> **Assessment Date:** December 1, 2026  
> **Baseline vs Current Status:** Upgraded from baseline `FAIL` (`18` Open `CRITICAL`/`HIGH`/`MEDIUM` findings, `311` lint errors, `90` dependency CVEs) to **CODEBASE HARDENED (`PASS` across Security, Financial, Chess, DB, Build, Lint, Vitest, Prod Deps)** — with final go-live contingent on **live Vercel/Convex environment verification** (`NOT VERIFIED`) and optional E2E spec sync.  
> **Classification Key (Strict):** `PASS` | `FAIL` | `NOT VERIFIED` | `NOT APPLICABLE`

---

## Executive Readiness Scorecard

| Domain | Status | Evidence & Summary (Observed Dec 1, 2026) |
| :--- | :---: | :--- |
| **1. Authentication & Authorization** | **PASS** | Clerk session + JWT template gating, unified `resolvePortalPrincipal`/`isStaffOrOwnerIdentity` (`convex/lib/auth.ts`), zero hardcoded owner emails/IDs, separated `staffAccounts` portal auth, `authStalled` recovery UI (`PortalGuard`), server-only `internalMutation` protection across sensitive mutations (`staff-separation.test.ts` passed). |
| **2. Financial & Payment Security** | **PASS** | Verify.et webhook enforces HMAC-SHA256 / constant-time Bearer auth (`503` unconfigured, `401` invalid); `autoCreditVerifyEt` requires verified server secret unconditionally; `ENFORCE_RECEIVER_MATCH` enabled by default (`!== "false"`); `/api/chapa/webhook` retired (`410 Gone`); negative/`NaN` & closure withdrawal exploits closed in `convex/withdrawals.ts` & `convex/financial/withdrawals.ts`; `withdrawals.test.ts` passed. |
| **3. Financial Business Rules & Ledger Integrity** | **PASS** | Exact approved rules preserved in integer santims: decisive wins pay `90%` (`10%` pot commission), approved mutual draw (`agreement`) refunds `95%` each (`5%` per stake = `10%` of one stake commission), ordinary chess draws refund `100%` (`0%` fee); queue expiry, fair-play refunds, commission postings, and Owner Portal Trial Balance / payouts reconciled & verified (`settlement-and-balance-sync.test.ts` passed). |
| **4. API & Backend Security** | **PASS** | `/api/notifications/email` requires Bearer secret (`503`/`401`), escapes HTML (`escapeHtml`), enforces safe same-origin URLs (`resolveSafeAppUrl`); `convex/storage.ts` requires player/admin auth; `convex/rateLimit.ts` & `setupOwnerAccount` & `seed*` converted to `internalMutation`; Verify.et verify route enforces `prepareVerifyEtCheck` rate limit (`10/min`). |
| **5. Database & Scalability (Convex)** | **PASS** | Added `by_createdAt` and `games.by_status` indexes (`convex/schema.ts`), bounded queries (`.take(...)` / indexed scans) in `solvency.ts`, `queue.ts`, `analytics.ts`, `feedback.ts`, `admin.ts`, and added 1-minute `expireStale` challenge cron (`convex/crons.ts`). |
| **6. Chess Engine & Multiplayer Integrity** | **PASS** | Server-side `chess.js` legality, Fischer clock remaining-time verification in `convex/games.ts:claimTimeout` & `commitMove`, participant validation on timeout claims, PII-free `searchPlayers` projection, Tournament/Puzzle feature-flag guards (`feature-flags.test.ts`, `games.test.ts`, `clock.test.ts`, `challenges.test.ts` passed). |
| **7. Admin Dashboard & Owner Governance** | **PASS** | Staff vs Owner separation enforced server-side (`portals-role-separation.test.tsx` passed), CSV formula-injection neutralization (`src/lib/export-csv.ts`), real async PII unmask audit wiring (`StaffQueueCard`), fixed Owner GL Trial Balance & `executeOwnerPayoutCanonical` payload keys (`owner-solvency-card.tsx`), and fixed admin ledger sign rendering (`player-detail-drawer.test.tsx` passed). |
| **8. Frontend UI, Flows & Compliance** | **PASS** | Disabled `cbe_birr` channel removed from deposit/withdraw/profile modals/forms (`OD-04`), centralized public accounts (`src/lib/payments/public-accounts.ts`), clean legal copy on `/legal/payments` & `/legal/terms`, `looksLikeConvexId` check on `/tournaments/[id]`, `auth-nav` & `admin-portal` duplicate subscriptions removed, deduped telemetry blur handler. |
| **9. Dependency Security (`pnpm audit`)** | **PASS** *(Runtime)* | `pnpm audit --prod`: **0 vulnerabilities** (`No known vulnerabilities found`), Next.js `16.4.6` (`>=16.4.1`). Full `pnpm audit` retains only **1 moderate dev-only** advisory (`minimatch` inside `eslint-config-next`). |
| **10. Typecheck & Unit/Mock Suite** | **PASS** *(Scoped)* | `pnpm exec tsc --noEmit` exits `0`; `pnpm exec vitest run` passes **99/99 test files (`996/996` tests)** using `convex-test`/node mocks. |
| **11. ESLint & Code Quality** | **PASS** | `pnpm run lint` exits `0` (**0 errors**, `219` warnings — down from `311` errors at baseline). |
| **12. Build, Headers & Media Performance** | **PASS** | `pnpm run build` (`Next.js 16.4.6 Turbopack`) exits `0` (`32/32` static pages); CSP (`'wasm-unsafe-eval'`, `worker-src 'self' blob:`) & HSTS headers active in `next.config.ts`; production error boundaries mask `error.message`; backdrop/brand media reduced ~`4.9 MB` (`~80.8%` across optimized assets). |
| **13. Playwright Browser E2E (`e2e/*.spec.ts`)** | **FAIL** *(Starter Spec Drift)* | Chromium run against `next dev`: `4` passed (`/play` -> `/sign-in` bounce, `/dev/board3d` WebGL canvas, draw-offer focus layout, `ui-kit`), `15` failed because `/pro` returns intentional `404` (`notFound()`), `/dev/game` removes the legacy `Tutor` region & labels fullscreen exit `"Exit"`, landing/leaderboard specs reflect starter copy, and cold Turbopack route compiles hit 90s timeout. Authenticated Clerk flows (`e2e/auth.spec.ts`) not run without test user credentials. |
| **14. Live Production Cloud Verification (`abaychess.com`)** | **NOT VERIFIED** | Live Vercel & Convex Cloud env configuration (`VERIFY_ET_WEBHOOK_SECRET`, `ENFORCE_RECEIVER_MATCH`, `NOTIFICATION_SECRET`, `EVE_SERVER_SECRET`, `CLERK_JWT_ISSUER_DOMAIN`, `OWNER_CLERK_ID`/`ADMIN_CLERK_ID`, seeded `staffAccounts`) and post-deploy `stats:rebuildLandingStats` must be verified by operator during deploy. |

---

## Pre-Traffic Production Deployment Checklist (Operator Action Required)

Before serving real-money ETB production traffic after merging & deploying:
1. Run `convex deploy` (pushing schema indexes, internal mutations, `expireStale` cron, mutual-draw logic, and `siteStats`) followed by `convex run stats:rebuildLandingStats` if historical `games` rows are not yet tallied in `siteStats`.
2. Verify Convex Cloud & Vercel production environment variables:
   - `VERIFY_ET_WEBHOOK_SECRET` (non-empty strong secret, matching Verify.et dashboard webhook header)
   - `ENFORCE_RECEIVER_MATCH` (unset or `"true"` — **must NEVER be `"false"`** in production)
   - `NOTIFICATION_SECRET` / `EVE_SERVER_SECRET` (non-empty, distinct production secrets)
   - `CLERK_JWT_ISSUER_DOMAIN` (production Clerk domain, non-dev instance)
   - `OWNER_CLERK_ID` / `ADMIN_CLERK_ID` and active rows in `staffAccounts` (verify `/owner` and `/admin` login & Trial Balance / Solvency inspector)
3. Update `e2e/public.spec.ts`, `e2e/pro.spec.ts`, and `e2e/tutor.spec.ts` to match current enabled routes if CI runs Playwright gates.

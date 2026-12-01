# Abay Chess — Audit & Production Hardening Progress Log

> **Target Platform:** Abay Chess (`https://abaychess.com`)  
> **Repository Branch:** `main` (working tree hardened atop `1f994b3`)  
> **Session Dates:** November 30 – December 1, 2026

---

## Phase 1: Full Codebase Audit & Baseline Measurements — `[COMPLETE]`

### Baseline Verification Output (Nov 30, 2026)
| Check | Command | Baseline Result | Details |
| :--- | :--- | :--- | :--- |
| TypeScript Check | `pnpm run typecheck` | **PASS** (`0` errors) | Pre-remediation baseline prior to strict typing fixes |
| Unit / Mock Backend Suite | `pnpm test` (`vitest run`) | **PASS** (`93` files, `971` tests) | Mocked DB/HTTP only |
| ESLint / React Compiler | `pnpm run lint` | **FAIL** (`311` errors, `234` warnings) | `rules-of-hooks`, `set-state-in-effect`, impure render calls, `no-explicit-any` |
| Security Dependency Audit | `pnpm audit` | **FAIL** (`90` vulns) | `4` critical (Next `16.3.4`, `proxy-addr`), `26` high, `51` moderate, `9` low |
| Production Build | `pnpm run build` | **PASS** | Unoptimized `2.4 MB` `study-library.png`, `675 KB` logo |

---

## Phase 2: Approval Gates A1–A4 & Remediation Execution (P0–P3) — `[COMPLETE]`

- [x] **Gate A1 & Financial Settlement:** Implemented `95%`/`5%` (total `10%` of one stake) mutual draw settlement in `convex/lib/games.ts:finalizeGame` & `convex/financial/games.ts:settleMatchMutualDrawCanonical`, `100%` refund / `0%` commission for ordinary chess draws (`settleMatchOrganicDrawCanonical`), and matching `/legal/payments` & `/legal/terms` copy.
- [x] **Gate A2 & Legacy Endpoint Hardening:**
  - Secured `src/app/api/finance/webhook/verify-et/route.ts` (HMAC-SHA256 / constant-time Bearer secret, `503` when unconfigured, `413` size guard).
  - Locked `convex/deposits.ts:autoCreditVerifyEt` behind mandatory `assertValidServerSecret`, defaulted `ENFORCE_RECEIVER_MATCH` to enforced in `src/app/api/finance/deposit/verify-et/route.ts`, blocked `cbe_birr` channels (`ERR_OD04_CBE_BIRR_DISABLED`), and created `src/lib/payments/public-accounts.ts`.
  - Retired `/api/chapa/webhook` (`410 Gone`), secured `/api/notifications/email` (constant-time Bearer auth + `escapeHtml` + `resolveSafeAppUrl`), and converted server/internal Convex functions (`chapaPayments.ts`, `financial/{deposits,escrow,games,queue}.ts`, `rateLimit.ts`, `players.ts:setupOwnerAccount`, `tournaments.ts`, `puzzles.ts`, `achievements.ts`) to internal/admin-guarded operations; gated `convex/storage.ts`.
  - Fixed `convex/withdrawals.ts:request` & `convex/financial/withdrawals.ts:reserveWithdrawal` negative/`NaN` & closure exploits.
  - Removed `cbe_birr` selectors/copy from wallet & onboarding UI components.
- [x] **Ledger Sync, Chess Clocks & Admin Governance:**
  - Synchronized integer santims + ledger entries across `convex/queue.ts:pair`, `convex/fairPlay.ts:takeFairPlayAction("refund")`, `convex/wallets.ts:buyProWithEtb`, `convex/lib/games.ts:creditPlatformCommission`, and `convex/deposits.ts:uploadScreenshot`.
  - Added `expire stale challenges` cron (`convex/crons.ts`), hardened `convex/games.ts:claimTimeout` & `commitMove`, stripped `email` PII from `convex/challenges.ts:searchPlayers`, and wired `assertFeatureEnabled` (`convex/lib/featureFlags.ts`).
  - Purged hardcoded personal emails/IDs from `convex/lib/auth.ts` (`Gate A4`), wired real `view_pii` audit callback in `StaffQueueCard`, escaped CSV formula characters in `src/lib/export-csv.ts`, and added `authStalled` recovery UI to `PortalGuard` / `PortalSignIn`.
  - Fixed real Owner Portal Trial Balance & `executeOwnerPayoutCanonical` payload bugs in `src/components/admin/owner-solvency-card.tsx` and credit-sign bug in `src/components/admin/drawers/player-detail-drawer.tsx` uncovered by removing `(api as any)`.
- [x] **Database Scaling, Security Headers, Asset Compression & Code Quality:**
  - Added `by_createdAt` / `games.by_status` indexes (`convex/schema.ts`) and replaced unbounded `.collect()` scans in `convex/financial/{solvency,queue,analytics}.ts`, `convex/feedback.ts`, and `convex/admin.ts`.
  - Added `Content-Security-Policy` + `Strict-Transport-Security` headers (`next.config.ts`), masked production error boundary details (`src/app/error.tsx` & portal boundaries), added `looksLikeConvexId` guard (`src/app/(protected)/tournaments/[id]/page.tsx`), deduped telemetry blur listeners (`src/hooks/use-fair-play-telemetry.ts`), and optimized large media (`study-library.png` -> `study-library.jpg` `311,029` B, `park.jpg` `432,685` B, `study.jpg` `311,932` B, `abay-chess-logo.png` `132,949` B).
  - Executed Gate A3 dependency upgrades (`next@16.4.6`, `eslint-config-next@16.4.6`, `@clerk/nextjs@^7.10.11`, `ai@^7.0.186`, `@ai-sdk/*`, `eve@^0.91.0`, `zod@^4.6.7`, `vitest@^5.1.2`, pnpm overrides in `pnpm-workspace.yaml`), fixed `eve-agent.ts` for `eve@0.91.0`, and eliminated all **311 ESLint errors**.

---

## Phase 3: Post-Remediation Verification Results (Observed Dec 1, 2026)

| Check | Command Run | Final Result | Observed Evidence |
| :--- | :--- | :--- | :--- |
| TypeScript | `pnpm exec tsc --noEmit` | **PASS** | `TSC_EXIT=0` (`0` errors) |
| ESLint | `pnpm run lint` | **PASS** | `LINT_EXIT=0` (`0` errors, `219` warnings) |
| Unit / Mock Integration | `pnpm exec vitest run` | **PASS** | `VITEST_EXIT=0` (`99` test files passed, `996` tests passed, `0` failed, `102.07s`) |
| Production Build | `pnpm run build` | **PASS** | `BUILD_EXIT=0` (`Next.js 16.4.6 Turbopack`, `32/32` static pages) |
| Production Dependencies | `pnpm audit --prod` | **PASS** | `AUDIT_PROD_EXIT=0` (`No known vulnerabilities found`) |
| All Dependencies | `pnpm audit` | **1 MODERATE (dev-only)** | Down from `90` (`4` crit/`26` high) to `1` moderate (`minimatch` in `eslint-config-next`) |
| Playwright E2E (Chromium) | Targeted `e2e/public.spec.ts` + `e2e/pro.spec.ts` + `e2e/tutor.spec.ts` vs `next dev` | **4 PASSED / 15 FAILED** | `/play` bounce, `/dev/board3d` WebGL canvas, draw-offer focus layout, `ui-kit` passed; `/pro` returns intentional `404`, `/`, `/leaderboard`, and `/dev/game` Tutor/Exit specs reflect pre-existing starter copy/layout changes + cold dev compile timeouts (`37.6s`–`66s`); temporary `test-results`/`playwright-report` cleaned |


---

## Phase 4: Production Bug Fixes, Disabled Features, Stats Separation, Notification Overhaul & Performance — `[COMPLETE]`

### Implemented Changes
- [x] **Navigation & Production Proxy Loop Fix:** Fixed `x-middleware-rewrite` self-proxy infinite hang in `src/proxy.ts` (`normalizeMiddlewareResponse`), added `authStalled` recovery controls in `src/components/auth/profile-completion-gate.tsx`, added `src/lib/__tests__/proxy.test.ts` (`3` tests), and removed eager `prefetch={true}` storms across nav/table/profile components (`friends-menu.tsx`, `brand-logo.tsx`, `board-tile.tsx`, `leaderboard-table.tsx`, `game-history-view.tsx`, `recent-games-table.tsx`, `mode-picker.tsx`, `profile-dashboard.tsx`, `profile-header.tsx`, `nav-links.tsx`, `site-header.tsx`, `auth-nav.tsx`, `player-card.tsx`, `online-now-rail.tsx`).
- [x] **Tournament & Puzzle Temporary Disable (`false` flags, preserved code & DB):** Configured `FEATURE_FLAGS = { tournaments: false, puzzles: false }` (`convex/lib/featureFlags.ts`), added `src/app/feature-paused/page.tsx` + `src/proxy.ts` internal rewrite returning `200 OK` `<FeatureDisabledView>` without auth/500 blockers, gated all 6 `convex/puzzles.ts` and 8 `convex/tournaments.ts` public operations with `assertFeatureEnabled`, and preserved schemas/source/rows.
- [x] **Separated Homepage Game Stats:** Implemented `convex/lib/gameStats.ts`, O(1) `siteStats` schema + incremental maintenance (`convex/stats.ts`, `convex/games.ts`, `convex/challenges.ts`, `convex/queue.ts`), and updated `src/components/landing/landing-stats.tsx` to show separate **Real Money Games**, **Free Games**, and **AI Games** cards; pushed to `dev:fast-oyster-971` and ran `stats:rebuildLandingStats` -> `{ realMoneyGames: 58, freeGames: 15, aiGames: 54, localGames: 4, gamesPlayed: 131, unclassifiedGames: 0, excludedGames: 0, truncated: false }`.
- [x] **Notifications, Expiry & Rematch Permanently Fixed:** Added server challenge/rematch expiration + atomic escrow refunds (`convex/lib/challengeLifecycle.ts`, `convex/challenges.ts`), expanded notification schemas/validators & `openNotification` / `respondToChallengeNotification` / `respondToFriendNotification` (`convex/notifications.ts`, `convex/friends.ts`, `convex/lib/notify.ts`), shared client state (`src/lib/notifications-ui.ts`), updated UI menus/dialogs (`notifications-menu.tsx`, `notifications-view.tsx`, `game-result-dialog.tsx`), and wallet transaction deep-linking (`wallet-view.tsx`).
- [x] **Performance Optimization:** Deferred desktop 3D showcase loading (`src/components/landing/hero-board.tsx`), added showcase visibility pausing (`src/components/board3d/board-3d.tsx`), and decoupled hero room transitions via `useDeferredValue` (`src/components/landing/hero.tsx`).

### Final Post-Edit Verification Results (Observed Dec 1, 2026)

| Check | Command Run | Result | Observed Details |
| :--- | :--- | :--- | :--- |
| TypeScript Check | `.\node_modules\.bin\tsc.cmd --noEmit` | **PASS** | Exit `0` (`0` errors) |
| ESLint Check | `pnpm run lint` | **PASS** | Exit `0` (`0` errors, `219` warnings) |
| Unit & Backend Test Suite | `.\node_modules\.bin\vitest.cmd run` | **PASS** | `101` files passed, `1006` tests passed (`0` failed, `0` skipped, `105.87s`) |
| Eve Production Build | `.\node_modules\.bin\eve.cmd build` | **PASS** | Exit `0` (`11.2 MB` Nitro server build in `.eve`/`.output`) |
| Next.js Production Build | `.\node_modules\.bin\next.cmd build` | **PASS** | Exit `0` (`44/44` static/SSG pages + dynamic routes + `ƒ Proxy (Middleware)`) |
| Desktop Browser (`next start`) | Headless Chromium `1280x800` via `verify_production.mjs` | **PASS** | `/` `LCP 724ms`, `CLS 0`, `maxLongTask 816ms`, `maxInp 904ms`, `backLatency 33ms`, `scrollWidth 1280/1280`; stats `58 / 15 / 54`; `/puzzles`, `/tournaments`, `/tournaments/test123` `200 OK` `"Temporarily Unavailable"`; `/play?mode=ai`, `/notifications`, `/wallet?tab=history` redirected cleanly to `/sign-in`; `0` console errors |
| Android Mobile (`next start`) | Headless Chromium `Pixel 5` (`393x851`, touch/mobile) via `verify_production.mjs` | **PASS** | `LCP 4736ms` (cold), `CLS 0.0655`, `maxInp 456ms`, `roomClick 168ms`, `backLatency 30ms`, `scrollWidth 393/393`; stats `58 / 15 / 54`; disabled routes `231–901ms` (`200 OK`); protected routes `229–597ms` to `/sign-in`; `0` console errors |

### Deployment Note (Production Convex Cloud)
- Convex functions, schema (`siteStats`, `challenges.expiresAt`, notification fields/indexes), and `stats:rebuildLandingStats` are deployed and rebuilt on `https://fast-oyster-971.convex.cloud` (configured on Vercel Production `chess-game`).

---

## Phase 5: Live `www.abaychess.com` Performance & Navigation Hardening — `[IMPLEMENTED & VERIFIED LOCALLY]`

### Implemented Changes
- [x] **Eliminated `/` Client Bundle Bloat:** Switched public/landing/leaderboard/error callers to direct `@/components/ui-kit/*` leaf imports, moved `<TooltipProvider>` out of `src/app/layout.tsx` into `(protected)/layout.tsx` and `src/app/dev/layout.tsx`, lazy-loaded signed-in header menus via `src/components/nav/signed-in-menus.tsx`, and extracted `src/components/landing/footer-auth-links.tsx` so `LandingFooter` is a Server Component.
- [x] **Eliminated Prefetch Storm, `/_next/image` Emblem Delay & Added `loading.tsx` Shells:** Added `prefetch={false}` on nav/hero/landing/footer/disabled links, created pre-sized `public/images/brand/abay-chess-emblem-96.png` (`10,821 B`, `unoptimized`), and added `loading.tsx` skeletons on `/leaderboard`, `/online-chess`, `/ai-chess`, `/ethiopia`, `/guides`, and `/(protected)`.
- [x] **Non-Blocking Hero 3D Showcase Scheduling:** Updated `src/components/landing/hero-board.tsx` and `src/components/landing/room-switcher.tsx` to wait for `window` `load` + `2600ms` + idle, cancel pending 3D startup on navigation clicks, and trigger promptly on explicit room-switcher intent (`abay:hero-3d-intent`).

### Local Verification Summary
- `tsc --noEmit`: Exit `0` (`0` errors)
- `pnpm run lint`: Exit `0` (`0` errors, `219` warnings)
- `vitest run`: `101` test files passed, `1007` tests passed (`0` failed, `0` skipped, `71.50s`)
- `next build`: Exit `0` (`44/44` static/SSG pages; `/` scripts reduced `28 -> 23`, local JS `1,365 KB -> 1,089.0 KB`)
- Local `next start` (`verify_production.mjs`):
  - Desktop `1280x800`: `PASS` (`DCL=1528ms`, `clickAfterDCL=2001ms`, `clickAfterLoad=91ms`, `0` overflow, `0` console/page/5xx errors)
  - Android Mobile `Pixel 5`: `PASS` (`DCL=688ms`, `clickAfterDCL=880ms`, `clickAfterLoad=81ms`, `0` overflow, `0` console/page/5xx errors)

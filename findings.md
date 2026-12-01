# Abay Chess — Complete Engineering Codebase Audit Findings

> **Platform:** Abay Chess (`https://abaychess.com`)  
> **Audit Scope:** Full-stack Next.js `16.4.6`, React `19.2.8`, Clerk (`^7.10.11`), Convex (`^1.45.0`), Stockfish WASM / Eve AI (`^0.91.0`), Financial Ledger, Payment Rails (Verify.et / Manual / Retired Chapa), Multiplayer Chess, Admin/Owner Portals, Security Headers, Performance, Dependencies.  
> **Audit Window:** November 30 – December 1, 2026

---

## 1. Platform Architecture & Verification Snapshot

| Layer | Technology & Key Files |
| :--- | :--- |
| **Frontend Framework** | Next.js `16.4.6` (App Router, `reactCompiler: true`, `withEve(nextConfig)` in `next.config.ts`), React `19.2.8`, Tailwind CSS, Black-and-Gold design system |
| **Auth & Routing** | Clerk (`^7.10.11`), `src/proxy.ts` (`clerkMiddleware`), JWT template `"convex"`, `convex/auth.config.ts`, `convex/lib/auth.ts`, `convex/staff.ts` (`staffAccounts`) |
| **Backend & DB** | Convex `^1.45.0`, schema in `convex/schema.ts` (including `staffAccounts`, `siteStats`, `financial*`, `journal*`, `durableQueue`), scheduled crons in `convex/crons.ts` |
| **Chess Engine & AI** | `chess.js` server move validation (`convex/lib/chess.ts`, `convex/games.ts`), Stockfish WASM (`sf18` `7,295,411` bytes + `sf11` fallback in `src/lib/engine/stockfish-client.ts`), Eve AI (`agent/agent.ts`, `src/app/api/ai/_lib/eve-agent.ts`, `/api/ai/{move,hint}`, `/api/tutor`) |
| **Financial & Payments** | `wallets`, `deposits`, `withdrawals`, `financialLedger`, `commissions`, `financialDeposits`, `financialWithdrawals`, 17-account double-entry GL (`accounts`, `journalTransactions`, `journalPostings`, `playerBalances`, `ownerPayoutRequests`, `providerTariffs`, `durableQueue`) |
| **Payment Rails** | Verify.et automated P2P verification (`src/lib/payments/verify-et/client.ts`, `/api/finance/deposit/verify-et`, `/api/finance/webhook/verify-et`), manual admin deposit/withdrawal review, retired Chapa webhook (`410 Gone` in `/api/chapa/webhook`) |

### Verification Delta (Baseline Nov 30 vs Post-Remediation Dec 1, 2026)

| Check | Baseline (Nov 30) | Post-Remediation (Dec 1) | Details |
| :--- | :--- | :--- | :--- |
| `pnpm run lint` (`eslint`) | **FAIL** (`311` errors, `234` warnings) | **PASS** (`0` errors, `219` warnings) | All React Compiler hook violations, `prefer-const`, and `no-explicit-any` errors eliminated |
| `pnpm exec tsc --noEmit` | **PASS** (`0` errors; prior to strict typing changes) | **PASS** (`0` errors) | Caught and fixed `owner-solvency-card.tsx` GL/payout mismatches, `eve-agent.ts` v0.91.0 API, `wallet-view.tsx` `DatePreset`, `hero-board.tsx` timer |
| `pnpm test` (`vitest run`) | **PASS** (`93` files, `971` tests) | **PASS** (`99` files, `996` tests) | Mocked `convex-test`/node suite; `0` failed, `0` skipped |
| `pnpm run build` | **PASS** (Next `16.3.4`) | **PASS** (Next `16.4.6` Turbopack) | Exit `0`, `32/32` static pages generated cleanly |
| `pnpm audit --prod` | **FAIL** (part of `90` total CVEs) | **PASS** (`0` vulnerabilities) | `No known vulnerabilities found` in production dependency tree |
| `pnpm audit` (all deps) | **FAIL** (`90` vulns: `4` crit, `26` high, `51` mod, `9` low) | **1 moderate** (dev-only) | Remaining: `minimatch` inside `eslint-config-next` |
| Playwright E2E | **NOT VERIFIED** | **PARTIAL / STALE SPECS** | Targeted Chromium run: `4` passed (`/play` bounce, `/dev/board3d`, draw-offer focus layout, `ui-kit`); `15` failed due to disabled `/pro` (`404`), removed Tutor panel in `/dev/game`, `Exit` button copy, and cold dev compile timeouts (`37.6s`–`66s`) |

---

## 2. CRITICAL Findings & Remediation Outcomes

### FIN-01 `[MITIGATED]` Verify.et Webhook Authentication
- **Files:** `src/app/api/finance/webhook/verify-et/route.ts`, `convex/deposits.ts`
- **Original Issue:** `POST /api/finance/webhook/verify-et` accepted unauthenticated JSON webhooks without verifying caller authenticity and injected server secrets into Convex.
- **Remediation Implemented:** Enforced 512 KB payload limit (`413`), mandatory `VERIFY_ET_WEBHOOK_SECRET` configuration (`503` if unset), and dual HMAC-SHA256 (`verifyHmacSha256Hex`) or constant-time shared secret (`timingSafeEqualStrings`) verification (`401` on failure) before calling Convex.

### FIN-02 `[MITIGATED]` Client Self-Credit Bypass in `convex/deposits.ts:autoCreditVerifyEt`
- **File:** `convex/deposits.ts` (`autoCreditVerifyEt`, `prepareVerifyEtCheck`)
- **Original Issue:** `autoCreditVerifyEt` fell back to user-scoped self-crediting when `webhookSecret` was omitted from browser WebSocket calls.
- **Remediation Implemented:** `autoCreditVerifyEt` unconditionally calls `assertValidServerSecret(args.webhookSecret, ["VERIFY_ET_WEBHOOK_SECRET", "EVE_SERVER_SECRET"])` and validates non-empty uniqueness of `transactionReference` and positive finite amounts. Client deposit checks run through `prepareVerifyEtCheck` (enforcing ownership, pending status, wallet freeze state, and `10/min` rate limit).

### FIN-03 `[MITIGATED]` Public Unauthenticated Self-Crediting in `convex/chapaPayments.ts`
- **File:** `convex/chapaPayments.ts` (`createPendingFromServer`, `finalizeFromServer`)
- **Original Issue:** Public mutations accepted unauthenticated `args.clerkId` / omitted auth and credited `availableBalance` without ledger or santim sync.
- **Remediation Implemented:** Converted `createPendingFromServer` and `finalizeFromServer` to `internalMutation` so browser/WebSocket callers cannot invoke them.

### FIN-04 `[MITIGATED]` Unauthenticated Canonical Financial & Queue Mutations (`convex/financial/*`)
- **Files:** `convex/financial/{deposits,withdrawals,escrow,games,queue}.ts`
- **Remediation Implemented:**
  - `convex/financial/deposits.ts`: Converted server-driven `createPendingDeposit` and `creditVerifiedDeposit` to `internalMutation`; removed insecure non-production admin skips.
  - `convex/financial/withdrawals.ts`: `reserveWithdrawal` authenticates caller via `requirePlayer(ctx)`, rate-limits (`3/min`), enforces integer santims and `totalReservedSantims === requestedAmountSantims + providerFeeSantims`; internal lifecycle steps locked down.
  - `convex/financial/escrow.ts`, `convex/financial/games.ts`, `convex/financial/queue.ts`: Converted settlement, refund (`refundMatchStake`), and queue worker operations (`enqueueTask`, `acquireNextQueueTask`) to `internalMutation` / admin-verified access.

### FIN-05 `[MITIGATED]` Negative / `NaN` Withdrawal Exploit & Broken Closure Flow
- **Files:** `convex/withdrawals.ts:request`, `convex/financial/withdrawals.ts:reserveWithdrawal`
- **Original Issue:** `isAccountClosure: true` bypassed `MIN_WITHDRAWAL`, allowing negative or `NaN` amounts to inflate `availableBalance`/`availableSantims`.
- **Remediation Implemented:** Both `convex/withdrawals.ts:request` and `convex/financial/withdrawals.ts:reserveWithdrawal` validate `Number.isFinite(...)` / integer santims `> 0`, reject `cbe_birr` (`ERR_OD04_CBE_BIRR_DISABLED`), check 3-match eligibility (`checkWithdrawalEligibility`), enforce `currentLockedSantims === 0` (`ERR_ACCOUNT_CLOSURE_LOCKED_FUNDS`), and require exact full remaining `availableSantims` on closure (`ERR_ACCOUNT_CLOSURE_FULL_BALANCE`).

### FIN-06 `[MITIGATED]` Chapa Webhook Bypass, Hardcoded Secret & Stale Cloud URL Fallbacks
- **Files:** `src/app/api/chapa/*`, `src/app/api/finance/webhook/chapa/route.ts`, `src/lib/payments/chapa/{adapter,client}.ts`, `src/lib/security/server.ts`
- **Remediation Implemented:** `src/app/api/chapa/webhook/route.ts` retired with HTTP `410 Gone`; removed hardcoded `CHASECK_TEST-*` fallback and stale `fast-oyster-971.convex.cloud` URLs; centralized strict `getRequiredConvexUrl()` resolution.

### FIN-07 `[MITIGATED]` Verify.et Receiver Verification Default & Rate Limiting
- **File:** `src/app/api/finance/deposit/verify-et/route.ts`
- **Remediation Implemented:** Defaulted `ENFORCE_RECEIVER_MATCH = process.env.ENFORCE_RECEIVER_MATCH !== "false"` (strict match enforced unless explicitly `"false"`), requires Clerk auth + `VERIFY_ET_WEBHOOK_SECRET`/`EVE_SERVER_SECRET` (`503` if missing), blocks `cbe_birr` (`400`), checks exact net ETB in santims, matches sender name/phone when exposed by bank, and runs `prepareVerifyEtCheck` rate limit (`10/min`) before external Verify.et requests.

### SEC-01 `[MITIGATED]` Unauthenticated Email Relay & HTML Injection
- **File:** `src/app/api/notifications/email/route.ts`
- **Remediation Implemented:** Enforces configured `NOTIFICATION_SECRET`/`EVE_SERVER_SECRET` (`503` if unset) via constant-time Bearer validation (`401` on mismatch), validates email regex and required fields (`400`), escapes HTML via `escapeHtml`, and restricts CTA URLs via `resolveSafeAppUrl`.

### SEC-02 `[MITIGATED]` Public Setup, Storage, Rate-Limit & Seed Mutations
- **Files:** `convex/players.ts` (`setupOwnerAccount` -> `internalMutation` reading `process.env.OWNER_EMAIL`), `convex/storage.ts` (`generateUploadUrl` requires `requirePlayer`; `getUrl`/`getFileUrl` require `requireAdmin`), `convex/rateLimit.ts` (`checkAndConsume` -> `internalMutation`), `convex/tournaments.ts`, `convex/puzzles.ts`, `convex/achievements.ts`.
- **Feature Disabled Defense-in-Depth:** Additionally, `convex/lib/featureFlags.ts` (`FEATURE_FLAGS = { tournaments: false, puzzles: false }`) enforces `assertFeatureEnabled(...)` (`feature-disabled`) on Tournaments & Puzzles Convex handlers, tested in `src/lib/__tests__/feature-flags.test.ts`.

### FIN-08 `[MITIGATED]` Dual-Balance Santims & Ledger Drift Bugs + UI Solvency Fixes
- **Fixes Verified:**
  1. `convex/queue.ts:pair` expiry refund updates `availableSantims` + `availableBalance`, `lockedSantims` + `lockedBalance`, and posts `match_unlock` via `postLedgerEntry` with idempotency key `queue_expire_${entry._id}`.
  2. `convex/fairPlay.ts:takeFairPlayAction("refund")` enforces idempotency key `fairplay_refund_${game._id}_${victimId}`.
  3. `convex/wallets.ts:buyProWithEtb` checks `wallet.status !== "frozen"`, `!wallet.stakingRestricted`, and operates in integer santims.
  4. `convex/lib/games.ts:creditPlatformCommission` uses `resolvePlatformCommissionPlayer` + `postLedgerEntry` (`platform_commission`) without arbitrary first-player fallback.
  5. `convex/deposits.ts:uploadScreenshot` rejects modifying existing `verify_et` references (`cannot-modify-verify-et-reference`) and rejects duplicate non-failed references (`duplicate-reference`).
  6. **Additional Bug Discovered & Fixed During Strict Typing (`owner-solvency-card.tsx`, `player-detail-drawer.tsx`):** Eliminating `(api as any)` uncovered broken Owner Portal Trial Balance properties (`totalGlobalDebitsSantims` vs `totalDebitsSantims`, `Record` vs `.map()`), wrong `executeOwnerPayoutCanonical` arg keys (`paymentChannel` & `bankStatementReference`), unreachable `"payout_locked"` status comparison (now uses `payoutBlockedReason === "ACTIVE_SUSPENSE_DISCREPANCY"`), and `player-detail-drawer.tsx` comparing ledger `entryType` to invalid `"credit"` instead of canonical `deposit_credit` / `match_payout` / `match_unlock` / `withdrawal_reversal`.

### FIN-09 `[MITIGATED — GATE A1 RESOLVED]` Mutual Draw vs Ordinary Draw Settlement
- **Files:** `convex/lib/games.ts:finalizeGame`, `convex/financial/games.ts:settleMatchMutualDrawCanonical`, `src/app/legal/payments/page.tsx`, `src/app/legal/terms/page.tsx`
- **Verified Implementation:** Approved mutual draw agreements (`endReason === "agreement"`) return `95%` per player and retain `5%` commission per stake (`total = 10%` of one original stake); ordinary chess draws (`stalemate`, `threefold`, `fifty-move`, `insufficient`, etc.) refund `100%` with `0%` commission. Legal pages document both rules consistently.

### INFRA-01 `[MITIGATED]` Dependency CVEs (`pnpm audit`)
- **Files:** `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`
- **Verified Outcome:** Upgraded `next@16.4.6`, `eslint-config-next@16.4.6`, `@ai-sdk/google@^4.0.129`, `@ai-sdk/react@^4.0.191`, `@clerk/nextjs@^7.10.11`, `ai@^7.0.186`, `eve@^0.91.0`, `zod@^4.6.7`, `vitest@^5.1.2`; removed unused `shadcn` CLI; applied transitive `pnpm` overrides in `pnpm-workspace.yaml`. `pnpm audit --prod` reports **0 vulnerabilities** (`No known vulnerabilities found`); full `pnpm audit` reduced from **90** to **1 moderate dev-only advisory** (`minimatch` inside `eslint-config-next`).

---

## 3. HIGH & MEDIUM Findings Summary

### CHESS-01 & CHESS-02 `[MITIGATED]` Clocks, Timeouts, Challenges & Tournaments
- `convex/games.ts:claimTimeout`: Requires `requireParticipant(game, player._id)`, validates real Fischer clock remaining ms (`tickAnchor = game.lastTickAt ?? game.lastMoveAt`, `timer-not-expired` on early claims), and handles insufficient-material timeout draw rules (`determineTimeoutResult`).
- `convex/games.ts:commitMove`: Checks timeout prior to writing final moves onto active game documents.
- `convex/challenges.ts:searchPlayers`: Strips `email` PII (projects only `_id`, `username`, `displayName`, `avatarUrl`, `ratingHuman`).
- `convex/crons.ts`: Added `expire stale challenges` every 1 minute (`internal.challenges.expireStale`).

### ADMIN-01 `[MITIGATED]` Role Separation, PII Audit & CSV Sanitization
- `convex/lib/auth.ts`: Purged hardcoded personal emails/IDs; aligns `resolvePortalPrincipal` & `isStaffOrOwnerIdentity` via `staffAccounts`, `systemConfig`, and configured env variables.
- `src/components/admin/staff-queue-card.tsx`: Awaits real parent `onTogglePii()` callback (backed by audit mutation) before rendering confirmation toast.
- `src/lib/export-csv.ts`: Added `sanitizeCsvCell()` escaping formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r` preceded by `'` and RFC-4180 quote doubling) and updated filename prefix to `abaychess-transactions-*`.
- `src/components/auth/portal-guard.tsx`: Added 8-second `authStalled` recovery UI with sign-out/retry escape hatch.

### INFRA-02 `[MITIGATED]` CSP, HSTS & Error Boundary Sanitization
- `next.config.ts`: Added `Content-Security-Policy` (including `'wasm-unsafe-eval'` and `worker-src 'self' blob:` for Stockfish WASM, plus Clerk, Convex, Cloudflare Turnstile, Verify.et, Vercel Analytics origins) and `Strict-Transport-Security: max-age=63072000; includeSubDomains`.
- `src/app/error.tsx` (+ route error boundaries): Restricts raw `error.message` display strictly to `process.env.NODE_ENV === "development"`, rendering only digest reference in production.

### QUAL-01, DB-01, PERF-01 & UI-01 `[MITIGATED]`
- **Lint & Compiler Quality:** Resolved all 311 ESLint errors (`0` errors, `219` non-blocking warnings remaining; `tsc --noEmit` exits `0`), updated `src/app/api/ai/_lib/eve-agent.ts` for `eve@0.91.0` (`Delivery` removal & clean session delivery typing).
- **Database Bounds & Indexes:** Added `.index("by_createdAt", ...)` & `games.by_status` in `convex/schema.ts` and bounded queries in `convex/financial/{solvency,queue,analytics}.ts`, `convex/feedback.ts`, and `convex/admin.ts`.
- **Media Optimization & UI Cleanup:** Converted `study-library.png` (`2.4 MB` -> removed) to `public/backdrops/study-library.jpg` (`311,029` bytes), optimized `park.jpg` (`432,685` bytes), `study.jpg` (`311,932` bytes), and `abay-chess-logo.png` (`132,949` bytes). Removed `cbe_birr` selectors/copy from wallet & profile forms, moved public receiver constants to `src/lib/payments/public-accounts.ts`, validated `tournaments/[id]` ID format (`looksLikeConvexId`), deduped `window.blur`/`visibilitychange` telemetry, deduplicated header/admin subscriptions, and isolated `TournamentCountdown` ticks.

### Open Residual Verification Items
1. **E2E Spec Drift (`e2e/pro.spec.ts`, `e2e/public.spec.ts`, `e2e/tutor.spec.ts`):** Pre-existing specs assert disabled `/pro`, different landing/leaderboard copy, `"Exit fullscreen"` label (UI now says `"Exit"`), and a `"Tutor"` panel region absent in `/dev/game`.
2. **Production Runtime Configuration:** Live Vercel / Convex Cloud environment variables (`VERIFY_ET_WEBHOOK_SECRET`, `ENFORCE_RECEIVER_MATCH`, `NOTIFICATION_SECRET`, `EVE_SERVER_SECRET`, `OWNER_CLERK_ID`/`ADMIN_CLERK_ID`, `staffAccounts` rows, `stats:rebuildLandingStats`) have not been audited directly against the hosted deployment.


---

## 4. Phase P4 Root-Cause Findings (Navigation, Proxy, Stats, Notifications, Performance)

### PERF-02 / NAV-01 `[FIXED]` Production `next start` Infinite Proxy Loop on `src/proxy.ts`
- **Confirmed Evidence (`next:router-server:*` debug trace + source inspection):** `@clerk/nextjs@7.10.11`'s `decorateRequest()` (`node_modules/@clerk/nextjs/dist/esm/server/utils.js`) converts `NextResponse.next()` (`x-middleware-next: "1"`) into `x-middleware-rewrite: new URL(req.url).href`. Under Next.js `16.4.6` `next start`, Node middleware (`next-server.js`) builds `req.url` from `this.fetchHostname || "localhost"` whereas `resolve-routes.js` compares rewrite targets against `initUrl` (e.g. `127.0.0.1` with `-H 127.0.0.1`). Any origin difference makes `getRelativeURL` keep an absolute `http://localhost:...` URL, triggering `router-server.js` `proxyRequest(...)` back to the same origin in an infinite loop (`0` bytes / request timeout across `/`, `/owner/sign-in`, `/leaderboard`, `/api/*`).
- **Permanent Fix:** Added `normalizeMiddlewareResponse()` in `src/proxy.ts` to convert same-path/same-query `x-middleware-rewrite` responses back to `x-middleware-next: "1"` while preserving `x-middleware-override-headers`, `x-middleware-request-x-clerk-*`, and `x-robots-tag`; verified in `src/lib/__tests__/proxy.test.ts` (`3/3`) and live `next start -H 127.0.0.1` HTTP + Chromium runs.

### FEAT-01 `[FIXED]` Direct Disabled Feature Routes Returning `500` or `/sign-in` Bounce
- **Confirmed Evidence:** `/puzzles` and `/tournaments` reside under `src/app/(protected)/layout.tsx`, which unconditionally runs `await auth()`. Skipping `clerkMiddleware` before route execution raised `Error: Clerk: auth() was called but Clerk can't detect usage of clerkMiddleware()` (`500`), while letting `clerkMiddleware` + `(protected)/layout.tsx` run redirected signed-out visitors to `/sign-in`.
- **Permanent Fix:** Preserved `(protected)/puzzles` and `(protected)/tournaments` pages/components/schemas/records intact (keeping `play-layout.test.tsx` passing), added public `noindex` `src/app/feature-paused/page.tsx`, and internally rewrote disabled `/puzzles(.*)` and `/tournaments(.*)` requests in `src/proxy.ts` using the incoming request host/proto so visitors immediately receive `200 OK` with `<FeatureDisabledView>` without auth stalls or `500` errors.

### STATS-01 `[FIXED]` Homepage Game Statistics Separation & O(1) Aggregation
- **Confirmed Evidence:** `convex/stats.ts` previously exposed aggregate total counts without separating real-money multiplayer, free multiplayer, and AI matches, or guarding against unpaid/cancelled/test records.
- **Permanent Fix:** Created `convex/lib/gameStats.ts` with mutually exclusive categorization (`ai` prioritized over ambiguous flags, excluding `isTest`, `excludedFromStats`, `paymentFailed`, waiting/pending/aborted/cancelled/expired/declined/failed games, and missing second online seats / unfunded escrow), backed by O(1) `siteStats` table updates in `convex/stats.ts` (`recordGameCreatedInStats` / `rebuildLandingStats`). Running `stats:rebuildLandingStats` against `dev:fast-oyster-971` produced `{ realMoneyGames: 58, freeGames: 15, aiGames: 54, localGames: 4, gamesPlayed: 131, unclassifiedGames: 0, excludedGames: 0, truncated: false }`.

### NOTIF-01 `[FIXED]` Expired Rematches, Stale Invitations & Notification Hang States
- **Confirmed Evidence:** Unexpired vs expired challenges and rematches lacked explicit `expiresAt` fields, stale pending rematches blocked or redirected into finished games, friend requests omitted `friendshipId` context, and notification list queries used `.collect()`.
- **Permanent Fix:** Added `challenges.expiresAt`, `vNotificationType` / `vNotificationActionKind` schema extensions (`rematch_*`, `challenge_expired`, `actionKind`, `challengeId`, `gameId`, `parentGameId`, `friendshipId`, `txReference`), atomic server expiry & escrow refunds (`convex/lib/challengeLifecycle.ts`), bounded queries + `openNotification` / `respondToChallengeNotification` / `respondToFriendNotification` (`convex/notifications.ts`), `src/lib/notifications-ui.ts`, interactive menu/page/dialog handling (`notifications-menu.tsx`, `notifications-view.tsx`, `game-result-dialog.tsx`), and wallet `?tab=history&txId=` deep-linking (`wallet-view.tsx`).

### PERF-03 `[FIXED]` Main-Thread 3D Showcase Contention & Prefetch Storms
- **Confirmed Evidence:** Headless Chrome profiling (`next start` + Long Animation Frame API) recorded a `2.4s` synchronous main-thread stall on Desktop `/` during initial 3D showcase WebGL initialization overlapping interactive clicks (`maxInp: 2488ms`, `roomClickMs: 3031ms`) plus eager `prefetch={true}` RSC bursts across header/table components.
- **Permanent Fix:** Removed dense/eager `prefetch={true}` attributes across navigation/table/profile components, deferred desktop `HeroBoard` WebGL probe & `<Board3DLoader>` (`timeout: 2200ms` / `1800ms` fallback + `saveData` guard), paused hidden showcase rendering in `board-3d.tsx`, and wrapped Hero showcase room state transitions in `useDeferredValue` (`hero.tsx`). Post-edit `next start` verification reduced Desktop `maxLongTask` to `816ms` and `maxInp` to `904ms` (`LCP: 724ms`, `CLS: 0`), with Mobile (`Pixel 5`) at `roomClickMs: 168ms`, `CLS: 0.0655`, `0` overflow, and `0` console errors.

---

## 5. Phase P5 Live `www.abaychess.com` Profiling & Permanent Root-Cause Fixes

### PERF-04 `[FIXED]` Live `www.abaychess.com` Cold Bundle Bloat, Link Prefetch Flood & Hero 3D Contention
- **Confirmed Evidence (`curl.exe` + Chromium Playwright traces against live `https://www.abaychess.com/` `dpl_2wqBeePSCSvJWSHwvEVX7d4iKc7X`):**
  - Raw `curl.exe` showed Vercel responses themselves are fast (`www.abaychess.com/` `ttfb=0.555s total=2.553s`; `/leaderboard?_rsc` `ttfb=0.827s total=0.828s size=23056B`), proving slow browser responsiveness was client/browser contention rather than Convex/Vercel server failure.
  - Cold homepage HTML (`176,294` B) shipped `28` prerendered `<script>` tags (`1,365.1 KB` local JS before Clerk chunks), pulling unused game/UI modules (`ActionBar`, `ChatList`, `FocusHud`, `MoveList`, `RoomCard`, `ShortcutsDialog`) through `@/components/ui-kit` barrel imports, `@base-ui/react/tooltip` (`94.4 KB`) globally from `RootLayout`, `FriendsMenu`/`NotificationsMenu`/`BalancePill` unconditionally in guest header JS, `"use client"` `LandingFooter`, and resizing `211,189`-byte `abay-chess-emblem.png` through `/_next/image?w=48&q=75` (`22,440ms` stalled/aborted in `task-1873`).
  - Immediately upon hydration (`+21,100ms` in `task-1899`), `<Link>` without `prefetch={false}` blasted `8+` concurrent `?_rsc=` requests while `HeroBoard` fired `requestIdleCallback({ timeout: 2200 })` right as `/leaderboard` was clicked (`+22,591ms`), downloading Three.js/R3F/GLB/HDRI and hitting `THREE.Clock` / `GPU stall due to ReadPixels` (`+37,900ms`), starving a `0.83s` server `/leaderboard?_rsc` response to `15,083ms` (`+45,107ms` route commit without any `loading.tsx` skeleton).
- **Permanent Fixes Applied:**
  - Replaced `@/components/ui-kit` barrel imports with direct leaf imports across landing, public routes, error/not-found boundaries, `leaderboard-table.tsx`, and `feature-disabled-view.tsx`.
  - Moved `<TooltipProvider>` out of `src/app/layout.tsx` into `src/app/(protected)/layout.tsx` and `src/app/dev/layout.tsx`.
  - Split signed-in header controls (`FriendsMenu`, `NotificationsMenu`, `BalancePill`, `MobileAccountMenu`) into `next/dynamic({ ssr: false })` `src/components/nav/signed-in-menus.tsx`; extracted `"use client"` `FooterAuthLinks` so `LandingFooter` is a Server Component.
  - Added `public/images/brand/abay-chess-emblem-96.png` (`10,821 B`, `unoptimized` on compact `<BrandLogo>` variants), added `prefetch={false}` on nav/hero/landing/footer links, added App Router `loading.tsx` skeletons (`leaderboard`, `online-chess`, `ai-chess`, `ethiopia`, `guides`, `(protected)`), and gated `HeroBoard` 3D upgrade on `window` `load` + `2600ms` idle + cancel-on-nav-click (`abay:hero-3d-intent` on room interaction).
- **Observed Post-Edit Build Result:** Homepage prerendered script count dropped from `28` (`1,365 KB`) to `23` (`1,089.0 KB`), with zero unused game primitives, `@base-ui/react/tooltip`, `FriendsMenu`, `NotificationsMenu`, or `LandingFooter` in `page_client-reference-manifest.js`. Local `next start` `verify_production.mjs` measured `clickAfterLoad=91ms` (Desktop) and `clickAfterLoad=81ms` (Android Mobile `Pixel 5`).

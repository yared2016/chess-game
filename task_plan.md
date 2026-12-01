# Abay Chess — Production Hardening & Audit Remediation Plan

> **Platform:** Abay Chess (`https://abaychess.com`)  
> **Audit Date:** November 30 – December 1, 2026  
> **Baseline Commit:** `main` @ `1f994b3`  
> **Status:** Codebase & dependency remediations implemented and verified locally; live deployment env vars and starter E2E spec synchronization remain as final go-live gates.

---

## 1. Mission & Non-Negotiable Constraints

1. **Preserve architecture & branding:** Harden the existing Next.js 16 + React 19 + Clerk + Convex + Eve/AI SDK + Stockfish platform and its black-and-gold "The Study" UI without unnecessary redesign.
2. **Preserve approved financial rules:**
   - **Normal decisive win:** Combined pot = `2 × stake`; Platform commission = `10%` of gross pot; Winner receives `90%` of gross pot (`100 + 100 = 200 ETB` → Platform `20 ETB`, Winner `180 ETB`).
   - **Approved mutual draw:** Each player receives `95%` of original stake; Platform retains `5%` of each stake (`10%` of one original stake = `10 ETB` on `100 + 100 ETB`). Ordinary chess draws (`stalemate`, `threefold`, `fifty-move`, `insufficient`, `timeout_vs_insufficient_material`) **must NOT** apply this rule (`100%` refund / `0%` commission).
3. **Minor-unit accounting invariant:** Financial arithmetic and ledger entries remain authoritative server-side in integer santims (`1 ETB = 100 santims`) with atomic idempotency keys.

---

## 2. Resolved Approval Gates (Approved by User)

- **[Gate A1 — Mutual Draw Settlement Rule (`APPROVED & IMPLEMENTED`)]:** Activated approved **Mutual Draw (`agreement`)** settlement (`95%` refund per player, `5%` commission per stake = `10%` of one original stake) in `convex/lib/games.ts:finalizeGame` and `convex/financial/games.ts:settleMatchMutualDrawCanonical`, while keeping ordinary chess draws at `100%` refund / `0%` commission (`settleMatchOrganicDrawCanonical`), and updated `/legal/payments` + `/legal/terms`.
- **[Gate A2 — Legacy Financial Surface & `cbe_birr` Retirement (`APPROVED & IMPLEMENTED`)]:** Retired/locked down legacy Chapa routes (`/api/chapa/*`, `/api/finance/webhook/chapa`), converted internal financial/queue/setup endpoints (`convex/chapaPayments.ts`, `convex/financial/{deposits,withdrawals,escrow,games,queue}.ts`, `convex/players.ts:setupOwnerAccount`) to `internalMutation`/`internalQuery` or verified admin/player gates, removed UI `cbe_birr` selectors/copy across deposit/withdraw/profile flows, and centralized public receiver constants in `src/lib/payments/public-accounts.ts`.
- **[Gate A3 — Framework & Dependency Upgrades (`APPROVED & IMPLEMENTED`)]:** Upgraded `next` & `eslint-config-next` to `16.4.6`, upgraded `ai`, `@ai-sdk/google`, `@ai-sdk/react`, `@clerk/nextjs`, `eve`, `zod`, `vitest`, removed unused `shadcn` CLI package, and applied transitive pnpm `overrides` in `pnpm-workspace.yaml` (`0` runtime vulnerabilities in `pnpm audit --prod`).
- **[Gate A4 — Owner/Admin Identity Cleanup (`APPROVED & IMPLEMENTED`)]:** Removed hardcoded personal owner/admin emails and IDs (`OWNER_EMAILS`, `ADMIN_EMAILS`) from `convex/lib/auth.ts`, unified `resolvePortalPrincipal` / `isStaffOrOwnerIdentity` around `staffAccounts`, `systemConfig`, `OWNER_CLERK_ID`, `ADMIN_CLERK_ID`, and `OWNER_EMAIL` / `OWNER_EMAILS` env vars.

---

## 3. Executed Remediation Phases (`COMPLETE` on Branch Working Tree)

### Phase P0 — Critical Security & Financial Exploit Remediation `[DONE]`
1. **Verify.et Webhook & Client Bypass Closed:**
   - `src/app/api/finance/webhook/verify-et/route.ts`: Enforces 512 KB payload cap, HMAC-SHA256 signature (`verifyHmacSha256Hex`) or constant-time header secret (`timingSafeEqualStrings`), returning `503` when `VERIFY_ET_WEBHOOK_SECRET` is unset and `401` on invalid credentials.
   - `convex/deposits.ts:autoCreditVerifyEt`: Unconditionally requires `assertValidServerSecret(args.webhookSecret, ["VERIFY_ET_WEBHOOK_SECRET", "EVE_SERVER_SECRET"])`; pre-check uses authenticated `prepareVerifyEtCheck` with per-player rate limit (`10/min`).
   - `src/app/api/finance/deposit/verify-et/route.ts`: Defaults `ENFORCE_RECEIVER_MATCH` to enforced (`!== "false"`), rejects `cbe_birr` (`400`), checks exact santim amounts, validates server secret (`503`), and verifies deposit ownership + rate limit before contacting Verify.et.
2. **Legacy Financial, Queue, Setup & Email Endpoints Hardened:**
   - Converted internal mutations in `convex/chapaPayments.ts`, `convex/financial/deposits.ts`, `convex/financial/escrow.ts`, `convex/financial/games.ts`, `convex/financial/queue.ts`, `convex/rateLimit.ts`, `convex/players.ts:setupOwnerAccount`, `convex/tournaments.ts:seedTournaments` / `recordMatchResult`, `convex/puzzles.ts:seedPuzzles`, `convex/achievements.ts:triggerCustomAchievement` to `internalMutation` or strict role/server-secret checks.
   - Closed `src/app/api/chapa/webhook/route.ts` (`410 Gone`), protected `src/app/notifications/email` (`src/app/api/notifications/email/route.ts`: mandatory Bearer secret `503`/`401`, HTML entity escaping via `escapeHtml`, safe app URL validation via `resolveSafeAppUrl`), and gated `convex/storage.ts` behind `requirePlayer`/`requireAdmin`.
3. **Withdrawal Validation & Upload Guard:**
   - `convex/withdrawals.ts:request` and `convex/financial/withdrawals.ts:reserveWithdrawal`: Reject non-finite/`<= 0` amounts, enforce santim integer math, enforce full available balance (`amountSantims === currentAvailSantims`) with `currentLockedSantims === 0` on `isAccountClosure`, and reject `cbe_birr`.
   - `convex/deposits.ts:uploadScreenshot`: Blocks mutating `verify_et` references (`cannot-modify-verify-et-reference`) and enforces duplicate-reference checks.

### Phase P1 — Financial Consistency, Mutual Draw & Ledger Reconciliation `[DONE]`
1. Synchronized `availableSantims` / `lockedSantims` / `availableBalance` / `lockedBalance` and immutable ledger/journal records across `convex/queue.ts:pair` (expiry refunds), `convex/fairPlay.ts:takeFairPlayAction("refund")` (idempotency guard), `convex/wallets.ts:buyProWithEtb`, and `convex/lib/games.ts:creditPlatformCommission` (removed random first-player fallback).
2. Implemented Gate A1 mutual-draw vs ordinary-draw settlement in `convex/lib/games.ts:finalizeGame` & `convex/financial/games.ts:settleMatchMutualDrawCanonical`, plus legal disclosure updates in `src/app/legal/payments/page.tsx` & `src/app/legal/terms/page.tsx`.
3. Added `internal.challenges.expireStale` cron in `convex/crons.ts`, fixed Trial Balance & payout parameter bugs uncovered by strict typing in `src/components/admin/owner-solvency-card.tsx`, and added CSV formula-injection escaping (`sanitizeCsvCell`) in `src/lib/export-csv.ts`.

### Phase P2 — Chess Clocks, Matchmaking, Tournaments & Admin Governance `[DONE]`
1. Hardened `convex/games.ts:claimTimeout` (`requireParticipant`, real Fischer clock remaining-ms calculation for timed games and abandonment window for untimed games) and `commitMove` (timeout evaluated before mutating `moves`/`fen`).
2. Stripped PII (`email`) from `convex/challenges.ts:searchPlayers`, enforced active-game/queue cleanup in `challenges`, and gated `convex/tournaments.ts` (plus feature flags in `convex/lib/featureFlags.ts` / `src/lib/feature-flags.ts`).
3. Removed hardcoded owner fallbacks from `convex/lib/auth.ts`, added real `view_pii` audit logging wiring on `StaffQueueCard` unmask toggle, and added `authStalled` recovery UI to `PortalGuard` & `PortalSignIn`.

### Phase P3 — Database Scaling, Code Quality, Security Headers & Assets `[DONE]`
1. Replaced unbounded `.collect()` queries across `convex/financial/solvency.ts`, `convex/financial/queue.ts`, `convex/financial/analytics.ts`, `convex/feedback.ts`, and `convex/admin.ts` with indexed queries and `.take(...)` bounds + new schema indexes in `convex/schema.ts`.
2. Fixed all **311 baseline ESLint errors** (including React Compiler `rules-of-hooks`, `set-state-in-effect`, impure render calls, `prefer-const`, and all `no-explicit-any` errors) down to **0 errors** across the entire codebase, plus resolved `eve@0.91.0` compatibility in `src/app/api/ai/_lib/eve-agent.ts`.
3. Added `Content-Security-Policy` and `Strict-Transport-Security` headers in `next.config.ts`, masked raw error messages in production across error boundaries, added `looksLikeConvexId` validation in `/tournaments/[id]/page.tsx`, deduplicated header/admin Convex subscriptions, isolated `TournamentCountdown` ticker, fixed `useFairPlayTelemetry` double-blur counting, and compressed/resized oversized backdrop/brand images (~4.9 MB / ~80.8% reduction on optimized static media).

---

## 4. Remaining Go-Live Actions (Operational & E2E Follow-Up)
1. **Stage & Commit Working Tree Changes:** Commit audited changes logically on `main`.
2. **Production Deployment & Env Verification (`abaychess.com` + Convex Cloud):** Configure/verify `VERIFY_ET_WEBHOOK_SECRET`, `ENFORCE_RECEIVER_MATCH` (unset or `true`), `NOTIFICATION_SECRET`, `EVE_SERVER_SECRET`, `CLERK_JWT_ISSUER_DOMAIN`, `OWNER_CLERK_ID` / `ADMIN_CLERK_ID`, live `staffAccounts` records, and execute `convex deploy` + `stats:rebuildLandingStats`.
3. **E2E Spec Alignment (`Optional Test Maintenance`):** Update pre-existing Castle starter E2E specs (`e2e/public.spec.ts`, `e2e/pro.spec.ts`, `e2e/tutor.spec.ts`) if `/pro` remains retired (`notFound()`) and Tutor UI stays detached from `/dev/game`.


---

## 5. Phase P4 — Navigation, Proxy, Disabled Features, Separated Stats, Notifications & Performance `[DONE]`

1. **Navigation, Proxy Self-Rewrite Loop & Auth Gate Recovery (`PART 2`):**
   - Identified and permanently eliminated `@clerk/nextjs@7.10.11` + Next.js 16.4.6 `next start` infinite self-proxy hang caused by cross-origin mismatch between `x-middleware-rewrite` (`localhost`) and `initUrl` (`127.0.0.1` / loopback / reverse-proxy host) in `src/proxy.ts` (`normalizeMiddlewareResponse`).
   - Added 6-second `authStalled` recovery UI (`Reload page`, `Sign in again`, `Return Home`) in `src/components/auth/profile-completion-gate.tsx`.
   - Removed eager `prefetch={true}` storms across navigation links, tables, lists, and popovers (`nav-links.tsx`, `site-header.tsx`, `auth-nav.tsx`, `friends-menu.tsx`, `brand-logo.tsx`, `board-tile.tsx`, `leaderboard-table.tsx`, `game-history-view.tsx`, `recent-games-table.tsx`, `player-card.tsx`, `online-now-rail.tsx`, `mode-picker.tsx`, `profile-dashboard.tsx`, `profile-header.tsx`).
2. **Temporary Feature Disabling Without Code or Data Deletion (`PART 3`):**
   - Kept `FEATURE_FLAGS = { tournaments: false, puzzles: false }` in `convex/lib/featureFlags.ts` (`isFeatureEnabled`, `assertFeatureEnabled`), hiding entry points across UI menus/shortcuts and blocking backend `convex/puzzles.ts` (6 endpoints) and `convex/tournaments.ts` (8 endpoints) with `"feature-disabled"` while preserving schemas, views, and existing records.
   - Added public `noindex` `/feature-paused` route (`src/app/feature-paused/page.tsx`) and internal rewrite in `src/proxy.ts` for disabled `/puzzles(.*)` and `/tournaments(.*)` direct requests so visitors see `<FeatureDisabledView>` (`200 OK`) immediately instead of `/sign-in` bounces or `500` `clerkMiddleware` errors from `(protected)/layout.tsx`.
3. **Separated Homepage Statistics (`PART 4`):**
   - Implemented mutually exclusive classification in `convex/lib/gameStats.ts` (`classifyGameCategory`, `aggregateGameCategories`, `applyGameCategory`) and O(1) `siteStats` tracking in `convex/stats.ts` + creation mutations (`convex/games.ts`, `convex/challenges.ts`, `convex/queue.ts`).
   - Updated `src/components/landing/landing-stats.tsx` to display **Real Money Games**, **Free Games**, and **AI Games** cards with live match reconciliation.
4. **Notification, Expiry, Rematch & Deep-Link Overhaul (`PART 5`):**
   - Added server-enforced challenge/rematch expiration (`challenges.expiresAt`, `convex/lib/challengeLifecycle.ts`), atomic stake refunds on expiration, idempotent rematch creation in `convex/challenges.ts`, expanded notification metadata & bounded queries in `convex/notifications.ts`, live client state resolution (`src/lib/notifications-ui.ts`), interactive notifications UI (`notifications-menu.tsx`, `notifications-view.tsx`, `game-result-dialog.tsx`), and wallet transaction deep-linking (`wallet-view.tsx`).
5. **Performance & Responsiveness Optimization (`PART 6`):**
   - Deferred desktop hero 3D WebGL probe and `<Board3DLoader>` initialization (`2200ms` idle callback / `1800ms` timer + `saveData` guard in `hero-board.tsx`), added tab-visibility canvas pausing in `board-3d.tsx`, and decoupled hero room selection (`value`) from 3D showcase rendering (`useDeferredValue` in `hero.tsx`).

---

## 6. Phase P5 — Live `www.abaychess.com` Bundle Trim, Non-Blocking 3D Scheduling & Instant Route Shells `[DONE]`

1. **Eliminated Unused Game UI & Tooltip JS from Public `/` Cold Load:**
   - Replaced barrel `@/components/ui-kit` imports across public pages, landing components, `leaderboard-table.tsx`, `feature-disabled-view.tsx`, `error.tsx`, and `not-found.tsx` with direct leaf imports, keeping `ActionBar`, `ChatList`, `FocusHud`, `MoveList`, `RoomCard`, and `ShortcutsDialog` out of `/` client bundles.
   - Scoped `<TooltipProvider>` (`@base-ui/react/tooltip`, `94.4 KB`) to `(protected)/layout.tsx` and `src/app/dev/layout.tsx` instead of `src/app/layout.tsx`.
   - Split signed-in header menus (`FriendsMenu`, `NotificationsMenu`, `BalancePill`, `MobileAccountMenu`) into lazy-loaded `src/components/nav/signed-in-menus.tsx` via `next/dynamic({ ssr: false })` inside `src/components/nav/auth-nav.tsx`.
   - Converted `LandingFooter` into a Server Component backed by tiny `"use client"` `FooterAuthLinks`.
2. **Stopped Prefetch Storms & Slow `/_next/image` Emblem Resizing:**
   - Added `prefetch={false}` across nav/hero/landing/footer/leaderboard/disabled-view links and added instant route `loading.tsx` skeletons (`leaderboard`, `online-chess`, `ai-chess`, `ethiopia`, `guides`, `(protected)`).
   - Added pre-sized `public/images/brand/abay-chess-emblem-96.png` (`10,821` B vs `211,189` B) with `unoptimized` on compact `<BrandLogo>` variants.
3. **Prevented Hero 3D Showcase Startup from Competing with Navigation:**
   - Updated `HeroBoard` to wait until `window` `load` + `2600ms` + `requestIdleCallback`, trigger promptly on room-switcher interaction (`abay:hero-3d-intent`), and cancel immediately on non-hash link clicks.

# Abay Chess — Engineering Overhaul Audit Findings (2026-11-29)

**Rollback Point:** `git tag pre-overhaul-baseline` at commit `9c8d11a`  
**Stack:** Next.js `16.3.4` (App Router + Turbopack + `reactCompiler: true`), React `19.2.8`, Clerk `^7.9.1`, Convex `^1.45.0` (49 tables), Three.js / R3F / drei / postprocessing, Stockfish (`sf18` + `sf11` fallback), `@convex-dev/agent` / Eve `^0.52.4`.

---

## 1. Root Cause: Top White/Green Loading Bar (Phase 3)

- **Exact Source:** `<NavigationProgress />` in `src/components/providers/navigation-progress.tsx:6-92`, mounted globally in `src/app/layout.tsx:124`.
- **Mechanism & Bugs:**
  - Attaches a document-level capturing click listener (`navigation-progress.tsx:57`, `{ capture: true }`) on every `<a>` click.
  - Renders a `fixed top-0 left-0 right-0 z-[99999] h-[3px]` bar using `bg-primary` (`shadow-[0_0_8px_var(--primary)]`) — appearing white/sage-green across themes.
  - Checks `e.defaultPrevented` at **capture** time before React bubble handlers (modals/tabs/buttons inside links) can call `preventDefault()`, causing synthetic progress ticks (`25% -> 50% -> 75% -> 90%`) to freeze if no route change occurs.
  - Observed live (`hasProgressBarDuringNav: 1`) during client route transitions on `https://abaychess.com`.
- **Solution (Severity: High):** Fix actual navigation delays (below), then remove `<NavigationProgress />` from `src/app/layout.tsx` and retire `src/components/providers/navigation-progress.tsx` without masking slow routes with CSS.

---

## 2. Root Causes: Navigation Freezing, Delays & Heavy JS (Phases 4 & 6)

### Baseline Measurements (Live `https://abaychess.com`, Edge 1440×900, Commit `9c8d11a`)
- `/` (`home-desktop`): `ttfbMs: 92`, `domInteractiveMs: 3053`, `loadEventMs: 3529`, `fcpMs: 4120`, `cls: 0`, `scriptCount: 28`
- `/` -> `/leaderboard` navigation during hydration: **`4,893 ms`** (`859 ms` after `networkidle`)
- `/leaderboard` direct: `wallMs: 2082`, `ttfbMs: 646`, `fcpMs: 1016`, `cls: 0`, `scriptCount: 26`
- `/legal` direct: `wallMs: 11186`, `ttfbMs: 9926`, `fcpMs: 10196`, `cls: 0` (serverless cold invocation / route compilation pressure)
- Console error observed on `/` flow: `415` response during initial asset/endpoint probing (`0` uncaught `pageerror`s)
- Largest built JS chunks (`.next/static/chunks/`): `1,489.9 KB` (`21__kz_qx9jsn.js` — `three` / R3F / postprocessing), `695.2 KB` (`38hp1eq3a48gu.js`), `280.8 KB` (`2320eegp3911o.css`).

### Verified Delays & Blockers
1. **Sequential Gate Waterfall & Blocking UI (`ProfileCompletionGate` + `usePlayerSync` + `AuthNavLinks`):**
   - `src/app/(protected)/layout.tsx:12-17` wraps every signed-in route in `<ProfileCompletionGate>` (`src/components/auth/profile-completion-gate.tsx:13-76`).
   - `ProfileCompletionGate` subscribes to `api.staff.getPortalSession` FIRST and keeps `api.players.me` skipped (`session && ...` at `:24`), creating a 2-round-trip sequential Convex waterfall while blocking children behind a full-screen spinner (`Checking player credentials...`, `:57-63`).
   - Meanwhile `AuthNavLinks` (`src/components/nav/auth-nav.tsx:37,45`), `AuthActions` (`:385`), `MobileAccountMenu` (`:87`), and `usePlayerSync` (`src/hooks/use-player-sync.ts:15,35`) all run duplicate `getPortalSession` and `players.me` subscriptions (`players.me` only starts conditionally inside `usePlayerSync`, and `auth-nav.tsx` triggers `4` extra Convex subscriptions in the global header).
   - **Backend multiplier (`convex/lib/auth.ts` + `convex/staff.ts`):** `resolvePortalPrincipal` (`convex/lib/auth.ts:126-200`) queries `systemConfig` twice (`:91-94`, `:167-170`), plus `staffAccounts` and `players`. `staff.getPortalSession` (`convex/staff.ts:33-34`) repeats `playerForIdentity` after `resolvePortalPrincipal` already fetched it. `requirePlayer` / `optionalPlayer` execute 3–5 DB reads per query/mutation call.
2. **Double-Hop & Blocking Profile Navigation (`/profile` -> `/profile/[username]`):**
   - `src/app/(protected)/profile/page.tsx:11-29` renders a client redirect spinner waiting for `api.players.me` -> `router.replace('/profile/...')`.
   - `src/app/(protected)/profile/[username]/page.tsx:21` runs `await preloadQuery(api.players.getByUsername, { username })` with **no timeout**, blocking the entire RSC navigation response on a remote Convex HTTP round-trip (compare `game/[id]/page.tsx:28-40` which already added a timeout race).
   - Once `/profile/[username]` mounts, `RecentGamesTable` (`src/components/profile/recent-games-table.tsx:154-173,302`) mounts `RecentGameRowLive`, launching up to **20 N+1 `api.games.get` WebSocket subscriptions** at once!
3. **Eager 1.49 MB Three.js Preloading on `/play`:**
   - `ModePicker` (`src/components/play/mode-picker.tsx:78`) AND `FindMatchPanel` (`src/components/play/find-match-panel.tsx:775`) both call `void preloadBoard3D()` on `/play` mount unconditionally, fetching the ~1.49 MB Three.js/drei/postprocessing chunk (`21__kz_qx9jsn.js`) on initial load even before any match starts (saturating mobile/slow connections during route transitions).
4. **Hard Browser Reload in Hero (`window.location.href = "/play"`):**
   - `src/components/landing/hero-ctas.tsx:35` triggers full document navigation (`window.location.href`) instead of `router.push("/play")`, destroying React state, Clerk context, and Convex WebSocket connection.
5. **Unnecessary Header Re-subscriptions & Unbounded DOM Lists:**
   - `NotificationsMenu` (`src/components/nav/notifications-menu.tsx:70-73`) always fetches up to 30 full notification objects in `SiteHeader` even when its popover is closed (`getUnreadCount` also scans all notifications via `.collect()`).
   - `/wallet` (`wallet-view.tsx` + `ledger-history.tsx` + `chapa-payment-history.tsx`), `/history` (`game-history-view.tsx` fetching 60 games + 60 PGNs + 60 `MiniBoard` SVGs), `/admin`, `/owner`, and `/players` mount large lists (50–100 rows) into the DOM simultaneously.
   - `AdminOverviewSection` & `AdminPortal` (`admin-overview-section.tsx:33-37`, `admin-portal.tsx:39-40`) subscribe to `getPlatformKpis` (12 full-table `.collect()` scans including volatile `userPresence`!) on every heartbeat/game move across the entire platform.

---

## 3. Global Pagination & Convex Performance Findings (Phases 2 & 5)

**Zero** queries in `convex/` currently use native Convex `paginationOptsValidator` / `.paginate(...)`, and **zero** `searchIndex` definitions exist across the 49 tables in `convex/schema.ts`.

### Section-by-Section Gap Summary
| Section | UI File | Convex Query | Current Limit & Bug | Target Strategy (Max 10 / Page) |
|---|---|---|---|---|
| **1. Players List** | `src/components/players/player-search-hub.tsx:130` | `discovery.searchPlayers` (`convex/discovery.ts:279`) | Full-table `players` `.collect()` + `userPresence` `.collect()`, returns up to `30`, no pagination | Add `players` indexes (`by_isFairPlayBanned_and_rating`, `by_rating`) & `searchPlayersPaginated` returning `{ items <= 10, totalCount, page, totalPages, hasMore }`; keep legacy `searchPlayers` intact for tests |
| **2. Recent Games (`/play` & Profile)** | `src/components/play/scoresheet.tsx:213`, `src/components/profile/recent-games-table.tsx:201` | `games.myRecentGames` (`:318`), `games.gamesForProfile` (`:329`) | `/play` shows max `8` with no pages; Profile loads `20` + **20 N+1 `games.get` queries** + includes full `pgn` | Add lightweight summary (`fen`, `lastMove`, `stake`, no `pgn`) + dual-index cursor `listPlayerGamesPaginated` (`numItems: 10`), eliminate `RecentGameRowLive` N+1 |
| **3. Match History & 4. Match Replays** | `src/components/history/game-history-view.tsx:156` | `games.getPlayerGames` (`convex/games.ts:348`) | Fetches `60` games + filters *after* `.take(60)` (hides older matches!); opponent search client-only; bundles 60 PGNs | Use `games.listPlayerGamesPaginated` (`<= 10`/page) with server-side filters & search, exact total count, lazy `getGamePgn` on Copy/Download |
| **5. Tournament Listings & 6. Tournament History** | `src/components/tournaments/tournament-list.tsx:26`, `tournament-arena-view.tsx` | `tournaments.listTournaments` (`:12`), `tournaments.getTournament` (`:41`) | Full-table `.collect()` in `listTournaments` and `tournamentParticipants`; renders all cards & standings | Add `tournaments.listTournamentsPaginated` (`<= 10`/page), `myTournamentHistoryPaginated` / `"completed"` tab `<= 10`, plus `<= 10`/page Standings & Matches on arena detail |
| **7. Transaction History** | `src/components/wallet/wallet-view.tsx:171`, `ledger-history.tsx:26`, `chapa-payment-history.tsx` | `financial/analytics.getTransactions` (`:271`), `ledger.myLedger` (`:74`) | Uses `by_userId` instead of `by_userId_and_createdAt`, ignores `args.status`, loads `100` rows into DOM (`50` in `LedgerHistory`) | Add `getTransactionsPaginated` (`<= 10`/page) + `myLedgerPaginated` (`<= 10`/page) using `by_userId_and_createdAt` desc index & accurate count |
| **8. Admin & Owner Tables** | `admin-finance-ops-section.tsx`, `admin-players-section.tsx`, `admin-feedback-tab.tsx`, `admin-fair-play-tab.tsx`, `admin-finance-tab.tsx`, `owner-payouts-section.tsx`, `owner-governance-section.tsx` | `deposits.listAdminDeposits`, `withdrawals.listAdminWithdrawals`, `admin.getUnifiedTransactions`, `admin.searchPlayers`, `feedback.adminList`, `fairPlay.listFlaggedGames`, `fairPlay.listReports`, `staff.getGovernanceOverview` | `.take(500)` + 1000 N+1 lookups (`getUnifiedTransactions`), `.collect()` (`feedback.adminList`, `getPlatformKpis`), `limit: 80/100` client-sliced; `listAdminDeposits`/`Withdrawals` ignore `by_status` index | Add compound indexes (`by_status_and_createdAt`), build true Convex `.paginate({ numItems: 10, cursor })` / cursor-stack queries for every admin & owner table, scope KPI subscriptions |
| **Additional Lists (Consistency)** | `leaderboard-table.tsx`, `friends-hub.tsx`, `notifications-view.tsx`, `my-feedback-list.tsx` | `leaderboard.top`, `friends.myFriends`, `notifications.getMyNotifications`, `feedback.getMyFeedback` | Unpaginated 30–100 item renders & `.collect()` scans | Paginate UI/queries cleanly at `<= 10` items per page with auto-reset on filter/search |

### Additional Convex Hotspots Discovered
- **5 active `query.filter(...)` full/partial scans:** `players.ts:563`, `deposits.ts:42,292,401,650`, `feedback.ts:311`, `staff.ts:231`, `financial/eligibility.ts:30`.
- **Unbounded `.collect()` in mutations (`solvency.ts:55,116` inside `financial/games.ts:32` & `financial/ownerPayouts.ts:30`, `eligibility.ts:70-98` doing 8 `.collect()` queries when 3 suffices!).**
- **`stats.landing` (`convex/stats.ts:21-41`):** Reads 1,200 `games` documents on every game mutation!
- **`games.refreshSpectatorCounts` cron (`convex/games.ts:1059-1094`):** Patches active `games` documents every 20s, creating OCC conflicts with `makeMove` and waking board subscribers.

---

## 4. Non-Negotiable Security & Business Logic Invariants (Phase 7)

All optimizations strictly preserve verbatim:
1. Integer santim ledger math (`1 ETB = 100 santims`), idempotent `financialLedger` & double-entry `journalTransactions` (`sum(Debits) === sum(Credits)`), negative balance prevention (`ERR_NEGATIVE_BALANCE_PREVENTED`).
2. `games.escrowSettled` single-settlement guard, 10% decisive win rake / 0% draw refund (`OD-09`), `OD-10` caution stake cap (`<= 50 ETB`), frozen/banned checks.
3. Verify.et & Chapa HMAC/webhook secret validation, Withdrawal Policy A (`>= 100 ETB` ordinary min, account closure exception), Policy B (`>= 3` legitimate completed games for first-time withdrawers), `OD-03` (`> 2,000 ETB` manual review), `OD-04` (`cbe_birr` disabled), `OD-11`/`OD-12` tariff quarantines, Net Withdrawal Guarantee, `OD-01`/`OD-02`/`OD-13` solvency & owner payout locks.
4. `StaffAccounts` vs `players` isolation (Admin/Owner never create/become players; scoped RBAC via `requireOwner` / `requireAdmin` / `requireAdminPermission`), Clerk authentication & protected route enforcement, Chess.js authoritative ply replay.

### Post-Overhaul Verification Results (Commit `075b492`, Live `https://abaychess.com` + Production `next build`)

- **Top JS Chunks (`.next/static/chunks/`):** Largest single JS chunk reduced from **1,489.90 KB** to **859.43 KB** (`14m1ndn01xhjq.js`, followed by `654.17 KB`, `343.98 KB`, `313.98 KB`), CSS `280.89 KB`, and unreferenced **`public/backdrops/park-8k.jpg` (48.78 MB)** removed from deployment bundle.
- **Test & Typecheck Gate:** `npx tsc --noEmit` (`0` errors), `npx convex codegen` (`0`), `npx vitest run` (**93/93 test files passed, 971/971 tests passed**), `pnpm run build` (`0` errors, all 32 static pages + dynamic/API routes built cleanly).
- **Live Edge Telemetry (`https://abaychess.com`, deployment `8159915583` -> Convex `qualified-greyhound-151.convex.cloud`):**
  - **Top Navigation Bar:** `fixedTopDivsDuringNav: []` (global top progress bar completely eliminated).
  - **`/` -> `/leaderboard` Client Navigation:** `3,160 ms` live / `5,256 ms` under local SwiftShader initial WebGL pass (no stuck gate); synchronous click-to-frame paint latency on `/leaderboard` pagination button **`46 ms`** (well within `<= 200 ms` INP budget).
  - **`/leaderboard` Desktop (warm live):** `ttfbMs: 351`, `domInteractiveMs: 722`, `fcpMs: 756`, `lcpMs: 756`, `cls: 0`, `overflowX: false`, `consoleErrors: 0`. Mobile (`390x844` live): `wallMs: 1962`, `fcpMs: 696`, `lcpMs: 696`, `cls: 0`, `overflowX: false`, `consoleErrors: 0`.
  - **Local Prod (`localhost:3099`, network-jitter isolated):** `/leaderboard` desktop `fcpMs: 504`, `lcpMs: 504`, `cls: 0`; mobile `fcpMs: 232`, `lcpMs: 232`, `cls: 0`; `/` mobile `fcpMs: 1436`, `lcpMs: 1436`, `cls: 0`.
  - **`/legal` Desktop:** Cold live `wallMs: 2453`, `lcpMs: 856`, `cls: 0.0021` (down from **11,186 ms** baseline); warm live **`wallMs: 1333`, `fcpMs: 508`, `lcpMs: 508`, `load: 517`, `consoleErrors: 0`**.
  - **Pagination Live Proof (`/leaderboard`):** Page 1 rendered `10` rows (`#1 testing`, `Previous` disabled, `"Previous 1/3 Next"`), clicking `Next` updated to Page 2 (`10` rows starting `#11 abita`, `"Previous 2/3 Next"`, `Previous` enabled), switching filter to `vs AI` reset automatically to `"Previous 1/3 Next"` (`10` rows).
  - **Auth/Protected Route Check (`/play`):** Clean immediate Clerk redirect (`1267 ms`, `0` uncaught errors).
  - *(Note: On high-RTT mobile/desktop connections to US Edge, initial `/` JS chunk delivery exhibited 8–19s TCP/CDN latency variability while 3D showcase WebGL compiled on desktop; `/` mobile local `LCP` measured `1436 ms` cleanly.)*

### Residual Non-Blocking Notes & Recommendations
- `stats.landing` (`convex/stats.ts:21-41`) and `games.refreshSpectatorCounts` cron (`convex/games.ts:1059-1094`) were left untouched in behavior as non-pagination subsystems to keep Phase 7 surface invariants intact, and `NotificationsMenu` badge unread count still uses `notifications.getUnreadCount` (`by_userId_and_read` indexed).
- Pre-existing ESLint `@typescript-eslint/no-explicit-any` / `no-unused-vars` / `react-hooks` warnings/errors in legacy UI files (`friends-hub.tsx`, `wallet-view.tsx`, `game-shell-view.tsx`) were preserved untouched where unrelated; all newly authored files (`convex/lib/pagination.ts`, `use-cursor-pagination.ts`, `pagination-controls.tsx`, and new tests) pass `eslint` with zero errors.
- Live Convex dashboard noted Free plan usage ceiling warning on `yaredusk` team; keeping the newly indexed queries + `<= 10`/page pagination deployed substantially lowers document read bandwidth per user session.

---

*(Note: Never modify financial formulas, fee schedules, escrow payouts, eligibility rules, or auth enforcement rules — only optimize index usage, query boundedness, pagination, and frontend rendering around them.)*

---

# Historical Reference (Abay Chess v4.2.7-PROD Baseline Audit)

# Architecture & System Inspection Findings

**Project:** Castle 3D Multiplayer Chess Platform with Real-Time ETB Financial System  
**Date:** November 2026  
**Status:** v4.2.7-PROD Baseline & Master Governance Audit Complete  

---

## 0. v4.2.7-PROD Master Baseline Audit Findings (November 2026)

1. **Test & Compilation Baseline:**
   - Vitest: 87/87 test suites passed, 946/946 tests passed (100% pass rate).
   - TypeScript: `tsc --noEmit` exited cleanly with 0 errors.
   - Tag: `v4.2.7-prod-rc1` preserved at commit `720ccf2`.
   - Current Working Commit: `fb0850a` on branch `feat/v4.2.7-prod-implementation`.

2. **Policy Reconciliation Audit:**
   - **OD-01 (Option C):** Needs transition from fixed 1,000 ETB to dynamic calculation: 10% of 30-day rolling transaction volume with 100,000 santims baseline floor in `convex/financial/solvency.ts`.
   - **OD-02 (Option A):** Fully implemented with 105% solvency multiplier and non-negative DistributableCap.
   - **OD-03 (Option A + SLA 1):** Verified in `convex/financial/withdrawals.ts` (> 2,000 ETB assigns `"review_pending"`).
   - **OD-04 (Option A):** Verified in `convex/financial/channels.ts` (CBE Birr disabled).
   - **OD-05 (Option A) & OD-06 (Option A):** Verified in documentation and queue retry configuration.
   - **OD-07 (Option A):** Verified in `convex/financial/solvency.ts` (|3999| contra-equity single deduction and payout lock) and `convex/financial/overdrafts.ts` (Account 1050 receivable, 14-day dispute, 90-day write-off).
   - **Withdrawal Policy A:** Currently minimum withdrawal is set to 50 ETB (5,000 santims) in `convex/lib/constants.ts` and `convex/financial/channels.ts`. Must be updated to 100 ETB (10,000 santims), with full-balance exception for legitimate account closure when balance < 100 ETB.
   - **Withdrawal Policy B:** Requires verification of $\ge 3$ completed legitimate matches for first-time withdrawals. Needs server-side validation in `convex/financial/withdrawals.ts` and UI progress indicator in `withdraw-modal.tsx` and `withdraw-flow.tsx`.

3. **Credits & Footer UI Audit:**
   - `src/components/settings/settings-form.tsx`: Contains visible Credits section rendering `<Attributions />`. Must be removed.
   - `src/components/landing/landing-footer.tsx`: Contains visible `<dl>` with Pieces, Rooms, and Engine credits. Must be removed and replaced with clean legal links (`/legal`, `/legal/terms`, `/legal/privacy`, `/legal/payments`, `/legal/licenses`).
   - `src/components/game/game-sidebar.tsx`: Contains visible credit footer. Must be removed from public UI.
   - Legal Compliance: CC BY 3.0 (Poly Pizza / Jarlan Perez), GPLv3 (Stockfish 11), and CC0 (Poly Haven) attributions must be moved to `/legal/licenses`.

4. **Legal & Policies Management System Audit:**
   - No public `/legal` routes exist currently.
   - No `policies` or `policyAcceptances` tables exist in `convex/schema.ts`.
   - Registration flow in `src/components/auth/complete-profile-form.tsx` lacks mandatory Terms & Privacy acceptance checkbox.
   - Owner dashboard at `/yyhnan` lacks Legal & Policies management interface.

---

## 1. Current Architecture

The project is an online 3D chess platform structured as a full-stack Next.js application with a reactive Convex backend and Clerk authentication:

- **Frontend:**
  - Next.js 16 (App Router) with React 19.
  - Three.js, React Three Fiber (`@react-three/fiber`), `@react-three/drei`, and postprocessing for physically lit 3D chess environments.
  - 2D fallback board using SVG/canvas when WebGL2 is unsupported.
  - Tailwind CSS v4 with `@tailwindcss/postcss`, `lucide-react`, and standard shadcn/ui components (`card`, `button`, `badge`, `dialog`, `tabs`, `sonner`).
  - Stockfish chess engines (`stockfish 18` and `stockfish 11` fallback) running locally in Web Workers for evaluation and candidate generation.
  - Vercel Eve / AI SDK for persona-based opponent commentary.

- **Backend & Database:**
  - Convex 1.44 real-time serverless database.
  - Optimistic concurrency control (OCC) transactional mutations.
  - WebSocket subscription for live reactive state updates across matches, queues, and balances.
  - Clerk JWT authentication integration with Convex (`ConvexProviderWithClerk`).

- **Package Management:**
  - Node.js runtime, bundled with npm/pnpm.

---

## 2. Existing Convex Schema

The current `convex/schema.ts` defines the following tables:

1. **`players`**:
   - `clerkId`, `tokenIdentifier`, `username`, `usernameLower`, `avatarUrl`, `email`.
   - Ratings: `rating` (overall 1200), `ratingHuman`, `ratingAi`, `wins`, `losses`, `draws`.
   - Preferences: `roomPreset`, `boardView` (2d/3d), `qualityTier`, `postFxEnabled`, `proUntil`.
   - Indexes: `by_clerkId`, `by_tokenIdentifier`, `by_usernameLower`, `by_email`, `by_rating`, `by_ratingHuman`, `by_ratingAi`.

2. **`wallets`**:
   - `userId` (id to `players`).
   - `availableBalance` (number, currently stored as major units e.g. 100 ETB).
   - `lockedBalance` (number, stake locked in queue/game).
   - `totalDeposited`, `totalWithdrawn`, `totalWon`, `totalLost`.
   - `createdAt`, `updatedAt`.
   - Index: `by_userId`.

3. **`deposits`** (Legacy Manual Flow):
   - `userId`, `walletId`, `amount`, `code`, `screenshotId`, `senderInfo`, `status` (`pending`, `approved`, `rejected`), `rejectionReason`.
   - Indexes: `by_userId`, `by_status`, `by_code`.

4. **`withdrawals`** (Legacy Manual Flow):
   - `userId`, `walletId`, `amount`, `payoutMethod` (`telebirr`, `cbe`), `payoutAccount`, `status` (`pending`, `completed`, `rejected`), `rejectionReason`.
   - Indexes: `by_userId`, `by_status`.

5. **`commissions`**:
   - `gameId`, `amount`, `transferred`, `createdAt`.
   - Index: `by_transferred`.

6. **`games`**:
   - `whiteId`, `blackId`, `mode` (`online`, `ai`, `local`), `status`, `winner`, `endReason`.
   - `stake` (ETB per player), `escrowTotal`, `commission`, `payout`, `escrowSettled`.
   - Moves, FEN, PGN, turn, time clocks.

7. **`queue`**:
   - `playerId`, `rating`, `joinedAt`, `stake`.
   - Indexes: `by_joinedAt`, `by_playerId`.

8. **`challenges`**:
   - `fromId`, `toId`, `stake`, `status`, `gameId`.

9. **`presence`**: Real-time heartbeats and spectator tracking.
10. **`commentary`**: Move commentary generated by Eve.
11. **`ratingHistory`**: Historic Elo tracking.
12. **`notifications`**: Player notification records.
13. **`chapaPayments`** (Preliminary Test Payment table):
   - `userId`, `txRef`, `amount`, `currency`, `provider`, `status`, `chapaRef`, `checkoutUrl`.

---

## 3. Existing Clerk Authentication

- **Client:**
  - `<ClerkProvider>` wraps `<ConvexClientProvider>` in `src/app/layout.tsx`.
  - `<ConvexProviderWithClerk>` in `src/components/providers/convex-client-provider.tsx` automatically attaches Clerk JWTs to all Convex client queries and mutations.
- **Server:**
  - Next.js server components and API routes import `auth()` and `currentUser()` from `@clerk/nextjs/server`.
  - Protected pages under `src/app/(protected)/layout.tsx` invoke `await auth.protect()` which redirects unauthenticated requests to `/sign-in`.
- **Convex Backend:**
  - `convex/auth.config.ts` defines Clerk as the OpenID Connect JWT issuer.
  - `convex/lib/auth.ts`:
    - `requireIdentity(ctx)`: Extracts and asserts `ctx.auth.getUserIdentity()`.
    - `playerForIdentity(ctx, identity)`: Queries `players` table using `tokenIdentifier` (`<issuer>|<subject>`).
    - `requirePlayer(ctx)`: Guarantees authenticated and provisioned player row.
    - `requireAdmin(ctx)`: Checks `player.clerkId === process.env.ADMIN_CLERK_ID` (or falls back to the first created player).

---

## 4. Existing User Model

- Each user has a primary identity in Clerk (`user_...`).
- Synchronized to Convex via `ensurePlayer` mutation in `convex/players.ts`.
- Has an associated wallet in the `wallets` table created by `ensureWallet` in `convex/wallets.ts`.
- Profile fields include username, lowercased username for search, avatar URL, optional email, and Elo ratings for online and AI modes.

---

## 5. Existing Chess Match Model & Escrow Flow

- **Match Creation:**
  - Matchmaking via `convex/queue.ts`:
    - Player enters queue with a chosen `stake` (0, 10, 25, 50, 100 ETB).
    - Queue entry immediately moves `stake` from `wallet.availableBalance` to `wallet.lockedBalance`.
    - Pairing algorithm (`queue.pair`) creates a `games` row with `whiteId`, `blackId`, `stake`, `escrowTotal = stake * 2`, `commission = escrowTotal * COMMISSION_RATE (10%)`, `payout = escrowTotal - commission`.
  - Direct Challenge via `convex/challenges.ts`:
    - Challenger locks stake on creation; challenged player locks stake upon acceptance.
- **Match Finalization:**
  - Terminal conditions in `convex/lib/games.ts` (`finalizeGame`):
    - On checkmate, resignation, or abandonment timeout: winner's wallet gets payout credited, loser's locked balance is cleared, platform commission is recorded in `commissions` and credited to Admin's wallet balance.
    - On draw/agreement: both players refunded their locked stake.
- **Gaps Identified:**
  - Balance mutations currently happen via direct `ctx.db.patch(wallet._id, ...)` calls without an immutable ledger entry.
  - Floating point calculations (`totalPool * COMMISSION_RATE`) rather than integer minor units.
  - No explicit ledger transaction trail for auditability.

---

## 6. Existing Admin Model

- Admin is determined by matching Clerk ID against `ADMIN_CLERK_ID` environment variable.
- Secret admin interface is located at `src/app/(protected)/yyhnan/page.tsx` rendering `<AdminView />`.
- Public route `/admin` is deliberately configured to return `notFound()` as a security measure.
- Existing Admin capabilities in `convex/admin.ts`:
  - `platformStats`: Aggregates total commissions, total deposits, total withdrawals, active players, and admin wallet balance.
  - `markCommissionTransferred`: Marks commission records as transferred.
  - `syncCommissionsToWallet`: Backfills accumulated commissions to admin wallet.
  - Manual deposit approval/rejection and withdrawal payout processing.
- **Gaps Identified:**
  - No capability to freeze/unfreeze wallets.
  - No financial reconciliation dashboard (Chapa transactions vs internal records).
  - No audit log for administrative financial interventions.
  - No inspection for provider transaction fees vs platform revenue.

---

## 7. Existing Routes

- `src/app/(protected)/play/page.tsx`: Game discovery, matchmaking queue, challenge arena.
- `src/app/(protected)/game/[id]/page.tsx`: Live game board with 3D/2D views, clocks, Eve tutor.
- `src/app/(protected)/wallet/page.tsx`: ETB Wallet view with deposits, cashouts, and analytics.
- `src/app/(protected)/wallet/chapa/page.tsx`: Test Chapa checkout trigger.
- `src/app/(protected)/wallet/chapa/return/page.tsx`: Return page following Chapa hosted checkout.
- `src/app/(protected)/yyhnan/page.tsx`: Secret Admin Command Center.
- `src/app/(protected)/settings/page.tsx`: Board customization, theme, profile settings.
- `src/app/(protected)/profile/[username]/page.tsx`: Public player stats, win rate, match history.
- `src/app/api/chapa/initialize/route.ts`: Payment initialization endpoint.
- `src/app/api/chapa/verify/route.ts`: Server-side payment verification endpoint.
- `src/app/api/chapa/callback/route.ts`: Chapa GET callback handler.
- `src/app/api/chapa/webhook/route.ts`: Chapa POST webhook handler.

---

## 8. Existing Environment Configuration

- **`.env.local`**:
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY`
  - `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`
  - `ADMIN_CLERK_ID`
  - `GEMINI_API_KEY`
  - `EVE_SERVER_SECRET`, `EVE_HOST`
  - `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL`
- **Convex Deployment Environment**:
  - Contains backend variables accessible inside Convex mutations/actions.

---

## 9. Existing Notification System

- Handled in `convex/notifications.ts`.
- `createNotification(ctx, { userId, type, title, message, link })`:
  - Inserts notification document into `notifications` table.
  - Triggers asynchronous `sendEmailAction` via Resend if `RESEND_API_KEY` is present.
- Existing types: `deposit_submitted`, `deposit_approved`, `deposit_rejected`, `withdrawal_submitted`, `withdrawal_completed`, `withdrawal_rejected`, `challenge_received`, `challenge_declined`, `challenge_accepted`, `chapa_payment_verified`, `chapa_payment_failed`, `system`.

---

## 10. Best Location & Boundary for the Financial Domain

To ensure that the financial core remains independent of Chapa and any future provider:

1. **Convex Financial Core (`convex/financial/` or `convex/` modules):**
   - `convex/schema.ts`:
     - Add `wallets` state flags (`status: "active" | "frozen" | "restricted"`).
     - Add `financialLedger` table: immutable double-entry/single-sided audit trail with integer minor units.
     - Add `financialDeposits` table: provider-agnostic internal deposit records.
     - Add `financialWithdrawals` table: provider-agnostic internal withdrawal records with reservation states.
     - Add `financialAuditLogs` table: administrator and system audit records.
     - Add `financialConfig` table (or system config module): provider fee rates, platform commission rates, limits.
   - `convex/ledger.ts`:
     - Low-level immutable posting functions (`postLedgerEntry`).
     - Invariant enforcement (`availableBalance >= 0`, `lockedBalance >= 0`).
   - `convex/wallets.ts`:
     - Domain operations: `creditDeposit`, `reserveMatchEntry`, `releaseMatchEntry`, `settleMatch`, `reserveWithdrawal`, `completeWithdrawal`, `reverseWithdrawal`, `freezeWallet`, `unfreezeWallet`.
   - `convex/money.ts`:
     - Centralized minor unit (santims) conversion, rounding, and fee calculations.

2. **Payment Provider Abstraction (`src/lib/payments/`):**
   - `src/lib/payments/types.ts`: Interface definitions for `PaymentProvider`, `PaymentInitRequest`, `PaymentVerifyResult`, `TransferInitRequest`, `TransferVerifyResult`.
   - `src/lib/payments/fee.ts`: Centralized fee calculation logic supporting `ADDITIVE` and `DEDUCT_FROM_GROSS` fee modes.
   - `src/lib/payments/chapa/client.ts`: Dedicated Chapa API client encapsulating HTTP headers, URLs, and error decoding.
   - `src/lib/payments/chapa/adapter.ts`: Concrete implementation of `PaymentProvider` targeting Chapa API.
   - `src/lib/payments/provider.ts`: Provider resolver/factory allowing pluggable providers (e.g. Chapa, ArifPay, SantimPay).

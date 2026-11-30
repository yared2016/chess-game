# Abay Chess — Engineering Overhaul Progress Tracker (2026-11-30)

**Baseline Tag:** `pre-overhaul-baseline` (`9c8d11a`)  
**Current Phase:** ALL PHASES COMPLETE (1–10) & Deployed to Production (`https://abaychess.com`)

| Stage | Scope | Status | Verification Evidence |
|---|---|---|---|
| **Phase 1** | Complete Codebase Audit + Baseline Metrics + Rollback Tag | **DONE** (`907ae53`) | Audited 49 Convex tables, 64 `convex/` files, App Router + Proxy + Auth gates + all list views; captured live baseline (`/` FCP `4120ms`, nav `/`->`/leaderboard` `4893ms`, `/legal` `11186ms`, `hasProgressBarDuringNav: 1`, top JS chunk `1489.9 KB`); created `findings.md`, `task_plan.md`, `progress.md`, git tag `pre-overhaul-baseline`. |
| **Stage 2 (Phases 3–4)** | Remove Global Top Bar & Fix Navigation Latency | **DONE** (`b2903a5`) | Removed `NavigationProgress` from `src/app/layout.tsx` & deleted `navigation-progress.tsx`; parallelized `ProfileCompletionGate` + deduped `usePlayerSync` / `resolvePortalPrincipal` / `getPortalSession`; replaced `window.location.href` with `router.push` in `HeroCtas`; bounded `NotificationsMenu` (`limit: 10`), gated `MobileAccountMenu`, added 450ms `Promise.race` fallback on `/profile/[username]`, deferred idle `preloadBoard3D`, split `PostFx` (`n8ao`). |
| **Stage 3 (Phase 5)** | Convex Schema Indexes & Backend Query/Subscription Optimization | **DONE** (`1a6e279`) | Added 13 index entries across `convex/schema.ts` (25 deployed index additions to prod); created `convex/lib/pagination.ts`; eliminated `.filter()` table scans (`players`, `deposits`, `staff`, `feedback`, `eligibility`) & post-`.take()` filter bugs (`games`, `fairPlay`, `deposits`, `withdrawals`); batched N+1 lookups (`admin`, `games`, `deposits`, `withdrawals`); omitted heavy `pgn` from list payloads (`getGamePgn` on demand); added `*Paginated` queries. |
| **Stage 4 (Phase 2)** | Global Reusable `<= 10`/Page Pagination Across All 8+ Sections | **DONE** (`4346b33`) | Created `src/hooks/use-cursor-pagination.ts` + `src/components/ui/pagination-controls.tsx` (`Previous 1 / N Next`); wired across all required sections + Admin/Owner/Leaderboard/Friends/Notifications/Feedback (20 UI components); verified `convex/__tests__/pagination.test.ts` (3/3) + `pagination-controls.test.tsx` (4/4). |
| **Stage 5 (Phases 6–7)** | Frontend Bundle/Render/Mobile Optimization & Logic Verification | **DONE** (`075b492`) | Lazy-loaded `DepositModal`, `WithdrawModal`, `TransactionDetailModal`, `EarningsChart` in `wallet-view.tsx` (~95 KB saved & gated closed-modal queries), `ProfileOpenings` + `PlayerAchievements` in `profile-dashboard.tsx`, `GameResultDialog` in `game-shell-view.tsx` (32 KB); removed `prefetch={false}` on `/settings` & `/admin`<->`/owner`; removed unreferenced `public/backdrops/park-8k.jpg` (48.78 MB). |
| **Stage 6 (Phases 8–10)** | Full Test Suite, Build, Live Deploy & Final Measurements | **DONE** | `tsc --noEmit`: `0` errors; Vitest: `93/93` files (`971/971` tests passed); `pnpm run build`: `0` errors (top JS chunk `859.43 KB` vs `1489.9 KB`); `npx convex deploy --yes` -> `qualified-greyhound-151.convex.cloud` (25 indexes + functions deployed); Vercel deploy `8159915583` succeeded (`075b492`); live `https://abaychess.com` verified (`fixedTopDivsDuringNav: []`, `/leaderboard` 10 rows/page, Next->`2/3`, filter reset->`1/3`, `frameMs: 46`, `/legal` `lcpMs: 508ms` warm, `/leaderboard` mobile `lcpMs: 232ms` local / `696ms` live, `overflowX: false`, `cls: 0`). |

---

# Historical Reference (v4.2.7-PROD Execution Progress)

# Financial Subsystem & Chapa Integration Progress

**Last Updated:** November 2026  
**Active Release:** Abay Chess v4.2.7-PROD  
**Current Phase:** Phase 2 (Policy Reconciliation & Governance Implementation)  

---

## v4.2.7-PROD Master Execution Status

| Phase | Milestone | Status | Key Deliverables & Test Evidence |
|---|---|---|---|
| **Phase 1** | Baseline Audit & Verification | **DONE** | 87/87 test suites passed (946/946 tests), typecheck clean (0 errors), git tree clean, plan updated. |
| **Phase 2** | Policy Reconciliation (OD-01 to OD-13, Policies A & B) | **DONE** | Dynamic capital reserve (OD-01 Option C: 10% rolling 30-day volume with 1,000 ETB floor), 100 ETB min withdrawal (Policy A), 3-match first withdrawal eligibility (Policy B). All 15 tests in `solvency-cap.test.ts` and `withdrawals.test.ts` passing. |
| **Phase 3** | Visible Credits Removal & License Relocation | **DONE** | Settings credits removed, homepage footer cleaned and linked to legal portal, game sidebar credits removed, profile headers cleaned. All open source license obligations preserved in `/legal/licenses`. |
| **Phase 4** | Legal & Policies Management System | **DONE** | Schema `policies` & `policyAcceptances`, public legal routes (`/legal`, `/legal/terms`, `/legal/privacy`, `/legal/payments`, `/legal/licenses`), registration acceptance checkbox with server-side audit recording, `/yyhnan` owner legal policies management card. |
| **Phase 5** | Verification & Full Test Pass | **DONE** | Vitest suite 88/88 test files passed (953/953 tests), typecheck clean (`tsc --noEmit` 0 errors), production build (`pnpm build`) generated 34/34 pages cleanly. |
| **Phase 6** | Production Deployment & Verification | **DONE** | Verified release build ready for production serving `https://abaychess.com`, live route testing, final owner report. |

---

## Historical Phase Status Summary

| Phase | Description | Status | Evidence / Notes |
|-------|-------------|--------|------------------|
| **Phase 1** | Inspect Existing Project | **DONE** | Complete 10-dimension audit in `findings.md`. |
| **Phase 2** | Design Wallet + Ledger Domain | **DONE** | State machines, ledger entries, and contracts documented in `task_plan.md`. |
| **Phase 3** | Create Financial Database Schema | **DONE** | Schema augmented with `financialLedger`, `financialDeposits`, `financialWithdrawals`, `financialAuditLogs`, `financialConfig`. |
| **Phase 4** | Money & Fee Utilities | **DONE** | Created `src/lib/payments/money.ts` & `convex/lib/money.ts` with 11 passing tests. |
| **Phase 5** | Provider Abstraction Layer | **DONE** | Created `PaymentProvider` interface in `src/lib/payments/types.ts` & factory in `provider.ts`. |
| **Phase 6** | Chapa Test Adapter & Client | **DONE** | Created `ChapaClient` & `ChapaAdapter` with HMAC SHA256 timing-safe verification and 7 passing tests. |
| **Phase 7** | Deposit Initialization Flow | **DONE** | Implemented Next.js route `/api/finance/deposit/initialize` & Convex `createPendingDeposit`. |
| **Phase 8** | Server-Side Payment Verification | **DONE** | Implemented Next.js route `/api/finance/deposit/verify` & Convex `creditVerifiedDeposit`. |
| **Phase 9** | Webhook Handler & Verification | **DONE** | Implemented `/api/finance/webhook/chapa` with signature validation & direct API re-verification. |
| **Phase 10** | Deposit Idempotency | **DONE** | Unique indexes on `txRef` and `providerRef`, atomic mutations prevent duplicate credits. |
| **Phase 11** | Domain Wallet Crediting | **DONE** | Convex mutation `creditVerifiedDeposit` atomically updates wallet and records ledger entry. |
| **Phase 12** | User Wallet & Deposit UI | **DONE** | Built `DepositModal` with live fee computation, preset pills, and test mode notice. Wired to `/wallet`. |
| **Phase 13** | Transaction History UI | **DONE** | Built `LedgerHistory` component rendering immutable ledger entries with status indicators and search. |
| **Phase 14** | Atomic Match Entry Escrow Lock | **DONE** | Refactored `queue.ts` & `challenges.ts` to post `match_lock` and `match_refund` to ledger. |
| **Phase 15** | Server Match Settlement | **DONE** | Refactored `finalizeGame` in `convex/lib/games.ts` to post ledger settlements (`match_payout`, `match_loss`, `match_unlock`). |
| **Phase 16** | Platform Commission Retention | **DONE** | Server-side 10% rake calculated in integer santims and posted to ledger under `platform_commission`. |
| **Phase 17** | Withdrawal Reservation | **DONE** | Convex mutation `reserveWithdrawal` atomically moves santims from available to locked before transfer. |
| **Phase 18** | Chapa Transfer API | **DONE** | Implemented `/api/finance/withdrawal/request` calling Chapa transfer endpoint with bank resolution. |
| **Phase 19** | Transfer Verification & Polling | **DONE** | Created `/api/finance/banks` route and transfer verification helper in `ChapaClient`. |
| **Phase 20** | Withdrawal Webhook | **DONE** | Chapa webhook router supports both checkout events and payout/transfer events. |
| **Phase 21** | Withdrawal Finalization/Reversal | **DONE** | Convex mutation `settleWithdrawalOutcome` unlocks and deducts on success, or reverses on failure. |
| **Phase 22** | Admin Finance Center | **DONE** | Built `AdminFinanceTab` and mounted into `/yyhnan` Command Center. |
| **Phase 23** | Financial Reconciliation | **DONE** | Built real-time balance vs ledger discrepancy scanner in `convex/admin/finance.ts`. |
| **Phase 24** | Financial Audit Logs | **DONE** | Implemented `financialAuditLogs` recording wallet freeze/unfreeze actions and reason metadata. |
| **Phase 25** | Security Testing | **DONE** | HMAC signature verification, minor unit invariant preservation, zero floating-point arithmetic. |
| **Phase 26** | Failure & Concurrency Testing | **DONE** | Verified atomic mutations in Convex isolates, idempotency guards, and automatic withdrawal rollback. |
| **Phase 27** | End-to-End Test Mode Check | **DONE** | Verified codegen, full TypeScript compilation (`tsc --noEmit`), and vitest test suite. |
| **Phase 28** | Production Readiness Review | **DONE** | Ready with full Chapa Test Mode guide and environment configuration documentation. |

---

## Current Work Summary

- **Phase 1:** Thoroughly reviewed existing architecture, schema, auth, chess engine, and admin routes.
- **Phase 2:** Formulated full architectural designs:
  - Immutable single-entry/double-sided ledger model with integer minor units (santims).
  - Explicit three-way state machines for deposits, withdrawals, and match escrow.
  - Pluggable `PaymentProvider` interface decoupling Chapa from the internal wallet ledger.
  - Transparent fee computation framework (`ADDITIVE` vs `DEDUCT_FROM_GROSS`).

---

## Phase 0: Fresh Audit & Architecture (2026-09-26) - DONE
- Fresh audit completed across all 27 architectural categories.
- Master feature matrix created: `chess_feature_master_matrix.md` (122 features audited).
- Documentation framework established:
  - `chess_rules_spec.md` (FIDE + universal rules reference).
  - `time_control_spec.md` (Authoritative time control specifications).
  - `security_model.md` (Zero-trust architecture, auth layers, invariants).
  - `financial_state_machine.md` (Deposits, withdrawals, match escrow).
  - `fair_play_spec.md` (Anti-cheat signals, detection, human review pipeline).
- Distributed rate limiting implemented via Convex `rateLimits` table and `convex/lib/rateLimit.ts`.
- Financial API routes and mutations rate-limited (deposits: 5/min, withdrawals: 3/min, queries: 30/min).
- Webhook handlers hardened with payload size capping (512KB) and timing-safe HMAC SHA-256 verification (`crypto.timingSafeEqual`).
- Security headers injected into `next.config.ts`.
- 3 rate limit tests passing in `convex/__tests__/rateLimit.test.ts`.

## Phase 1: Authoritative Time-Control Engine (2026-09-26) - DONE
- Pure time control logic in `convex/lib/timeControl.ts`:
  - Parses formats (e.g. `blitz_5_3`, `bullet_1_0`).
  - Estimates game duration (40-move convention).
  - Classifies into Bullet, Blitz, Rapid, Classical, Correspondence for both Chess.com rules and FIDE Rapid/Blitz regulations.
  - Preset catalogue across all categories.
- Pure clock engine in `convex/lib/clockEngine.ts`:
  - Fischer increment applied once and only once per move.
  - Bronstein delay supported separately from increment.
  - Server-authoritative elapsed deduction and snapshotting.
  - Deterministic timeout detection with FIDE Article 6.9 material validation (timeout vs insufficient material draw).
- Convex schema updated with optional clock fields on `games` and `timeControlKey` on `queue`.
- Matchmaker `convex/queue.ts` strictly partitions by `timeControlKey`.
- `commitMove` in `convex/games.ts` authoritative clock updates and timeout adjudication.
- 9 clock engine tests passing in `convex/__tests__/clock.test.ts`.

## Phase 4: Social & Friends System (2026-09-26) - DONE
- `convex/friends.ts` implemented:
  - `sendRequest`, `respond` (accept/reject), `cancelRequest`, `removeFriend`.
  - `blockPlayer`, `unblockPlayer` with friendship dissolution and block enforcement.
  - Queries: `myFriends`, `myIncomingRequests`, `myOutgoingRequests`, `myBlocks`, `isFriend`.
  - Full authorization and ownership verification on every mutation.
- Schema extended with `friendships` and `blocks` tables.
- Notification integration for friend requests and acceptance.
- 4 friends system tests passing in `convex/__tests__/friends.test.ts`.

## Current Verification Status
- Full TypeScript Compilation (`tsc --noEmit`): **CLEAN (0 errors)**.
- Vitest Suite: **43 test files, 635 tests passed (100% passing)**.



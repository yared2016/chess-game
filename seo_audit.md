# Abay Chess — Technical SEO Audit & Baseline Report

**Target Website:** `https://abaychess.com/`  
**Repository:** `Castle-3d-multiplayer-with-ai-vercel-eve-nextjs-clerk-main`  
**Audit Date:** December 1, 2026  
**Framework & Stack:** Next.js `16.4.6` (App Router, `reactCompiler: true`, `withEve`), React `19.2.8`, Clerk `@clerk/nextjs ^7.10.11`, Convex `^1.45.0`, React Three Fiber / Three.js, Stockfish 18 (`lite-single`) / Stockfish 11 fallback, Vercel hosting.

---

## 1. Executive Baseline Summary

Before any SEO modifications, a full-stack audit of the codebase and live `https://abaychess.com/` deployment shows that **Abay Chess is a technically rich product whose organic search visibility is blocked by missing foundational SEO infrastructure, misconfigured metadata inheritance, and crawler-hostile route gating.**

### Key Confirmed Strengths
- **Real, working chess platform:** Physically lit 3D board across five rooms (`Classic Study`, `Space`, `Park`, `Neon Arcade`, `Minimal White`) with instant 2D fallback, Stockfish WASM + Eve AI persona commentary (`Pip`, `Marco`, `Ada`, `Viktor`, `Kasparova`), real-time rated matchmaking, direct player challenges, local pass-and-play, and verified ETB multiplayer with Telebirr and Commercial Bank of Ethiopia (CBE) support.
- **Security & cache headers:** `next.config.ts` already configures HSTS, CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and long-lived immutable cache headers for `/models/*`, `/stockfish/*`, `/hdri/*`, `/backdrops/*`, and `/images/*`.
- **Clean TypeScript & test suite baseline:** `tsc --noEmit` exits `0`, `eslint` passes with `0` errors (`219` warnings), and `vitest run` passes `99` test files (`996` tests).
- **HTTPS apex redirect works:** `http://abaychess.com/` redirects via `308` to `https://abaychess.com/`.

### Critical Confirmed SEO Gaps (Baseline)
1. **No `robots.txt` (`404` on `/robots.txt`)** and **no `sitemap.xml` (`404` on `/sitemap.xml`)**.
2. **Wrong `metadataBase` & stale Vercel URLs in live HTML:** `src/app/layout.tsx` defaults `metadataBase` to `https://chess-3d-ai-clerk-game.vercel.app`, while live `https://abaychess.com/` emits `<meta property="og:image" content="https://chess-game-beta-mocha.vercel.app/og-image.png" />` (and `.env.example` uses `http://localhost:3000`).
3. **No `<link rel="canonical">` tags** on any page (`canon: undefined` across `/`, `/leaderboard`, `/legal/*`).
4. **`www.abaychess.com` DNS mismatch & TLS failure:** DNS lookup shows `abaychess.com -> 216.198.79.1` (Vercel), whereas `www.abaychess.com -> 66.223.49.89` (non-Vercel host) fails HTTPS fetch.
5. **Double-suffix `<title>` bug:** Root `layout.tsx` defines `template: "%s · Abay Chess"`, while child pages (`leaderboard/page.tsx`, `legal/layout.tsx`, `feedback/page.tsx`, `complete-profile/page.tsx`, `admin/page.tsx`, `owner/page.tsx`, etc.) manually include `| Abay Chess` or `· Abay Chess` — rendering `"Grandmaster Leaderboard | Abay Chess · Abay Chess"` in live production.
6. **Weak homepage SEO positioning:** Homepage title is simply `"Abay Chess"` (no search intent keywords); hero H1 (`"Chess you can walk around."`) lacks immediate clarity for search engines and first-time visitors on game modes, free multiplayer, AI commentary, or ETB support; there are no structured introductory feature explanations or internal links to mode/guide pages.
7. **Primary homepage CTAs lead crawlers into a `404` / `307` gate:** `WaysToSit` (`Find a match`, `Play the AI`, `Pass and play`) and `LandingFooter` (`Play`) point straight to `/play`, which is protected by Clerk (`src/proxy.ts`). For crawlers without `Accept: text/html`, Clerk returns **`404` (`x-clerk-auth-reason: protect-rewrite`)**; for browsers, it redirects (`307`) to `/sign-in`. Crawlers have zero indexable product landing pages describing how online chess, AI chess, or Ethiopian ETB play works.
8. **Duplicate metadata across `/legal/*`:** `/legal`, `/legal/terms`, `/legal/privacy`, and `/legal/payments` all inherit the exact same title and description from `src/app/legal/layout.tsx`.
9. **Disabled features leak publicly in `src/proxy.ts` without `noindex`:** Local `src/proxy.ts` bypasses `auth.protect()` for `/puzzles` and `/tournaments` (when disabled) so they render `FeatureDisabledView` with HTTP `200`, zero `robots: { index: false, follow: false }`, and metadata promoting `"Tactical Puzzles Trainer — Abay Chess"` and `"Tournaments & Arenas — Abay Chess"` — risking soft-404 indexing and violating the disabled-features directive.
10. **Missing `noindex` on private/auth/staff/dev routes:** `/sign-in`, `/sign-up`, `/admin/sign-in`, `/owner/sign-in`, `/complete-profile`, `/admin`, `/owner`, and all `(protected)` routes lack explicit `robots: { index: false, follow: false }` metadata.
11. **Client-only Convex loading skeletons in SSR HTML:** On `/`, `LandingStats` and `LiveNow` render `aria-busy="true"` skeletons in the initial HTML response because Convex queries run only in the browser rather than preloading public data server-side. Same on `/leaderboard` (`LeaderboardTable`).
12. **Zero Schema.org JSON-LD:** No `Organization`, `WebSite`, `WebApplication`, `BreadcrumbList`, or `Article` structured data exists anywhere.
13. **Zero editorial / educational content hubs:** No chess guides, AI training explainers, multiplayer guides, or Ethiopian chess community pages exist to capture informational and mid-funnel organic search demand.

---

## 2. Live Production & Codebase Inventory

### 2.1 Live HTTP & DNS Check (`https://abaychess.com`, Dec 1, 2026)

| Check / URL | Observed Live Status | Headers / DNS / Metadata Observed | Audit Verdict |
|---|---|---|---|
| `abaychess.com` (DNS `A`) | `216.198.79.1` (Vercel) | Primary apex domain | **PASS (Canonical Host)** |
| `www.abaychess.com` (DNS `A`) | `66.223.49.89` (Non-Vercel) | `fetch failed` (TLS/connection failure) | **FAIL — Needs DNS change approval** |
| `http://abaychess.com/` | `308` -> `https://abaychess.com/` | `server: Vercel` | **PASS** |
| `https://abaychess.com/` | `200` | Title: `Abay Chess`; `og:image`: `https://chess-game-beta-mocha.vercel.app/og-image.png`; no canonical; no JSON-LD; SSR HTML has `aria-busy="true"` | **NEEDS FIX** |
| `https://abaychess.com/robots.txt` | `404` | Missing | **CRITICAL FAIL** |
| `https://abaychess.com/sitemap.xml` | `404` | Missing | **CRITICAL FAIL** |
| `https://abaychess.com/leaderboard` | `200` | Title: `Grandmaster Leaderboard \| Abay Chess · Abay Chess`; no canonical | **NEEDS FIX** |
| `https://abaychess.com/legal` | `200` | Title: `Legal & Governance Portal \| Abay Chess · Abay Chess`; no canonical | **NEEDS FIX** |
| `https://abaychess.com/legal/terms` | `200` | Identical title & description to `/legal` | **FAIL (Duplicate metadata)** |
| `https://abaychess.com/play` (bot fetch) | `404` (`307` with `Accept: text/html`) | `x-clerk-auth-reason: protect-rewrite`, `robots: noindex` | **EXPECTED GATE / LINK GAP** |
| `https://abaychess.com/puzzles` (live prod) | `404` | In local repo `src/proxy.ts` allows HTTP `200` `FeatureDisabledView` without `noindex` | **FAIL IN LOCAL REPO** |
| `https://abaychess.com/tournaments` (live prod) | `404` | In local repo `src/proxy.ts` allows HTTP `200` `FeatureDisabledView` without `noindex` | **FAIL IN LOCAL REPO** |
| `https://abaychess.com/pro` | `404` | `notFound()` in `src/app/pro/page.tsx` | **PASS** |
| `https://abaychess.com/sign-in` | `200` | Title: `Sign in · Abay Chess`; `h1: "ABAY"` (missing "CHESS" inside H1); no `noindex` | **NEEDS FIX** |

---

## 3. Complete Route Classification Audit

| Route | Auth / Access | Feature Status | Should Be Indexed? | Baseline Metadata / Indexability Issues |
|---|---|---|---|---|
| `/` | Public | Active | **YES** | Generic title `"Abay Chess"`, wrong `metadataBase`, no canonical, missing `og:url`, no JSON-LD, client-only Convex stats/live games skeletons in SSR, CTAs link only to gated `/play`. |
| `/leaderboard` | Public | Active | **YES** | Double title suffix (`\| Abay Chess · Abay Chess`), no canonical, client-only Convex `LeaderboardTable` skeleton in SSR. |
| `/legal` | Public | Active | **YES** | Double title suffix, no canonical, missing `legal/licenses` destination detail. |
| `/legal/terms` | Public | Active | **YES** | Duplicate title & description inherited from `/legal/layout.tsx`, no canonical. |
| `/legal/privacy` | Public | Active | **YES** | Duplicate title & description inherited from `/legal/layout.tsx`, no canonical. |
| `/legal/payments` | Public | Active | **YES** | Duplicate title & description inherited from `/legal/layout.tsx`, no canonical. |
| `/legal/licenses` | Public | Redirects to `/legal` | **NO** (redirect) | `redirect("/legal")` — keep out of sitemap. |
| `/manifest.webmanifest` | Public | Active | N/A (Manifest) | Good PWA manifest (`src/app/manifest.ts`). |
| `/sign-in[[...sign-in]]` | Public | Active | **NO** | Missing `robots: { index: false, follow: false }`, H1 only contains `"ABAY"`. |
| `/sign-up[[...sign-up]]` | Public | Active | **NO** | Missing `robots: { index: false, follow: false }`, H1 only contains `"ABAY"`. |
| `/admin/sign-in`, `/owner/sign-in` | Public | Active | **NO** | Double title suffix, missing `noindex`. |
| `/admin`, `/owner`, `/complete-profile` | Protected | Active | **NO** | Missing `noindex`; `/complete-profile` has double suffix. |
| `/play`, `/game/[id]`, `/history`, `/players`, `/friends`, `/notifications`, `/settings`, `/feedback`, `/profile`, `/profile/[username]`, `/wallet*` | Protected (`src/proxy.ts` + `(protected)/layout.tsx`) | Active | **NO** | All gated behind Clerk; lack explicit `noindex` metadata; `/profile/[username]` linked publicly from `/leaderboard` & `/` (`LiveNow`) even though proxy gates `/profile(.*)`. |
| `/puzzles`, `/tournaments`, `/tournaments/[id]` | Bypassed in `src/proxy.ts` when disabled | **DISABLED** (`FEATURE_FLAGS = false`) | **NO** | **CRITICAL:** Renders `200` `FeatureDisabledView` without `noindex` and exports titles/descriptions promoting Puzzles and Tournaments! |
| `/pro`, `/fssmyfkl`, `/yyhnan` | Public/Protected | Retired (`notFound()`) | **NO** | Returns `404` properly. |
| `/dev/board3d`, `/dev/game`, `/dev/ui-kit`, `/dev/pages` | Dev-only (`notFound()` in prod) | Dev only | **NO** | Already sets `robots: { index: false, follow: false }` and `notFound()` in prod. |
| `/api/*` | API endpoints | Active | **NO** | Excluded from pages; should be disallowed from crawling in `robots.txt` except nothing public needs crawling there. |

---

## 4. Technical, Content, Performance & Asset Audit Details

### 4.1 Metadata, Open Graph & Canonical Tags
- `src/app/layout.tsx` sets `metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://chess-3d-ai-clerk-game.vercel.app")`. Because `.env.example` sets `NEXT_PUBLIC_APP_URL=http://localhost:3000` (for Chapa/webhook callbacks) and Vercel production appears to have `https://chess-game-beta-mocha.vercel.app`, social sharing and canonical generation are decoupled from `https://abaychess.com`.
- `public/og-image.png` exists (`1200x630`, `338.3 KB`, clean Abay Chess knight & brand mark), `icon-192.png` (`35.7 KB`), `icon-512.png` (`206.2 KB`), `apple-touch-icon.png` (`31.5 KB`), `favicon.ico` (`6.0 KB`).
- However, child pages do not define `openGraph.url`, `openGraph.title`, `openGraph.description`, or `alternates.canonical`.

### 4.2 Rendering, SSR Content & Internal Linking
- `src/app/page.tsx` is a Server Component, and its children (`Hero`, `WaysToSit`, `LiveNow`, `LandingFooter`, `LandingStats`) are `"use client"` components that still SSR static text (`"Chess you can walk around."`, `"Three ways to sit down."`, `"Five opponents, five opinions."`).
- **SSR Gap 1:** `LandingStats` and `LiveNow` rely strictly on client `useQuery(...)`, so SSR HTML emits skeleton placeholders (`aria-busy="true"`). Googlebot sees empty loading boxes instead of live platform stats, active match titles, or the top-rated players list.
- **SSR Gap 2:** `LeaderboardPage` (`src/app/leaderboard/page.tsx`) also renders `LeaderboardTable` with `useQuery`, outputting a skeleton instead of the top players table in initial SSR HTML.
- **Internal Linking Gap:** All primary public pages (`/` and `/leaderboard`) lack dedicated indexable destinations for key search intents:
  - No page dedicated to **3D & Online Multiplayer Chess** (`/online-chess` or `/play-online`)
  - No page dedicated to **Chess AI Opponents & Analysis** (`/ai-chess`)
  - No page dedicated to **Chess in Ethiopia & ETB Play** (`/ethiopia` or `/etb-chess`)
  - No **Chess Guides / Learning Hub** (`/guides` + high-value articles)
  - No **About / Fair Play / Attribution** page (`/about` or expanded `/legal` + footer links)

### 4.3 Core Web Vitals & Asset Baseline Risks
- Public assets inspected:
  - `public/stockfish/sf18/stockfish-18-lite-single.wasm` (`7.1 MB`) — lazy-loaded only when AI games start (`PRODUCT.md` / worker).
  - `public/hdri/*.hdr` (`1.2–1.6 MB` each) — deferred on landing page via `requestIdleCallback` (`1500ms` timeout) on desktop only (`HeroBoard` skips 3D entirely on mobile `isMobile = !wide`), preventing mobile 3D blocking!
  - `public/images/banks/cbe.svg` (`327.3 KB`) — unusually large SVG (embedded raster or complex paths), used inside wallet modals, not on public pages.
  - `public/images/brand/abay-chess-emblem.png` (`206.2 KB`) — rendered at `36x36` in `SiteHeader` and `48x48` in `LandingFooter` via `next/image` (automatically resized by Next Image Optimizer in production; should ensure `sizes` is appropriate).
- `LandingStats` and `LiveNow` skeletons have fixed approximations, and hydration of `HeroCtas` changes button text/count from 2 buttons (`Play now`, `Watch live games`) to 3 buttons (`Sign up`, `Sign in`, `Play as guest`) when `!isLoaded` -> signed out! That causes minor **layout shift (CLS)** in the hero CTA row on guest visits!

### 4.4 Brand & Feature Accuracy Constraints (Phase 15)
- **Must preserve:** All existing financial ledger rules, Clerk auth protection (`src/proxy.ts` + `(protected)/layout.tsx`), privacy of player wallets/profiles/games/notifications.
- **Must NOT promote as active:** Tournaments (`FEATURE_FLAGS.tournaments = false`), Puzzles (`FEATURE_FLAGS.puzzles = false`), CBE Birr (`OD-04` disabled), or Castle Pro (`src/app/pro/page.tsx` returns `notFound()`).
- **Must NOT fabricate:** User counts beyond live Convex `stats.landing`, fake reviews/ratings, awards, press mentions, or physical street addresses in Ethiopia.

---

*Baseline recorded before code edits. See `seo_progress.md` for ongoing implementation and verification logs.*

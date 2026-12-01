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

---

## 5. Post-Transformation Audit Status (Local Build Verified — Deployment Pending)

After completing Phases 2–16 in this repository, **all codebase-level technical, on-page, structured data, SSR/ISR, and `noindex` findings above have been resolved locally**, while **production Vercel deployment and domain DNS updates remain external owner actions**:

| Audit Area | Baseline State | Post-Transformation Local Build State | Live `https://abaychess.com` State (Dec 1, 2026) |
|---|---|---|---|
| `robots.txt` (`src/app/robots.ts`) | `404` Missing | `200`, `allow` public hubs, `disallow` private/auth/disabled/api, `sitemap: https://abaychess.com/sitemap.xml` | Still `404` until this build is deployed to Vercel |
| `sitemap.xml` (`src/app/sitemap.ts`) | `404` Missing | `200`, `15` canonical `https://abaychess.com` URLs (zero auth/private/disabled/redirect URLs) | Still `404` until this build is deployed to Vercel |
| Canonical Host & URLs (`src/lib/seo.ts`, `next.config.ts`, `src/proxy.ts`) | Stale `.vercel.app` metadataBase, no `<link rel="canonical">` | Canonical `<link rel="canonical">` & OG URLs pinned to `https://abaychess.com`; `www.abaychess.com` `308 -> https://abaychess.com` | `www.abaychess.com` DNS (`66.223.49.89`) still requires owner DNS change to Vercel |
| Page Titles & Descriptions | Double suffixes (`\| Abay Chess · Abay Chess`), duplicate `/legal/*` metadata | Unique single-suffix titles & descriptions on all 15 public pages; no duplicate `/legal/*` metadata | Old build live until deployed |
| SSR & ISR Caching (`src/lib/public-convex.ts`) | `/` and `/leaderboard` rendered client-only skeletons (`aria-busy="true"`) or `no-store` | `ConvexHttpClient` with `revalidate = 60` ISR (`.next/prerender-manifest.json` confirms `/` and `/leaderboard` static ISR `60s`) | Old build live until deployed |
| Disabled / Protected Routes | `/puzzles`, `/tournaments` leaked `200` with active-sounding metadata & no `noindex` | `NOINDEX_ROBOTS` + `X-Robots-Tag: noindex, nofollow` in `src/proxy.ts`; neutralized `"Feature Unavailable"` metadata | Needs deployment |
| Schema.org JSON-LD (`src/components/seo/json-ld.tsx`) | None | `Organization`, `WebSite`, `WebApplication` (no fake ratings), `BreadcrumbList`, `Article` | Needs deployment |
| Feature Hubs & Content Guides | Only `/` and `/leaderboard` | Added `/online-chess`, `/ai-chess`, `/ethiopia`, `/guides`, and 5 original guides under `/guides/[slug]` | Needs deployment |

### Measured Local Production Performance (`next start` via `verify_seo.mjs`)
- **`/` (`mobile-warm`, `393x851`):** TTFB `507ms`, FCP `1456ms`, LCP `1456ms`, CLS `0`, TBT `904ms`, Console errors `0`.
- **`/` (`desktop-cold`, `1280x800`):** TTFB `2145ms`, FCP `3880ms`, LCP `3880ms`, CLS `0.0163`, TBT `1059ms`, Click latency `516ms`, Console errors `0`.
- **`/` (`desktop-warm`, `1280x800`):** TTFB `764ms`, FCP `2912ms`, LCP `2912ms`, CLS `0`, TBT `5951ms` (synthetic SwiftShader software WebGL compile during 3D scene upgrade in headless Chromium), Click latency `685ms`, Console errors `0`.
- **`/online-chess` (`desktop`):** TTFB `851ms`, FCP `1796ms`, LCP `1796ms`, CLS `0`, TBT `264ms`, Console errors `0`.
- **`/guides/how-to-play-chess-online` (`desktop`):** TTFB `588ms`, FCP `1336ms`, LCP `1336ms`, CLS `0`, TBT `328ms`, Console errors `0`.
- **`/leaderboard` (`desktop`):** TTFB `552ms`, FCP `3124ms`, LCP `3124ms`, CLS `0`, TBT `1145ms`, Console errors `0`.

---

## 6. Section B — Pre-Deployment SEO Page Review Table

Verified against source files (`src/app/**`, `src/lib/guides.ts`, `src/lib/seo.ts`), `pnpm run build` (`.next` output), and live local `next start` responses (`verify_seo.mjs`, `task-705`).

| URL | Source Route Exists | Production Build Verified | Local HTTP Status | Content Quality | Metadata / Canonical Status | Index Decision | Action Taken |
|---|---|---|---|---|---|---|---|
| `/` | Yes (`src/app/page.tsx`) | Yes (`○` Static ISR `1m`) | `200` | Rich product overview, 5 rooms, 5 AI personas, SSR stats & top 5 players (`PlatformOverview`, `WaysToSit`, `LiveNow`), zero fabricated claims | Unique `absoluteTitle`, unique description, canonical `https://abaychess.com/`, `Organization` + `WebSite` + `WebApplication` JSON-LD, `og:image` `https://abaychess.com/og-image.png` | **KEEP** (`sitemap.xml` `1.0`) | Kept & upgraded with `PlatformOverview`, SSR Convex ISR preloading (`src/lib/public-convex.ts`), and JSON-LD |
| `/online-chess` | Yes (`src/app/online-chess/page.tsx`) | Yes (`○` Static) | `200` | Substantive breakdown of matchmaking (`±200` / `+100` / `10s`), direct challenges, pass-and-play, clocks, 5 rooms, `MiniBoard` diagram | Unique title & description, canonical `https://abaychess.com/online-chess`, `WebApplication` + `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.9`) | Kept & improved (`prefetch={false}` added on protected `/play?mode=online` CTA) |
| `/ai-chess` | Yes (`src/app/ai-chess/page.tsx`) | Yes (`○` Static) | `200` | Accurate showcase of all 5 Stockfish personas (`Pip` 800–`Kasparova` 2300), hints (`3` on Beginner/Casual), undo rating rules, PGN export | Unique title & description, canonical `https://abaychess.com/ai-chess`, `WebApplication` + `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.9`) | Kept & improved (`prefetch={false}` added on protected `/play?mode=ai` CTA) |
| `/ethiopia` | Yes (`src/app/ethiopia/page.tsx`) | Yes (`○` Static) | `200` | Genuinely useful Ethiopia-focused overview: 2D/3D access, free modes vs 18+ ETB matches, Telebirr & CBE guarantees (`0.00 ETB` markup, `100%` net payout, draw refunds); no invented office/address claims | Unique title & description, canonical `https://abaychess.com/ethiopia`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.9`) | Verified factual accuracy & internal links; kept in sitemap |
| `/leaderboard` | Yes (`src/app/leaderboard/page.tsx`) | Yes (`○` Static ISR `1m`) | `200` | Live Top 100 leaderboard (`Overall`, `vs Humans`, `vs AI`), SSR podium + initial table, guest profile links safely gated | Unique title & description (double suffix fixed), canonical `https://abaychess.com/leaderboard`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.8`) | Switched initial Convex preload to `revalidate = 60` ISR & fixed double title suffix |
| `/guides` | Yes (`src/app/guides/page.tsx`) | Yes (`○` Static) | `200` | Clean hub indexing 4 topic clusters and 5 original guides plus cross-links to product hubs | Unique title & description, canonical `https://abaychess.com/guides`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.8`) | Verified cluster layout, links, and metadata |
| `/guides/how-to-play-chess-online` | Yes (`src/app/guides/[slug]/page.tsx`) | Yes (`●` SSG) | `200` | Original onboarding guide matching verified constants (`±200`, `10s`), blunder checklist, Italian Game FEN diagram, FIDE source (`200`) | Unique title & description, canonical `https://abaychess.com/guides/how-to-play-chess-online`, `og:type=article`, `BreadcrumbList` + `Article` JSON-LD | **KEEP** (`sitemap.xml` `0.7`) | Kept & improved (`prefetch={false}` added on `/play` CTA) |
| `/guides/how-to-play-against-chess-ai` | Yes (`src/app/guides/[slug]/page.tsx`) | Yes (`●` SSG) | `200` | Original Stockfish 18/11 + 5-persona strategy guide, hints/takeback rating policy, diagram, Stockfish source (`200`) | Unique title & description, canonical `https://abaychess.com/guides/how-to-play-against-chess-ai`, `og:type=article`, `BreadcrumbList` + `Article` JSON-LD | **KEEP** (`sitemap.xml` `0.7`) | Kept & improved (`prefetch={false}` on `/play` CTA) |
| `/guides/chess-rules-for-beginners` | Yes (`src/app/guides/[slug]/page.tsx`) | Yes (`●` SSG) | `200` | Accurate setup, piece movement, castling, en passant, promotion, stalemate, and 5 draw rules + starting diagram + FIDE source (`200`) | Unique title & description, canonical `https://abaychess.com/guides/chess-rules-for-beginners`, `og:type=article`, `BreadcrumbList` + `Article` JSON-LD | **KEEP** (`sitemap.xml` `0.7`) | Verified `chess.js` diagram & factual chess rules; kept |
| `/guides/chess-opening-principles` | Yes (`src/app/guides/[slug]/page.tsx`) | Yes (`●` SSG) | `200` | Original 3 golden opening principles, 1858 Opera Game diagram (`chess.js` valid), 4 checkmate patterns | Unique title & description, canonical `https://abaychess.com/guides/chess-opening-principles`, `og:type=article`, `BreadcrumbList` + `Article` JSON-LD | **KEEP** (`sitemap.xml` `0.7`) | Verified `chess.js` diagram & factual accuracy; kept |
| `/guides/chess-in-ethiopia` | Yes (`src/app/guides/[slug]/page.tsx`) | Yes (`●` SSG) | `200` | Original overview of Senterej heritage, Ethiopian Chess Federation, university clubs, free/ETB play, Wikipedia & ECF sources (`200` each) | Unique title & description, canonical `https://abaychess.com/guides/chess-in-ethiopia`, `og:type=article`, `BreadcrumbList` + `Article` JSON-LD | **KEEP** (`sitemap.xml` `0.7`) | Verified external reference URLs return `200`; zero invented stats |
| `/legal` | Yes (`src/app/legal/page.tsx`) | Yes (`○` Static) | `200` | Official governance overview + open-source attributions (`#legal-attributions`) | Unique title & description (no duplicate), canonical `https://abaychess.com/legal`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.4`) | Fixed double suffix & added canonical/attributions |
| `/legal/terms` | Yes (`src/app/legal/terms/page.tsx`) | Yes (`○` Static) | `200` | Full Terms of Service, age 18+ rules, anti-cheating & escrow clauses | Distinct title & description (decoupled from `/legal`), canonical `https://abaychess.com/legal/terms`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.3`) | Added unique metadata & canonical |
| `/legal/privacy` | Yes (`src/app/legal/privacy/page.tsx`) | Yes (`○` Static) | `200` | Identity, match telemetry & Telebirr/CBE masking disclosures | Distinct title & description, canonical `https://abaychess.com/legal/privacy`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.3`) | Added unique metadata & canonical |
| `/legal/payments` | Yes (`src/app/legal/payments/page.tsx`) | Yes (`○` Static) | `200` | Zero markup schedule, 100% Net Withdrawal Guarantee, Telebirr & CBE fee table | Distinct title & description, canonical `https://abaychess.com/legal/payments`, `BreadcrumbList` JSON-LD | **KEEP** (`sitemap.xml` `0.4`) | Added unique metadata & canonical |
| `/legal/licenses` | Yes (`src/app/legal/licenses/page.tsx`) | Yes (`○` Static) | `308` -> `/legal#legal-attributions` | Permanent redirect only | Redirect target `/legal#legal-attributions` | **EXCLUDE** | Excluded from sitemap; `308` verified |
| `/sign-in`, `/sign-up`, `/admin*`, `/owner*`, `/complete-profile` | Yes | Yes (`ƒ` / `○`) | `200` (login shells) | Auth / staff / onboarding portals | Explicit `NOINDEX_ROBOTS` + `X-Robots-Tag: noindex, nofollow` (clean single-suffix titles) | **EXCLUDE** | Disallowed in `robots.ts`, excluded from `sitemap.ts`, `noindex` verified |
| `/play`, `/wallet*`, `/profile*`, `/game/*`, `/friends`, `/history`, `/notifications`, `/settings`, `/feedback` | Yes (`(protected)`) | Yes (`ƒ` Dynamic) | `307` -> Clerk sign-in (`/play`) | Authenticated player/wallet routes | Enforced via `(protected)/layout.tsx` (`auth()` + `NOINDEX_ROBOTS`) & `src/proxy.ts` (`auth.protect()` + `X-Robots-Tag`) | **EXCLUDE** | Real Clerk auth gating + `noindex` + `robots.txt` disallow |
| `/puzzles`, `/tournaments`, `/tournaments/[id]`, `/feature-paused` | Yes | Yes (`ƒ` Dynamic) | `200` (`Feature Unavailable`, rewritten by proxy) | Disabled feature holding notice (`FEATURE_FLAGS = false`) | Neutralized `"Feature Unavailable \| Abay Chess"` + `NOINDEX_ROBOTS` + `X-Robots-Tag: noindex, nofollow` | **EXCLUDE** | Disallowed in `robots.ts`, excluded from `sitemap.ts`, `noindex` verified |
| `/pro`, `/fssmyfkl`, `/yyhnan`, `/dev/*` | Yes | Yes | `404` (`/pro`) | Retired / dev-only routes | `/dev/*` sets `NOINDEX_ROBOTS` + `notFound()` in prod | **EXCLUDE** | Disallowed in `robots.ts`; `/pro` confirmed `404` |

---

## 7. Live Production Deployment Verification (Post-Push `efecdb0`)

- **Deployed Commit on Vercel Production:** `efecdb0188187a0e69fe50f0ec15799dbb0b3296` (Deployment ID `8203432369`, `2026-12-01T17:33:50Z`), building on top of SEO commits `6ee7045` (`perf(seo): enable ISR for public Convex queries and finalize SEO verification`) and `5423e66` (`fix(seo): remove app-level www redirect to eliminate Vercel domain loop`).
- **Live HTTP Verification Results (`task-827`):**
  - `https://www.abaychess.com/robots.txt` -> `200`, `Host: https://abaychess.com`, `Sitemap: https://abaychess.com/sitemap.xml`
  - `https://www.abaychess.com/sitemap.xml` -> `200`, `15` canonical `https://abaychess.com/*` URLs
  - All `15` approved SEO & legal routes (`/`, `/online-chess`, `/ai-chess`, `/ethiopia`, `/leaderboard`, `/guides`, all `5` `/guides/[slug]` articles, `/legal`, `/legal/terms`, `/legal/privacy`, `/legal/payments`) -> `200` with unique titles, unique meta descriptions, `https://abaychess.com` canonicals & `og:image`, and valid JSON-LD (`Organization`, `WebSite`, `WebApplication`, `BreadcrumbList`, `Article`)
  - Excluded routes verified live on `https://www.abaychess.com`: `/pro` (`404`), `/legal/licenses` (`308 -> /legal#legal-attributions`), `/puzzles` / `/tournaments` / `/feature-paused` (`200`, `X-Robots-Tag: noindex, nofollow`, `<meta name="robots" content="noindex, nofollow, nocache">`), `/sign-in` / `/sign-up` (`200`, `noindex, nofollow`), `/play` & `/wallet` (`307 -> /sign-in`)
- **Action Still Required in Vercel Dashboard (Domain Alignment):**
  - DNS now points `abaychess.com` (`A 216.198.79.1`) and `www.abaychess.com` (`CNAME 008ff482774241b9.vercel-dns-017.com`) to Vercel with valid HTTPS/TLS.
  - However, Vercel Domains currently redirects `https://abaychess.com/*` (`308`) -> `https://www.abaychess.com/*`, while the site metadata, `robots.txt`, and `sitemap.xml` declare `https://abaychess.com` as canonical.
  - **Fix in Vercel Dashboard before Search Console submission:** Set **`abaychess.com`** as Primary Domain and **`www.abaychess.com`** -> `308` Redirect to `abaychess.com` (zero code changes needed), and confirm `NEXT_PUBLIC_APP_URL=https://abaychess.com` in Vercel Production Environment Variables.

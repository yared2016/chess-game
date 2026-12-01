# Abay Chess — Master SEO Roadmap & 90-Day Growth Plan

**Target Domain:** `https://abaychess.com/`  
**Start Date:** December 1, 2026  

---

## Part A: Immediate Engineering & On-Page Implementation Plan (This Transformation)

### Priority 0 — Technical Crawlability, Indexability & Domain Hygiene
1. **Central SEO Configuration (`src/lib/seo.ts`):** Pin canonical origin to `https://abaychess.com` (separating SEO canonicals from local/dev callback `NEXT_PUBLIC_APP_URL=http://localhost:3000` and stale `.vercel.app` defaults).
2. **Dynamic `robots.txt` (`src/app/robots.ts`):** Allow crawling of public routes (`/`, `/online-chess`, `/ai-chess`, `/ethiopia`, `/leaderboard`, `/guides`, `/legal`); disallow `/api/`, `/admin`, `/owner`, `/wallet`, `/play`, `/game`, `/settings`, `/friends`, `/notifications`, `/history`, `/feedback`, `/complete-profile`, `/dev`, `/puzzles`, `/tournaments`.
3. **Dynamic `sitemap.xml` (`src/app/sitemap.ts`):** Emit canonical `https://abaychess.com` URLs for active, indexable public pages and dynamically mapped `/guides/[slug]` articles. Exclude all auth, private, redirected (`/legal/licenses`), disabled (`/puzzles`, `/tournaments`), and retired (`/pro`) routes.
4. **Canonical Host Redirect (`next.config.ts`):** Redirect `www.abaychess.com` -> `https://abaychess.com/:path*` (`308`). *(Requires DNS update by domain owner; see External Actions below.)*
5. **`noindex` Guardrails:**
   - Explicit `robots: { index: false, follow: false }` on `(protected)/layout.tsx`, `/sign-in`, `/sign-up`, `/admin/*`, `/owner/*`, `/complete-profile`, and disabled `/puzzles` & `/tournaments*`.
   - `X-Robots-Tag: noindex, nofollow` in `src/proxy.ts` for disabled `/puzzles` and `/tournaments*` responses plus protected/portal/auth responses so crawlers never index soft-404s or login walls.
   - Neutralize disabled `/puzzles` and `/tournaments` page titles/descriptions so they never advertise disabled features in metadata.
6. **Metadata Cleanup:** Fix all double-suffix titles (`| Abay Chess · Abay Chess`), add explicit `alternates.canonical` and page-specific `openGraph` / `twitter` metadata to every public page, and give `/legal/terms`, `/legal/privacy`, and `/legal/payments` distinct SEO titles and descriptions.

### Priority 1 — Homepage, SSR Content Delivery & Public Product Pages
1. **Homepage Optimization (`/`):**
   - Refine SEO title (`"Play Chess Online — 3D Multiplayer & AI Opponents | Abay Chess"` using `title.absolute` or template without duplication) and meta description.
   - Enhance hero H1/subheading & introductory context so both users and search engines immediately understand Abay Chess (3D rooms + 2D fallback, 5 AI personas with move explanations, free & ETB multiplayer, instant browser play), while preserving visual design and reducing guest CTA hydration CLS.
   - Server-preload public Convex data (`stats.landing`, `games.listLive`, `leaderboard.top`) in `src/app/page.tsx` and `src/app/leaderboard/page.tsx` with bounded timeouts so initial HTML contains real stats and top-rated rankings instead of loading skeletons (`aria-busy="true"`).
   - Add descriptive internal links to `/online-chess`, `/ai-chess`, `/ethiopia`, `/guides`, `/leaderboard`, and `/legal`.
2. **Public Product Landing Pages:**
   - `/online-chess`: Real-time multiplayer, time controls, widening rating window, direct challenges, pass-and-play, 3D rooms + 2D fallback, free & optional ETB staked play.
   - `/ai-chess`: Stockfish 18 / 11 in-browser engine + 5 Eve AI personas (`Pip`, `Marco`, `Ada`, `Viktor`, `Kasparova`), post-game analysis, PGN export.
   - `/ethiopia`: Ethiopian chess community hub, ETB wallet overview, Telebirr & Commercial Bank of Ethiopia verified pass-through rules, zero markup guarantee, university/club context.
3. **Content Hub & Original Guides (`/guides` & `/guides/[slug]`):**
   - Authoritative, non-templated chess guides across the four core clusters (Online Chess, Chess AI, Chess Learning, Ethiopian Chess Community), with transparent editorial attribution (`Abay Chess Editorial Team`), accurate chess examples, and natural links to product pages.

### Priority 2 — Structured Data & Social Preview
1. **JSON-LD (`src/components/seo/json-ld.tsx`):**
   - `Organization` & `WebSite` on `/`.
   - `WebApplication` accurately describing browser-based 3D/2D chess gameplay (zero fabricated ratings or review counts).
   - `BreadcrumbList` on all interior public pages (`/online-chess`, `/ai-chess`, `/ethiopia`, `/leaderboard`, `/guides`, `/guides/[slug]`, `/legal/*`).
   - `Article` on `/guides/[slug]` articles matching visible headings, descriptions, dates, and author.

### Priority 3 — Verification & Regression Testing
1. Automated Vitest suite verifying `robots.ts`, `sitemap.ts`, canonical URLs, unique titles/descriptions across all public pages, `noindex` on private/disabled/auth pages, and valid JSON-LD schemas.
2. Production `pnpm run build`, `tsc --noEmit`, `eslint`, and Playwright production SSR / Core Web Vitals / broken-link verification against `next start`.

---

## Part B: Prioritized 90-Day Post-Launch SEO Roadmap

### Days 1–30: Technical Stabilization, Indexing & Infrastructure Alignment
- **[External - Owner Approval Needed] Fix `www.abaychess.com` DNS:** Update `www.abaychess.com` A/CNAME record from `66.223.49.89` to Vercel (`cname.vercel-dns.com`) in DNS registrar (`hosting.businessidentity.llc`) and add `www.abaychess.com` in Vercel Domains redirecting `308` to `https://abaychess.com`.
- **[External - Vercel Env] Set `NEXT_PUBLIC_APP_URL=https://abaychess.com`** in Vercel Production environment variables so Chapa/email links and runtime references never fall back to `chess-game-beta-mocha.vercel.app`.
- **[External - Search Console & Bing]** Verify `abaychess.com` domain property via DNS TXT in Google Search Console and Bing Webmaster Tools; submit `https://abaychess.com/sitemap.xml`; inspect `/`, `/online-chess`, `/ai-chess`, `/ethiopia`, `/leaderboard`, and `/guides`.
- **Monitor Index Coverage & CWV:** Verify zero soft-404s, zero indexed `/play` / `/puzzles` / `/tournaments` / `/sign-in` URLs, and monitor real-user CrUX / Core Web Vitals (LCP <= 2.5s, INP <= 200ms, CLS <= 0.1).

### Days 31–60: Content Expansion & Ethiopian Community Outreach
- **Expand Chess Learning Cluster (2–3 guides/month):** Publish deep, original guides on *Chess Tactics for Beginners (Pins, Forks, Skewers)*, *How Chess Elo Ratings Work*, and *Understanding Time Controls (Bullet, Blitz, Rapid)*.
- **Ethiopian University & Club Partnerships:** Reach out to Ethiopian university chess clubs (e.g., AASTU, AAU student clubs) and Addis Ababa community chess groups to gather genuine feedback and earn organic community mentions.
- **Amharic Localization Evaluation (Future Sprint):** Only launch `/am` routes when full, human-reviewed Amharic translations exist for UI + guides (strictly avoiding machine-translated stub pages before adding `hreflang`).

### Days 61–90: Search Performance Iteration & Authority Building
- **Search Console CTR & Query Optimization:** Review top queries with high impressions and low CTR in GSC; refine title tags and meta descriptions on `/online-chess`, `/ai-chess`, `/ethiopia`, and `/guides/*` based on real query phrasing.
- **Internal Link Optimization:** Cross-link newly ranking guide articles to interactive features (`/play?mode=ai`, `/play?mode=online`, `/leaderboard`) based on user journey analytics.
- **Visual Asset Upgrades:** Generate bespoke 1200x630 Open Graph preview cards per major hub (`/online-chess`, `/ai-chess`, `/ethiopia`, `/guides`) and measure social share engagement.

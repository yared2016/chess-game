# Abay Chess — SEO Keyword Research, Positioning & Competitor Analysis

**Domain:** `https://abaychess.com/`  
**Prepared:** December 1, 2026  
**Methodology Note:** No paid keyword telemetry API (e.g., Google Ads Keyword Planner, Ahrefs, or Semrush) is connected to this environment. Accordingly, **search volume tiers and keyword difficulty assessments below are qualitative estimates based on live search landscape analysis and competitor SERP observation**, and are explicitly labeled as `[Estimate]`. No synthetic numeric search volumes or fabricated rankings are claimed.

---

## 1. Product Reality & Strategic Differentiation

Before mapping keywords, every target term must align strictly with what **Abay Chess** actually ships in production:

1. **Interactive 3D Chess Rooms + Instant 2D Mode:** Five atmospheric environments (`Classic Study`, `Space`, `Park`, `Neon Arcade`, `Minimal White`) with physically lit 3D chess pieces, custom colors/backdrops, camera presets, and automatic WebGL2 -> 2D board fallback.
2. **Five Distinct AI Opponents with Move Commentary:** Stockfish 18 (with Stockfish 11 WASM fallback) paired with five personalities (`Pip` 800, `Marco` 1100, `Ada` 1400, `Viktor` 1800, `Kasparova` 2300) that explain ideas and react after moves, plus post-game Stockfish evaluation and PGN export.
3. **Real-Time Multiplayer (Free & Optional ETB-Staked):** Rated matchmaking with widening rating windows, direct username/email challenges, time controls (Bullet, Blitz, Rapid, Unlimited), and local same-device pass-and-play.
4. **Ethiopian Birr (ETB) Payment Integration & Transparency:** Verified deposits and payouts supporting **Telebirr** and **Commercial Bank of Ethiopia (CBE)**, zero deposit/withdrawal platform markup, a 100% Net Withdrawal Guarantee, and transparent match rules (10% decisive pot rake; 100% refund on organic draws; 95% refund per player on mutual draws).
5. **Excluded / Disabled Features (Do NOT target):** Tournaments (`FEATURE_FLAGS.tournaments = false`), Tactical Puzzles (`FEATURE_FLAGS.puzzles = false`), CBE Birr (`OD-04`), and Pro/Tutor subscription (`/pro` returns `404`).

---

## 2. Competitor Analysis (Phase 13)

Live web search and SERP analysis of primary global and Ethiopian chess competitors:

| Platform | Positioning & Scale | SEO & Content Architecture | Strengths | Gaps / Abay Chess Opportunity |
|---|---|---|---|---|
| **Chess.com** | Largest global chess platform; casual to GM | Dedicated landing hubs (`/play`, `/play/online`, `/play/computer`, `/puzzles`, `/learn`, `/bots`), rich schema, massive user-generated & editorial content library, localized subdomains/folders | Massive domain authority, personality bots, 3D board toggle in settings, deep educational funnel | 3D is a flat board-skin setting rather than lit architectural rooms; no local Ethiopian ETB/Telebirr/CBE support; heavy paywalls on advanced features |
| **Lichess.org** | 100% free, open-source, ad-free chess server | Ultra-fast clean URLs (`/`, `/learn`, `/practice`, `/study`), open-source reputation, massive internal linking from studies/games | Zero friction, Stockfish + Maia bots, beloved by competitive players | Functional 2D-first aesthetic; minimal 3D atmospheric immersion; no AI move-by-move coaching commentary in-game; no Ethiopian payment ecosystem |
| **SparkChess / 3dchess.org** | Niche browser 3D chess sites | Exact-match / descriptive landing pages targeting `"3d chess online"`, `"play 3d chess"`, `"chess vs computer"` | Clear keyword alignment for visual 3D chess intent | Dated UI/visuals, limited modern WebGL lighting/rooms, weaker modern multiplayer/rating depth |
| **Chess.et** | Ethiopian chess community portal | Dedicated Ethiopia-focused positioning: Stockfish play, puzzles, analysis board, national Ethiopian club directory | Strong local Ethiopia relevance (`chess.et`), community club directory | Standard 2D board experience; no 3D atmospheric rooms; no personality-driven AI move commentary; no verified ETB staked play |
| **Abay Chess (`abaychess.com`)** | **Online 3D chess club & Ethiopian-enabled competitive platform** | Currently lacks `sitemap.xml`, `robots.txt`, canonicals, JSON-LD, feature landing pages, and content guides | **Distinctive triad:** (1) 5 lit 3D rooms + instant 2D, (2) 5 Stockfish-backed AI personas with natural-language move commentary, (3) Free + ETB multiplayer with Telebirr/CBE & transparent ledger policies | **Immediate opportunity:** Own `"3d multiplayer chess"`, `"chess ai with explanations"`, `"online chess ethiopia"`, and educational onboarding queries before building domain authority |

---

## 3. Keyword Universe & Search Intent Analysis (Phase 3)

### 3.1 Primary Keywords (Core Product Identity)
| Keyword | Search Intent | Difficulty `[Estimate]` | Volume Tier `[Estimate]` | Realistic Competitive Angle |
|---|---|---|---|---|
| `online chess game` | Transactional / Nav | Very High | High | Long-term target via homepage + `/online-chess` authority cluster |
| `play chess online` | Transactional | Very High | Very High | Homepage primary positioning; compete via differentiated 3D + AI angle |
| `online multiplayer chess` | Transactional | High | Medium-High | Dedicated `/online-chess` landing page + internal links from `/leaderboard` |
| `3d chess online` | Transactional / Visual | Medium | Medium | Strongest global differentiator (`/` + `/3d-chess` or `/online-chess`) |

### 3.2 Secondary & Feature-Intent Keywords
| Keyword | Search Intent | Difficulty `[Estimate]` | Volume Tier `[Estimate]` | Target Destination |
|---|---|---|---|---|
| `free chess online` | Transactional | High | High | `/` and `/online-chess` (emphasize free rated & unrated play) |
| `play chess against ai` | Transactional | High | High | `/ai-chess` |
| `chess ai opponent` | Transactional / Info | Medium | Medium | `/ai-chess` (5 personas from 800–2300 Elo) |
| `real-time chess online` | Transactional | Medium-High | Medium | `/online-chess` (bullet/blitz/rapid clocks + widening Elo window) |
| `multiplayer chess platform` | Commercial / Info | Medium-High | Medium | `/` and `/online-chess` |
| `online chess with friends` | Transactional | High | High | `/online-chess` & `/guides/play-chess-with-friends-online` |
| `chess leaderboard` / `chess elo rating` | Nav / Informational | Medium | Medium | `/leaderboard` |
| `play 3d chess in browser` | Transactional | Low-Medium | Low-Medium | `/` (WebGL2 + 2D fallback, no download required) |

### 3.3 Ethiopia-Focused Local & Regional Keywords
| Keyword | Search Intent | Difficulty `[Estimate]` | Volume Tier `[Estimate]` | Target Destination |
|---|---|---|---|---|
| `online chess ethiopia` | Transactional / Local | Low-Medium | Niche-Growing | `/ethiopia` |
| `play chess online ethiopia` | Transactional / Local | Low-Medium | Niche-Growing | `/ethiopia` |
| `ethiopian online chess` | Nav / Local | Low | Niche | `/ethiopia` + `/guides/chess-in-ethiopia` |
| `chess platform ethiopia` | Commercial / Local | Low | Niche | `/ethiopia` |
| `chess telebirr` / `chess etb` | Transactional / Local | Low | Niche | `/ethiopia` & `/legal/payments` |

### 3.4 Informational & Long-Tail Content Keywords (Phase 6)
| Keyword | Search Intent | Difficulty `[Estimate]` | Target Guide |
|---|---|---|---|
| `how to play chess online` | Informational | Medium-High | `/guides/how-to-play-chess-online` |
| `how to play against chess ai` / `chess ai explains moves` | Informational | Low-Medium | `/guides/how-to-play-against-chess-ai` |
| `chess rules for beginners` | Informational | High | `/guides/chess-rules-for-beginners` |
| `chess opening principles for beginners` | Informational | Medium | `/guides/chess-opening-principles` |
| `checkmate patterns every player should know` | Informational | Medium | `/guides/essential-checkmate-patterns` |
| `chess community ethiopia university chess` | Informational / Local | Low | `/guides/chess-in-ethiopia` |

---

## 4. Keyword-to-Page Mapping (Anti-Cannibalization Matrix)

Every primary search intent maps cleanly to one canonical public URL:

| Canonical Path | Primary Keyword | Secondary Keywords | Funnel Role |
|---|---|---|---|
| `/` | `play chess online` | `3d chess online`, `online chess game`, `multiplayer chess platform` | Brand & core product entry |
| `/online-chess` | `online multiplayer chess` | `free chess online`, `real-time chess online`, `online chess with friends` | Feature landing page (Online + Direct Challenge + Pass & Play) |
| `/ai-chess` | `play chess against ai` | `chess ai opponent`, `chess ai with commentary`, `stockfish chess online` | Feature landing page (5 AI Personas + Post-game analysis) |
| `/ethiopia` | `online chess ethiopia` | `play chess online ethiopia`, `ethiopian online chess`, `chess platform ethiopia` | Regional hub (ETB matches, Telebirr/CBE transparency, local community) |
| `/leaderboard` | `chess leaderboard` | `live chess ratings`, `top chess players` | Live competitive proof & social proof |
| `/guides` | `chess guides` | `learn chess online`, `chess strategy guides` | Content hub index |
| `/guides/how-to-play-chess-online` | `how to play chess online` | `how multiplayer chess works`, `online chess time controls` | Beginner onboarding guide |
| `/guides/how-to-play-against-chess-ai` | `how to play against chess ai` | `understanding chess ai moves`, `improve chess with ai feedback` | AI training & Stockfish explanation guide |
| `/guides/chess-rules-for-beginners` | `chess rules for beginners` | `castling en passant promotion rules`, `chess draws stalemate` | Core rules authority article |
| `/guides/chess-opening-principles` | `chess opening principles` | `chess tactics basics`, `checkmate patterns` | Foundational improvement guide |
| `/guides/chess-in-ethiopia` | `ethiopian chess community` | `ethiopia university chess`, `how students play chess online ethiopia` | Local community & educational resource |
| `/legal` | `abay chess legal policies` | `chess fair play rules`, `governance center` | Trust / E-E-A-T hub |
| `/legal/terms` | `abay chess terms of service` | `chess match escrow rules`, `anti-cheating policy` | Trust / Compliance |
| `/legal/privacy` | `abay chess privacy policy` | `ethiopian payment data protection` | Trust / Privacy |
| `/legal/payments` | `abay chess etb payments` | `telebirr chess payout`, `cbe zero markup chess` | Financial transparency |

*Note: `/play`, `/game/*`, `/wallet*`, `/profile*`, `/friends`, `/notifications`, `/settings`, `/feedback`, `/history`, `/sign-in`, `/sign-up`, `/admin*`, `/owner*`, `/puzzles`, and `/tournaments*` are strictly excluded from keyword targeting and marked `noindex`.*

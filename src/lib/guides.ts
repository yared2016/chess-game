export type GuideClusterId = "online-chess" | "chess-ai" | "chess-learning" | "ethiopian-chess";

export interface GuideDiagram {
  fen: string;
  caption: string;
  lastMove?: { from: string; to: string };
}

export interface GuideSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  diagram?: GuideDiagram;
}

export interface GuideArticle {
  slug: string;
  cluster: GuideClusterId;
  clusterLabel: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  targetKeyword: string;
  summary: string;
  readingTime: string;
  publishedAt: string;
  updatedAt: string;
  author: string;
  reviewedBy: string;
  intro: string;
  sections: GuideSection[];
  keyTakeaways: string[];
  relatedLinks: Array<{ href: string; label: string; description: string }>;
  sources?: Array<{ label: string; url: string }>;
}

export const GUIDE_CLUSTERS: Record<
  GuideClusterId,
  { label: string; description: string }
> = {
  "online-chess": {
    label: "Online Chess",
    description: "Matchmaking, time controls, friend challenges, and getting started cleanly.",
  },
  "chess-ai": {
    label: "Chess AI",
    description: "Understanding Stockfish engine lines, AI personalities, and practical feedback.",
  },
  "chess-learning": {
    label: "Chess Learning",
    description: "Core chess rules, opening principles, and repeatable checkmate patterns.",
  },
  "ethiopian-chess": {
    label: "Ethiopian Chess Community",
    description: "Ethiopian chess heritage, university clubs, and online play across Ethiopia.",
  },
};

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    slug: "how-to-play-chess-online",
    cluster: "online-chess",
    clusterLabel: "Online Chess",
    title: "How to Play Chess Online: Matchmaking, Time Controls, and Fair Play",
    seoTitle: "How to Play Chess Online — Matchmaking & Time Controls",
    metaDescription:
      "Learn how online multiplayer chess works on Abay Chess: choosing Bullet, Blitz, or Rapid clocks, rating-based matchmaking, playing with friends, and fair play rules.",
    targetKeyword: "how to play chess online",
    summary:
      "A practical guide to starting online chess matches, picking the right time control, challenging friends directly, and understanding server-side ratings and fair play.",
    readingTime: "6 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    author: "Abay Chess Editorial Team",
    reviewedBy: "Abay Chess Rules & Fair Play Review",
    intro:
      "Playing chess online removes the barrier of finding an over-the-board partner at the exact moment you want a game. Within seconds in a browser, you can sit across from a similarly rated opponent, practice against an engine, or challenge a friend directly. Understanding time controls, matchmaking windows, and basic online etiquette makes your first games far more enjoyable and productive.",
    sections: [
      {
        id: "choose-a-mode",
        heading: "1. Picking the right online mode",
        paragraphs: [
          "Most online chess platforms separate games into three core formats: rated matchmaking against random opponents near your skill level, direct challenges against friends, and unrated or practice matches against computer opponents.",
          "On Abay Chess, you can switch between physically lit 3D rooms and a crisp 2D board without changing how moves work. If you are new to online play, starting with a free rated match or a Beginner AI opponent lets you learn the interface and clock pacing with zero pressure.",
        ],
        bullets: [
          "Rated online matchmaking: pairs you with an opponent near your Elo rating, starting at ±200 points and widening every 10 seconds until a match begins.",
          "Direct player challenges: search a player by username or email, pick a time control, and play either free or optionally ETB-staked matches.",
          "Local pass-and-play: play two-player chess on one shared device with automatic board orientation between turns.",
        ],
      },
      {
        id: "time-controls",
        heading: "2. Understanding Bullet, Blitz, Rapid, and Unlimited clocks",
        paragraphs: [
          "Every timed online chess game uses two numbers — base minutes plus increment seconds per move (for example, 5+3 means 5 minutes total plus 3 seconds added after each move). Choosing the right clock matters more than most beginners realize.",
          "Bullet (1+0, 2+1) rewards fast mouse speed and pattern recognition, which can rush newer players into one-move blunders. Blitz (3+0, 3+2, 5+0, 5+3) balances tactical alertness with brisk pacing. Rapid (10+0, 15+10) gives you room to calculate candidate moves and verify threats before touching a piece.",
        ],
        bullets: [
          "Best for beginners: Rapid 10+0 or 15+10 so you have time to check hanging pieces.",
          "Best for daily practice: Blitz 5+3 (the 3-second increment prevents frantic last-second scrambling).",
          "Casual learning: Unlimited mode removes the clock when practicing with a friend or AI.",
        ],
      },
      {
        id: "ratings-and-fair-play",
        heading: "3. How online Elo ratings and fair play enforcement work",
        paragraphs: [
          "Online ratings track your expected score against opponents of different strengths. Beating a higher-rated player earns more rating points than beating a lower-rated player, and Abay Chess tracks overall, human-vs-human, and AI ratings separately so practice against bots never distorts your human competitive rating.",
          "Fair play integrity depends on human decision-making. Consulting external chess engines, opening databases, or outside assistance during an active rated or staked game violates competitive rules. Server-side move validation, telemetry monitoring, and post-game accuracy checks protect honest players.",
        ],
      },
      {
        id: "checklist-before-you-move",
        heading: "4. A three-second blunder check before every move",
        paragraphs: [
          "Before releasing a piece online, pause for three seconds and scan Checks, Captures, and Threats for both sides. This single habit eliminates the vast majority of early queen drops and back-rank mates.",
        ],
        diagram: {
          fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3",
          caption:
            "Classic Italian Game opening setup (1.e4 e5 2.Nf3 Nc6 3.Bc4): both central squares, knights, and White's bishop are developed cleanly before castling.",
          lastMove: { from: "f1", to: "c4" },
        },
      },
    ],
    keyTakeaways: [
      "Start with Rapid (10+0 or 15+10) or Blitz with increment (5+3) instead of 1-minute Bullet.",
      "Play free online matches or AI practice games first to build comfort with clock management.",
      "Use server-validated PGN exports to review mistakes after the game rather than rushing straight into a rematch.",
    ],
    relatedLinks: [
      {
        href: "/online-chess",
        label: "Explore Abay Chess Multiplayer",
        description: "See how matchmaking, direct challenges, and 3D rooms work.",
      },
      {
        href: "/guides/how-to-play-against-chess-ai",
        label: "Learn to Practice with Chess AI",
        description: "Use AI commentary and post-game Stockfish review to cut down blunders.",
      },
      {
        href: "/leaderboard",
        label: "View Live Leaderboard",
        description: "Inspect live player rankings across All, vs Humans, and vs AI pools.",
      },
    ],
    sources: [
      { label: "FIDE Laws of Chess", url: "https://handbook.fide.com/chapter/E012023" },
    ],
  },
  {
    slug: "how-to-play-against-chess-ai",
    cluster: "chess-ai",
    clusterLabel: "Chess AI",
    title: "How to Play Against Chess AI and Actually Improve Your Game",
    seoTitle: "How to Play Against Chess AI & Learn from Engine Moves",
    metaDescription:
      "Discover how Stockfish-powered AI opponents work on Abay Chess, why move commentary beats silent bots, and how to turn AI practice games into real rating gains.",
    targetKeyword: "how to play against chess ai",
    summary:
      "Why traditional chess engines feel robotic, how Abay Chess combines Stockfish candidate evaluation with five AI personalities, and how to use hints and game review effectively.",
    readingTime: "6 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    author: "Abay Chess Editorial Team",
    reviewedBy: "Abay Chess Engine & Coaching Review",
    intro:
      "Playing against a computer opponent is one of the fastest ways to test openings, practice endgames, and build confidence without waiting in a queue. However, playing a silent chess engine that simply crushes mistakes without explanation rarely teaches you why a position changed. Combining engine accuracy with clear move commentary bridges the gap between calculation and understanding.",
    sections: [
      {
        id: "how-ai-opponents-work",
        heading: "1. How modern browser chess AI generates and picks moves",
        paragraphs: [
          "Under the hood, Abay Chess runs the open-source Stockfish chess engine directly inside your browser via WebAssembly (Stockfish 18 by default, with an automatic Stockfish 11 fallback for browsers without WASM SIMD). Your computer calculates strong candidate moves locally without freezing the page.",
          "Instead of always firing the single sharpest grandmaster line, each AI difficulty tier follows a calibrated candidate selection policy and speaks in character after moving — explaining tactical themes, quiet development ideas, or missed threats.",
        ],
        bullets: [
          "Pip (Beginner · 800): Picks among the top 5 candidates and prefers quieter moves, giving beginners room to breathe plus up to 3 hints.",
          "Marco (Casual · 1100): Picks among the top 3 candidates with friendly commentary and up to 3 hints.",
          "Ada (Intermediate · 1400): Plays the top move ~70% of the time and names concrete tactical themes like pins, outposts, and tempo.",
          "Viktor (Advanced · 1800): Selects top engine moves at deeper search depth for disciplined tournament-style practice.",
          "Kasparova (Grandmaster · 2300): Plays full top-rank Stockfish lines with zero mercy for loose pawn moves.",
        ],
      },
      {
        id: "choosing-your-level",
        heading: "2. Matching your AI opponent to your training goal",
        paragraphs: [
          "A common mistake is choosing the hardest AI immediately. Losing in 18 moves teaches far less than navigating equal middlegames and winning or defending complex endgames.",
          "Choose an AI opponent roughly 100 to 250 Elo points above your current win zone when practicing calculation, and drop down one tier when rehearsing a brand-new opening structure so you reach move 25 consistently.",
        ],
      },
      {
        id: "hints-and-takebacks",
        heading: "3. Using hints, take-backs, and post-game Stockfish analysis",
        paragraphs: [
          "At Beginner and Casual levels, Abay Chess provides three hints per game. Treat a hint as a diagnostic check: before asking, decide which two moves you are considering, then compare your candidate against the suggested idea.",
          "Take-backs are permitted in AI and local games (never in rated online multiplayer, and AI games where take-backs are used do not affect your AI rating). After the game finishes, open the analysis review or download the PGN file to inspect the exact move where the evaluation swung.",
        ],
        diagram: {
          fen: "r2qk2r/ppp2ppp/2n1bn2/3pp3/4P3/1NN5/PPPPBPPP/R1BQK2R w KQkq - 2 7",
          caption:
            "Typical middlegame transition: Ada-level and Viktor-level opponents test whether you spot central tension, piece coordination, and king safety before pushing flank pawns.",
          lastMove: { from: "c8", to: "e6" },
        },
      },
    ],
    keyTakeaways: [
      "Play AI opponents slightly above your comfort zone rather than jumping straight to 2300 Elo.",
      "Read move commentary to learn positional reasons (pins, outposts, king safety) instead of memorizing single lines.",
      "Review finished games in Stockfish analysis mode to identify your biggest single evaluation swing.",
    ],
    relatedLinks: [
      {
        href: "/ai-chess",
        label: "Meet All Five Abay Chess AI Opponents",
        description: "Compare Pip, Marco, Ada, Viktor, and Kasparova side by side.",
      },
      {
        href: "/guides/chess-opening-principles",
        label: "Study Chess Opening Principles",
        description: "Apply center control and development against Ada and Viktor.",
      },
    ],
    sources: [
      { label: "Stockfish Open-Source Chess Engine", url: "https://stockfishchess.org/" },
    ],
  },
  {
    slug: "chess-rules-for-beginners",
    cluster: "chess-learning",
    clusterLabel: "Chess Learning",
    title: "Chess Rules for Beginners: Setup, Special Moves, and Every Way a Game Ends",
    seoTitle: "Chess Rules for Beginners — Special Moves & Draws",
    metaDescription:
      "A clear, accurate beginner's guide to chess rules: board orientation, piece movement, castling, en passant, pawn promotion, checkmate, and all draw rules.",
    targetKeyword: "chess rules for beginners",
    summary:
      "Master the complete official rules of chess — including the three special rules beginners often miss and the exact difference between checkmate, stalemate, and repetition draws.",
    readingTime: "8 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    author: "Abay Chess Editorial Team",
    reviewedBy: "Abay Chess Rules & Fair Play Review",
    intro:
      "Chess takes only minutes to learn yet rewards a lifetime of study. Whether you are playing your first game in 3D or teaching a friend across one device, knowing the exact movement rules, special moves, and draw conditions ensures there are never surprises at the board.",
    sections: [
      {
        id: "board-setup",
        heading: "1. Setting up the board properly ('White on right')",
        paragraphs: [
          "The chessboard is an 8×8 grid of alternating light and dark squares. When sitting at the board, always verify that the bottom-right corner square (h1 for White, a8 for Black) is a light square.",
          "Rooks stand in the corners, Knights sit beside them, Bishops flank the royal pair, the Queen takes her own color (light Queen on d1, dark Queen on d8), and the King takes the remaining central square. Eight Pawns form the front row on the second rank.",
        ],
        diagram: {
          fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          caption:
            "Starting chess position: h1 and a8 are light squares, and each Queen begins on her matching color (d1 light, d8 dark).",
        },
      },
      {
        id: "how-pieces-move",
        heading: "2. How each chess piece moves and captures",
        paragraphs: [
          "Each piece has a distinct movement pattern and captures by landing on an occupied enemy square (except pawns, which move forward but capture diagonally).",
        ],
        bullets: [
          "King: moves 1 square in any direction; never allowed to move into check.",
          "Queen: moves any number of open squares horizontally, vertically, or diagonally.",
          "Rook: moves any number of open squares horizontally or vertically.",
          "Bishop: moves any number of open squares diagonally (staying on its starting square color forever).",
          "Knight: moves in an 'L' shape (two squares in one direction plus one perpendicular) and is the only piece that jumps over others.",
          "Pawn: advances 1 square forward (or 2 squares on its very first move) and captures 1 square diagonally forward.",
        ],
      },
      {
        id: "special-rules",
        heading: "3. The three special moves: Castling, En Passant, and Promotion",
        paragraphs: [
          "Castling moves your King two squares toward a Rook while jumping the Rook to the opposite side of the King — all in a single turn. You can castle only if neither the King nor that Rook has moved, no pieces stand between them, and the King is neither in check nor passing through or landing on an attacked square.",
          "En passant ('in passing') lets a Pawn capture an adjacent enemy Pawn that just advanced two squares from its starting rank, as if it had only moved one square — but only on the very next turn.",
          "Pawn promotion happens automatically when a Pawn reaches the far edge of the board (8th rank for White, 1st for Black): it must immediately transform into a Queen, Rook, Bishop, or Knight of the same color.",
        ],
      },
      {
        id: "checkmate-and-draws",
        heading: "4. Checkmate vs. Stalemate and the 5 ways a game draws",
        paragraphs: [
          "Check means a King is directly attacked and must escape immediately by moving the King, blocking the check, or capturing the attacker. Checkmate occurs when a King is in check with zero legal escapes — ending the game immediately.",
          "Stalemate is NOT a win: if the player to move is NOT in check yet has zero legal moves anywhere on the board, the game ends in an immediate draw.",
        ],
        bullets: [
          "Stalemate: side to move has no legal moves and is not in check.",
          "Threefold repetition: the exact same position (with the same turn, castling rights, and en passant availability) occurs three times.",
          "Fifty-move rule: 50 consecutive moves by both sides pass with zero pawn moves and zero captures.",
          "Insufficient material: neither side has enough pieces to force checkmate (for example, King vs. King, or King + Bishop vs. King).",
          "Mutual draw agreement: both players explicitly agree to end the game in a draw.",
        ],
      },
    ],
    keyTakeaways: [
      "Always verify 'White on right' (h1/a8 light) and 'Queen on her color' before a game starts.",
      "You cannot castle out of check, through check, or into check.",
      "Watch closely for stalemate when far ahead in material — always verify the enemy King stays either in check or has a legal square.",
    ],
    relatedLinks: [
      {
        href: "/guides/chess-opening-principles",
        label: "Next: Chess Opening Principles",
        description: "Learn what to do on moves 1–10 once you know how pieces move.",
      },
      {
        href: "/ai-chess",
        label: "Practice Against Pip (Beginner AI)",
        description: "Test these rules with friendly explanations and up to 3 hints per game.",
      },
    ],
    sources: [
      { label: "FIDE Laws of Chess", url: "https://handbook.fide.com/chapter/E012023" },
    ],
  },
  {
    slug: "chess-opening-principles",
    cluster: "chess-learning",
    clusterLabel: "Chess Learning",
    title: "Chess Opening Principles & Essential Checkmate Patterns",
    seoTitle: "Chess Opening Principles & Checkmate Patterns",
    metaDescription:
      "Master the three core chess opening principles — center control, piece development, and king safety — plus practical checkmate patterns with board diagrams.",
    targetKeyword: "chess opening principles",
    summary:
      "Instead of memorizing 20 moves of opening theory, learn the timeless principles that build strong positions every game and the checkmate patterns that close games out.",
    readingTime: "7 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    author: "Abay Chess Editorial Team",
    reviewedBy: "Abay Chess Coaching Review",
    intro:
      "Beginners often try to memorize long sequences of grandmaster opening moves, only to feel lost the moment an opponent plays something unexpected on move 4. Opening principles solve that problem permanently: they guide every decision in the first ten moves regardless of what your opponent chooses.",
    sections: [
      {
        id: "golden-principles",
        heading: "1. The three golden opening principles",
        paragraphs: [
          "Every strong chess opening accomplishes three jobs in roughly the first 8 to 10 moves: contesting the center, developing minor pieces efficiently, and tucking the King into safety.",
        ],
        bullets: [
          "Control the center (e4, d4, e5, d5): central pawns and knights reach both sides of the board and restrict your opponent's space.",
          "Develop Knights and Bishops before the Queen: bring Knights toward the center (Nf3/Nc3) and Bishops onto active diagonals rather than pushing edge pawns or wandering early with the Queen.",
          "Castle early and connect Rooks: moving the King off the central files protects it from open-file attacks and brings a Rook toward the middle.",
        ],
      },
      {
        id: "opera-game-lesson",
        heading: "2. Why rapid development beats pawn-grabbing (The Opera Game lesson)",
        paragraphs: [
          "Paul Morphy's famous 1858 Paris game — featured right on the Abay Chess homepage 3D board — is the clearest demonstration of development over greed. Morphy sacrificed material to open central files, brought every Rook and Bishop into play with tempo, and delivered checkmate while his opponents' back-rank pieces sat sleeping on move 17.",
        ],
        diagram: {
          fen: "1n1R1k2/5p1p/4q3/8/2B1P3/1Q3N2/5PPP/4K2R b K - 0 17",
          caption:
            "Final position of Morphy vs. Duke Karl & Count Isouard (Paris, 1858): 17.Rd8# delivers back-rank checkmate supported by the Bishop on g5/c4 diagonal control.",
          lastMove: { from: "d1", to: "d8" },
        },
      },
      {
        id: "essential-checkmates",
        heading: "3. Four checkmate patterns every improving player should recognize",
        paragraphs: [
          "Most amateur games are decided not by obscure endgame theory, but by recognizing classic mating nets one or two moves before your opponent sees them.",
        ],
        bullets: [
          "Back-Rank Mate: a Rook or Queen delivers check along the 8th (or 1st) rank when the enemy King is trapped behind three unmoved pawns. Creating 'luft' (like h3 or g3) or guarding the back rank prevents sudden disasters.",
          "Queen + Bishop Battery (Scholar's & Greco patterns): targeting f7/f2 with two pieces. Learn to defend f7 calmly with moves like ...Qe7 or ...Nf6 rather than panicking.",
          "Smothered Mate: a Knight delivers checkmate to a King completely boxed in by its own pieces.",
          "Two-Rook / Queen-Rook Ladder Mate: pushing a lone enemy King systematically toward the edge rank by rank without accidentally causing stalemate.",
        ],
      },
    ],
    keyTakeaways: [
      "Play for the center with pawns and minor pieces before launching wing attacks.",
      "Castle within the first 10 moves in open positions so Rooks can enter central files.",
      "Always check whether your castled King has an escape square ('luft') once Rooks leave the back rank.",
    ],
    relatedLinks: [
      {
        href: "/guides/chess-rules-for-beginners",
        label: "Review Beginner Chess Rules",
        description: "Double-check castling, en passant, and stalemate boundaries.",
      },
      {
        href: "/ai-chess",
        label: "Test Openings vs Ada (1400 AI)",
        description: "Practice development principles against an AI coach that explains tempo and pins.",
      },
    ],
  },
  {
    slug: "chess-in-ethiopia",
    cluster: "ethiopian-chess",
    clusterLabel: "Ethiopian Chess Community",
    title: "Chess in Ethiopia: Senterej Heritage, University Clubs, and Playing Online",
    seoTitle: "Chess in Ethiopia — Clubs, Heritage & Online Play",
    metaDescription:
      "Explore chess in Ethiopia: from Senterej heritage and the Ethiopian Chess Federation to university clubs, student practice, and free or ETB online play on Abay Chess.",
    targetKeyword: "ethiopian chess community",
    summary:
      "How Ethiopian chess spans historic Senterej traditions, FIDE-affiliated federation and university competition, and accessible online play in Ethiopian Birr (ETB) or for free.",
    readingTime: "6 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    author: "Abay Chess Editorial Team",
    reviewedBy: "Abay Chess Community & Policy Review",
    intro:
      "Chess in Ethiopia combines centuries-old strategic culture with a growing modern competitive scene across Addis Ababa, regional clubs, and university campuses. Making high-quality online chess accessible — without requiring international dollar cards or heavy desktop downloads — helps students, club players, and casual fans practice consistently from anywhere.",
    sections: [
      {
        id: "senterej-and-fide",
        heading: "1. From Senterej heritage to modern FIDE chess in Ethiopia",
        paragraphs: [
          "Long before digital chess clocks, Ethiopia developed Senterej (ሰንጠረዥ), a distinctive historical cousin of shatranj featuring an open mobilization opening phase where both players moved simultaneously until the first capture occurred.",
          "Today, modern international chess in Ethiopia is overseen by the Ethiopian Chess Federation (ECF), affiliated with FIDE, coordinating national championships, arbiter training, club meetups, and inter-university sporting events such as campus tournaments at institutions including Addis Ababa University and Addis Ababa Science and Technology University (AASTU).",
        ],
      },
      {
        id: "university-and-student-practice",
        heading: "2. How Ethiopian students and club players can train online",
        paragraphs: [
          "Consistent daily play and structured post-game review are often limited by campus schedules or travel between neighborhoods. Browser-based chess bridges those gaps when it loads cleanly on everyday laptops and mobile phones.",
        ],
        bullets: [
          "Zero download required: Abay Chess runs in standard browsers with automatic fallback to crisp 2D mode on low-power devices or phones without WebGL2.",
          "Built-in Stockfish engine fallback: browsers automatically select Stockfish 18 or lighter Stockfish 11 so AI training works even on modest hardware.",
          "Direct friend challenges: campus club teammates can challenge each other by username or email across Rapid, Blitz, or Unlimited clocks.",
        ],
      },
      {
        id: "etb-accessibility",
        heading: "3. Free play vs. transparent Ethiopian Birr (ETB) matches",
        paragraphs: [
          "On Abay Chess, every AI practice game, local pass-and-play session, and standard online multiplayer queue can be played completely free. For eligible adult players (18+) who choose optional ETB-staked multiplayer matches, the platform integrates Ethiopian Birr workflows directly with Telebirr and Commercial Bank of Ethiopia (CBE) transfers.",
          "Financial rules are published transparently in the Legal & Payment Policy portal: Abay Chess charges 0.00 ETB markup on deposits and withdrawals, guarantees 100% net withdrawal payouts of the requested amount, refunds 100% on organic chess draws (stalemate, repetition, 50-move, insufficient material), and enforces fair-play telemetry across competitive play.",
        ],
      },
    ],
    keyTakeaways: [
      "Play free rated matches, friend challenges, or Stockfish-backed AI practice anytime in your browser.",
      "Light 2D mode and Stockfish 11 fallback keep gameplay responsive across mobile and campus connections.",
      "Optional ETB matches follow published Telebirr/CBE pass-through rules with zero deposit or withdrawal markup.",
    ],
    relatedLinks: [
      {
        href: "/ethiopia",
        label: "Abay Chess Ethiopia Overview",
        description: "Learn about local ETB channels, net withdrawal guarantees, and fair play.",
      },
      {
        href: "/legal/payments",
        label: "Read Official ETB Payment & Tariff Policy",
        description: "Inspect verified Telebirr and CBE transfer schedules and rules.",
      },
    ],
    sources: [
      {
        label: "Ethiopian Chess Federation",
        url: "https://ethiopianchessfederation.org/",
      },
      {
        label: "Senterej (Traditional Ethiopian Chess) — Wikipedia",
        url: "https://en.wikipedia.org/wiki/Senterej",
      },
    ],
  },
];

export function getGuideBySlug(slug: string): GuideArticle | undefined {
  return GUIDE_ARTICLES.find((article) => article.slug === slug);
}

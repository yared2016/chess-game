import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Coins, Globe, ShieldCheck, Smartphone } from "lucide-react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, buildBreadcrumbSchema } from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { Section } from "@/components/ui-kit/section";
import { buttonVariants } from "@/components/ui/button";
import { buildPublicMetadata } from "@/lib/seo";
import { cn } from "@/lib/ui";

export const metadata: Metadata = buildPublicMetadata({
  title: "Online Chess in Ethiopia — Free Play & Verified ETB Matches",
  description:
    "Play chess online in Ethiopia on Abay Chess. Enjoy free multiplayer, AI training, and optional ETB-staked matches with Telebirr and CBE support, zero markup, and 100% net payouts.",
  path: "/ethiopia",
  keywords: [
    "online chess ethiopia",
    "play chess online ethiopia",
    "ethiopian online chess",
    "chess platform ethiopia",
    "chess telebirr etb",
  ],
});

const GUARANTEES = [
  {
    title: "0.00 ETB Deposit & Withdrawal Markup",
    description:
      "Abay Chess levies zero platform markup on incoming deposits or outgoing player payouts. Platform revenue comes strictly from settled match commission.",
  },
  {
    title: "100% Net Withdrawal Guarantee",
    description:
      "When you request X ETB (minimum 100.00 ETB for standard withdrawals, or full remaining balance on account closure), you receive exactly X ETB.",
  },
  {
    title: "Telebirr & Commercial Bank of Ethiopia (CBE)",
    description:
      "Verified Ethiopian payment channels with full transfer fee transparency displayed prior to confirmation.",
  },
  {
    title: "Clear Match & Draw Rules",
    description:
      "Decisive wins pay 90% of the gross pot (10% platform rake). Organic draws (stalemate, repetition, 50-move, insufficient material) refund 100% with 0% commission; mutual draws refund 95% of each original stake.",
  },
];

export default function EthiopiaChessPage() {
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Online Chess in Ethiopia", path: "/ethiopia" },
        ])}
      />

      <Section width="app" padding="md" className="flex-1 pt-8 sm:pt-12 pb-14">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Online Chess in Ethiopia" },
          ]}
        />

        <header className="space-y-5 pb-10 border-b border-border/70 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Ethiopian Chess &amp; Local Currency Support
          </p>
          <Display level={1} className="text-[2.25rem] leading-[1.05] sm:text-[3.25rem]">
            Online chess built for players in <em>Ethiopia</em> and worldwide.
          </Display>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Abay Chess brings responsive browser-based 3D and 2D chess to players across Ethiopia —
            combining free practice against Stockfish AI and global matchmaking with optional
            Ethiopian Birr (ETB) matches backed by Telebirr and Commercial Bank of Ethiopia (CBE).
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/sign-up"
              prefetch={false}
              className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
            >
              Join Abay Chess Free
            </Link>
            <Link
              href="/legal/payments"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
            >
              Read ETB Payment Policy
            </Link>
          </div>
        </header>

        {/* Free & Accessible Architecture */}
        <section aria-labelledby="ethiopia-access-heading" className="py-10 space-y-6">
          <h2 id="ethiopia-access-heading" className="font-display text-2xl sm:text-3xl text-foreground">
            Designed for everyday devices and connections
          </h2>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <Smartphone className="size-5 text-primary" aria-hidden />
              <h3 className="text-base font-bold text-foreground">
                Lightweight 2D &amp; Adaptive 3D
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Mobile devices stay fast with 2D-first hero rendering and automatic quality scaling,
                while desktop browsers unlock full WebGL2 3D rooms without any app store download.
              </p>
            </article>

            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <Globe className="size-5 text-primary" aria-hidden />
              <h3 className="text-base font-bold text-foreground">
                Always-Free Modes for Practice &amp; Clubs
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                AI games, local pass-and-play, direct free challenges with university teammates, and
                un-staked online rated matchmaking are 100% free with no subscription required.
              </p>
            </article>

            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <Coins className="size-5 text-primary" aria-hidden />
              <h3 className="text-base font-bold text-foreground">
                Optional ETB-Staked Matches (18+)
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Eligible adult players can deposit Ethiopian Birr via verified Telebirr or CBE
                channels, compete in escrowed matches, and withdraw winnings under transparent rules.
              </p>
            </article>
          </div>
        </section>

        {/* Financial Transparency */}
        <section aria-labelledby="ethiopia-finance-heading" className="py-10 border-t border-border/70 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="ethiopia-finance-heading" className="font-display text-2xl sm:text-3xl text-foreground">
                Published ETB Ledger &amp; Payout Guarantees
              </h2>
              <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
                Every fee band and payout rule is documented publicly in our Legal &amp; Policy
                Center prior to any deposit or withdrawal request.
              </p>
            </div>
            <ShieldCheck className="size-6 text-emerald-500 hidden sm:block" aria-hidden />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {GUARANTEES.map((item) => (
              <div key={item.title} className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="size-4.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                  <h3 className="text-sm font-bold text-foreground">{item.title}</h3>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed pl-7">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Ethiopian Chess Community Guide Link */}
        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-xl font-bold text-foreground">
              Explore Ethiopian Chess Heritage &amp; Student Practice
            </h2>
            <p className="text-sm text-muted-foreground">
              Read our guide covering Senterej traditions, Ethiopian university chess clubs, and how
              players train online with free and ETB-supported tools.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/guides/chess-in-ethiopia"
              className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
            >
              <span>Read Ethiopia Chess Guide</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/legal/terms"
              className={cn(buttonVariants({ variant: "ghost" }), "gap-1.5")}
            >
              <span>Terms &amp; Fair Play</span>
            </Link>
          </div>
        </section>
      </Section>

      <LandingFooter />
    </div>
  );
}

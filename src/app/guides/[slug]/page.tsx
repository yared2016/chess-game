import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Calendar, CheckCircle2, Clock, ExternalLink, UserCheck } from "lucide-react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import {
  JsonLd,
  buildArticleSchema,
  buildBreadcrumbSchema,
} from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { MiniBoard } from "@/components/ui-kit/mini-board";
import { Section } from "@/components/ui-kit/section";
import { buttonVariants } from "@/components/ui/button";
import { GUIDE_ARTICLES, getGuideBySlug } from "@/lib/guides";
import { buildPublicMetadata } from "@/lib/seo";
import type { SquareId } from "@/lib/types";
import { cn, focusRing } from "@/lib/ui";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getGuideBySlug(slug);
  if (!article) {
    return {};
  }

  return buildPublicMetadata({
    title: article.seoTitle,
    description: article.metaDescription,
    path: `/guides/${article.slug}`,
    keywords: [article.targetKeyword, article.clusterLabel, "Abay Chess"],
    ogType: "article",
    publishedTime: `${article.publishedAt}T00:00:00.000Z`,
    modifiedTime: `${article.updatedAt}T00:00:00.000Z`,
    authors: [article.author],
    imageAlt: `${article.title} — Abay Chess Guide`,
  });
}

export default async function GuideArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getGuideBySlug(slug);
  if (!article) {
    notFound();
  }

  const path = `/guides/${article.slug}`;

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Chess Guides", path: "/guides" },
            { name: article.title, path },
          ]),
          buildArticleSchema({
            title: article.title,
            description: article.metaDescription,
            path,
            publishedAt: article.publishedAt,
            updatedAt: article.updatedAt,
            author: article.author,
            section: article.clusterLabel,
          }),
        ]}
      />

      <Section width="app" padding="md" className="flex-1 pt-8 sm:pt-12 pb-16">
        <div className="mx-auto max-w-4xl">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Chess Guides", href: "/guides" },
              { label: article.clusterLabel },
            ]}
          />

          <article className="space-y-8">
            <header className="space-y-4 pb-8 border-b border-border/70">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="rounded-full bg-primary/10 px-3 py-0.5 font-semibold text-primary">
                  {article.clusterLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden />
                  {article.readingTime}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" aria-hidden />
                  Updated {article.updatedAt}
                </span>
              </div>

              <Display level={1} className="text-[2rem] leading-[1.08] sm:text-[2.75rem]">
                {article.title}
              </Display>

              <p className="text-base leading-relaxed text-muted-foreground">
                {article.intro}
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="size-3.5 text-primary" aria-hidden />
                  <span>
                    Author: <strong className="text-foreground">{article.author}</strong>
                  </span>
                </span>
                <span>
                  Reviewed by: <strong className="text-foreground">{article.reviewedBy}</strong>
                </span>
              </div>
            </header>

            {/* Quick Table of Contents */}
            <nav
              aria-label="Article contents"
              className="rounded-2xl border border-border/80 bg-card/60 p-5 space-y-2"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                In this guide
              </h2>
              <ul className="grid gap-1.5 sm:grid-cols-2 text-sm">
                {article.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className={cn("text-primary hover:underline underline-offset-4", focusRing)}
                    >
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Body Sections */}
            <div className="space-y-10">
              {article.sections.map((section) => (
                <section key={section.id} id={section.id} className="scroll-mt-20 space-y-4">
                  <h2 className="font-display text-2xl text-foreground">{section.heading}</h2>

                  {section.paragraphs.map((paragraph, idx) => (
                    <p key={idx} className="text-[15px] leading-relaxed text-muted-foreground">
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets && section.bullets.length > 0 ? (
                    <ul className="space-y-2.5 rounded-2xl border border-border/70 bg-card/50 p-5">
                      {section.bullets.map((bullet, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
                        >
                          <CheckCircle2
                            className="size-4 text-primary shrink-0 mt-1"
                            aria-hidden
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {section.diagram ? (
                    <figure className="my-4 rounded-2xl border border-border bg-card p-5 flex flex-col sm:flex-row items-center gap-6">
                      <MiniBoard
                        fen={section.diagram.fen}
                        lastMove={
                          section.diagram.lastMove
                            ? {
                                from: section.diagram.lastMove.from as SquareId,
                                to: section.diagram.lastMove.to as SquareId,
                              }
                            : null
                        }
                        size={200}
                        label={section.diagram.caption}
                        className="rounded-lg shrink-0"
                      />
                      <figcaption className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                        <span className="block font-semibold text-foreground mb-1">
                          Board Example
                        </span>
                        {section.diagram.caption}
                      </figcaption>
                    </figure>
                  ) : null}
                </section>
              ))}
            </div>

            {/* Key Takeaways */}
            <section
              aria-labelledby="key-takeaways-heading"
              className="rounded-2xl border border-primary/30 bg-primary/5 p-6 space-y-3"
            >
              <h2 id="key-takeaways-heading" className="text-base font-bold text-foreground">
                Key Takeaways
              </h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {article.keyTakeaways.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-xs font-bold text-primary mt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Sources (when referenced) */}
            {article.sources && article.sources.length > 0 ? (
              <section aria-labelledby="sources-heading" className="border-t border-border/60 pt-6 space-y-2">
                <h2 id="sources-heading" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  References &amp; Official Standards
                </h2>
                <ul className="flex flex-wrap gap-4 text-xs">
                  {article.sources.map((source) => (
                    <li key={source.url}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-primary hover:underline underline-offset-4"
                      >
                        <span>{source.label}</span>
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {/* Put It Into Practice CTA + Related Guides */}
            <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-foreground">
                    Practice on the Abay Chess board
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Apply these ideas in free online matches, local pass-and-play, or against our
                    five AI opponents.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    href="/sign-up"
                    prefetch={false}
                    className={cn(buttonVariants({ size: "sm" }))}
                  >
                    Create free account
                  </Link>
                  <Link
                    href="/play"
                    prefetch={false}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    Open Play Lobby
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-4 border-t border-border/60">
                {article.relatedLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "group rounded-xl border border-border/80 bg-background/60 p-4 hover:border-primary/40 transition-colors",
                      focusRing,
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-primary">
                      <span>{link.label}</span>
                      <ArrowRight
                        className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{link.description}</p>
                  </Link>
                ))}
              </div>
            </section>
          </article>
        </div>
      </Section>

      <LandingFooter />
    </div>
  );
}

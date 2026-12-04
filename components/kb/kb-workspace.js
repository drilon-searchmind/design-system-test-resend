"use client";

import Link from "next/link";

import { KbDirectory } from "@/components/kb/kb-directory";
import { KbPageHeader } from "@/components/kb/kb-page-header";
import { KbSectionCards } from "@/components/kb/kb-section-cards";
import { routes, kbArticleHref } from "@/config/routes";
import { getKnowledgeSectionById } from "@/lib/crm/knowledge-data";
import { kbArticleSummary } from "@/lib/crm/knowledge-utils";
import { cn } from "@/lib/utils";

/**
 * @param {{
 *   bundle: {
 *     articles: import("@/lib/crm/knowledge-utils").KnowledgeArticleView[];
 *     stats: {
 *       totalPublished: number;
 *       drafts: number;
 *       sectionsUsed: number;
 *       lastUpdatedIso: string | null;
 *     };
 *     featured: import("@/lib/crm/knowledge-utils").KnowledgeArticleView[];
 *   };
 *   initialSectionId?: string;
 *   initialAuthorId?: string;
 * }} props
 */
export function KbWorkspace({ bundle, initialSectionId, initialAuthorId }) {
  const featured = bundle.featured.slice(0, 4);
  const hasFeatured = featured.length > 0;
  const hasArticles = bundle.articles.length > 0;

  return (
    <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
      <KbPageHeader stats={bundle.stats} />

      {hasArticles ?
        <KbSectionCards articles={bundle.articles} activeSectionId={initialSectionId} />
      : null}

      {!hasArticles ?
        <section className="tally-panel flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-sans text-[14px] font-medium text-fg">Ingen artikler endnu</p>
          <p className="max-w-prose font-sans text-[12px] text-fg-muted">
            Opret den første wiki-side — et kort resumé skrives automatisk med AI, når du gemmer.
          </p>
          <Link
            href={routes.kbNew}
            className="inline-flex h-8 items-center rounded-md border border-agency-brand-border bg-agency-brand px-3 font-sans text-[12px] font-medium text-white"
          >
            Ny artikel
          </Link>
        </section>
      : <div
          className={cn(
            "grid gap-[length:var(--ds-studio-stack)]",
            hasFeatured && "lg:grid-cols-[minmax(260px,0.9fr)_minmax(0,2.1fr)] lg:items-start",
          )}
        >
          {hasFeatured ?
            <section className="tally-panel p-4 md:p-5" aria-labelledby="kb-featured-heading">
              <h2
                id="kb-featured-heading"
                className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-soft"
              >
                Udvalgte
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {featured.map((art, index) => {
                  const section = getKnowledgeSectionById(art.sectionId);
                  const summary = kbArticleSummary(art, index === 0 ? 140 : 90);
                  const isLatest = index === 0;
                  const hasBanner = Boolean(art.headerImageUrl?.trim());

                  return (
                    <li key={art.slug}>
                      <Link
                        href={kbArticleHref(art.slug)}
                        className={cn(
                          "group flex flex-col overflow-hidden rounded-xl border border-border-soft bg-surface-muted/30 transition-colors",
                          "hover:border-agency-brand-border hover:bg-agency-brand-soft/20",
                        )}
                      >
                        {hasBanner ?
                          <div
                            className={cn(
                              "relative w-full overflow-hidden border-b border-border-soft bg-surface-muted",
                              isLatest ? "aspect-[16/9]" : "aspect-[2/1]",
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={art.headerImageUrl}
                              alt=""
                              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </div>
                        : null}
                        <span className="flex flex-col p-3">
                          {isLatest ?
                            <span className="mb-1.5 w-fit rounded-md border border-agency-brand-border bg-agency-brand-soft px-1.5 py-0.5 font-sans text-[9px] font-semibold uppercase tracking-wide text-agency-brand">
                              Nyeste
                            </span>
                          : null}
                          <span className="font-sans text-[13px] font-semibold tracking-tight text-fg group-hover:text-agency-brand">
                            {art.icon ? <span className="mr-1">{art.icon}</span> : null}
                            {art.title}
                          </span>
                          {summary ?
                            <span
                              className={cn(
                                "mt-1.5 font-sans text-[12px] leading-snug text-fg-muted",
                                isLatest ? "line-clamp-3" : "line-clamp-2",
                              )}
                            >
                              {summary}
                            </span>
                          : null}
                          <span className="mt-2 font-sans text-[10px] text-fg-quiet">
                            {section?.name ?? "Wiki"} · {art.readingMinutes} min
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          : null}

          <KbDirectory
            key={`${initialSectionId ?? ""}|${initialAuthorId ?? ""}`}
            articles={bundle.articles}
            allArticles={bundle.articles}
            initialSectionId={initialSectionId}
            initialAuthorId={initialAuthorId}
          />
        </div>
      }
    </div>
  );
}

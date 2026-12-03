import Link from "next/link";

import { KbAuthorChip } from "@/components/kb/kb-author-chip";
import { KbTableOfContents } from "@/components/kb/kb-table-of-contents";
import { kbArticleSummary } from "@/lib/crm/knowledge-utils";
import { routes, kbArticleEditHref, kbArticleHref } from "@/config/routes";
import { formatIsoDateDa } from "@/lib/crm/format-da";
import { getKnowledgeSectionById } from "@/lib/crm/knowledge-data";

/**
 * @param {{
 *   article: import("@/lib/crm/knowledge-utils").KnowledgeArticleView;
 *   childArticles?: { slug: string; title: string }[];
 *   summaryMissing?: boolean;
 * }} props
 */
export function KbArticleHeader({ article, childArticles = [], summaryMissing = false }) {
  const section = getKnowledgeSectionById(article.sectionId);
  const summary = kbArticleSummary(article, 360);

  return (
    <header className="flex flex-col gap-4 border-b border-border pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <nav aria-label="Brødkrummer" className="flex min-w-0 flex-wrap items-center gap-1.5 text-[12px] text-fg-quiet">
          <Link href={routes.kb} className="text-agency-brand hover:underline">
            Knowledge base
          </Link>
          {section ?
            <>
              <span aria-hidden>/</span>
              <Link
                href={{ pathname: routes.kb, query: { section: section.id }, hash: "kb-directory" }}
                className="text-agency-brand hover:underline"
              >
                {section.name}
              </Link>
            </>
          : null}
        </nav>
        <Link
          href={kbArticleEditHref(article.slug)}
          className="inline-flex h-8 shrink-0 items-center rounded-md border border-border px-3 font-sans text-[12px] text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
        >
          Rediger
        </Link>
      </div>

      {!article.published ?
        <p className="rounded-lg border border-agency-warn-border bg-agency-warn-soft px-3 py-2 font-sans text-[12px] text-agency-warn">
          <span className="font-semibold">Kladde</span> — kun synlig internt.
        </p>
      : null}

      {summaryMissing ?
        <p className="rounded-lg border border-agency-warn-border bg-agency-warn-soft px-3 py-2 font-sans text-[12px] text-agency-warn">
          <span className="font-semibold">Gemt uden resumé</span> — åbn{" "}
          <Link href={kbArticleEditHref(article.slug)} className="font-medium underline">
            Rediger
          </Link>{" "}
          og brug <span className="font-medium">Generér med AI</span>, eller skriv det selv.
        </p>
      : null}

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {article.icon ? <span className="text-xl">{article.icon}</span> : null}
          <h1 className="font-sans text-[22px] font-semibold tracking-tight text-fg md:text-[24px]">
            {article.title}
          </h1>
        </div>
        {summary ?
          <p className="mt-2 max-w-prose font-sans text-[14px] leading-relaxed text-fg-muted">
            {summary}
          </p>
        : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-border-soft py-3 text-[12px] text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <KbAuthorChip author={article.author} authorId={article.authorId} size="md" />
        </span>
        <span aria-hidden className="text-fg-quiet">
          ·
        </span>
        <span>Opdateret {formatIsoDateDa(article.updatedAt)}</span>
        <span aria-hidden className="text-fg-quiet">
          ·
        </span>
        <span>{article.readingMinutes} min læsning</span>
        {section ?
          <>
            <span aria-hidden className="text-fg-quiet">
              ·
            </span>
            <Link
              href={{ pathname: routes.kb, query: { section: section.id }, hash: "kb-directory" }}
              className="text-agency-brand hover:underline"
            >
              {section.name}
            </Link>
          </>
        : null}
      </div>

      {childArticles.length > 0 ?
        <nav aria-label="Underemner">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Underemner</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {childArticles.map((child) => (
              <li key={child.slug}>
                <Link
                  href={kbArticleHref(child.slug)}
                  className="rounded-md border border-border bg-surface-muted px-2.5 py-1 font-sans text-[12px] text-agency-brand hover:border-agency-brand-border"
                >
                  {child.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      : null}

      <KbTableOfContents bodyMd={article.bodyMd} />
    </header>
  );
}

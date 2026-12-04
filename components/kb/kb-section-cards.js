"use client";

import Link from "next/link";

import { routes } from "@/config/routes";
import { KNOWLEDGE_SECTIONS } from "@/lib/crm/knowledge-data";
import { cn } from "@/lib/utils";

/**
 * Overliggende emne-kasser til gruppering/filtrering af Knowledge base.
 *
 * @param {{
 *   articles?: Array<{ sectionId?: string; published?: boolean; archived?: boolean }>;
 *   activeSectionId?: string;
 *   className?: string;
 * }} props
 */
export function KbSectionCards({ articles = [], activeSectionId, className }) {
  const published = articles.filter((a) => a.published && !a.archived);

  return (
    <section
      aria-label="Wiki-sektioner"
      className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}
    >
      {KNOWLEDGE_SECTIONS.map((section) => {
        const count = published.filter((a) => a.sectionId === section.id).length;
        const active = activeSectionId === section.id;
        return (
          <Link
            key={section.id}
            href={{ pathname: routes.kb, query: { section: section.id }, hash: "kb-directory" }}
            className={cn(
              "tally-panel flex items-start gap-3 p-3.5 transition-colors md:p-4",
              active ?
                "border-agency-brand-border bg-agency-brand-soft/25"
              : "hover:border-agency-brand-border hover:bg-agency-brand-soft/15",
            )}
          >
            <span className="text-xl leading-none" aria-hidden>
              {section.icon ?? "📄"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="font-sans text-[13px] font-semibold text-fg">{section.name}</span>
                <span
                  className={cn(
                    "inline-flex min-w-[1.75rem] items-center justify-center rounded-full px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums",
                    count > 0 ?
                      active ?
                        "bg-agency-brand text-canvas"
                      : "bg-agency-brand-soft text-agency-brand"
                    : "border border-dashed border-border text-fg-quiet",
                  )}
                >
                  {count}
                </span>
              </span>
              <span className="mt-0.5 block line-clamp-2 font-sans text-[11px] text-fg-muted">
                {section.description}
              </span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}

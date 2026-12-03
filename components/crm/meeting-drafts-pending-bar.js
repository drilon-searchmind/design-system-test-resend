"use client";

import Link from "next/link";

import { useMeetingDraftsCount } from "@/components/crm/use-meeting-drafts-count";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/**
 * Persistent top-menu indicator when the logged-in user has pending drafts.
 */
export function MeetingDraftsPendingBar({ className }) {
  const { count } = useMeetingDraftsCount();
  if (count <= 0) return null;

  return (
    <Link
      href={routes.kladder}
      className={cn(
        "inline-flex max-w-full items-center gap-2 rounded-full border border-agency-warn-border bg-agency-warn-soft px-3 py-1",
        "font-sans text-[11px] font-medium text-agency-warn transition hover:brightness-95",
        className,
      )}
    >
      <span className="truncate">
        Du har {count} {count === 1 ? "kladde" : "kladder"} til gennemgang
      </span>
      <span aria-hidden>→</span>
    </Link>
  );
}

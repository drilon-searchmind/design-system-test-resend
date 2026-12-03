"use client";

import Link from "next/link";

import { useMeetingDraftsCount } from "@/components/crm/use-meeting-drafts-count";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/**
 * Author-only banner on a customer page. Never shown for colleagues or admins
 * who are not the draft author (count API is author-scoped).
 *
 * @param {{ clientId: string; clientName?: string; className?: string }} props
 */
export function ClientMeetingDraftsBanner({ clientId, clientName, className }) {
  const { count, clientName: resolvedName } = useMeetingDraftsCount({ clientId });
  if (count <= 0) return null;

  const name = clientName || resolvedName || "kunden";
  const href = `${routes.kladder}?client=${encodeURIComponent(clientId)}`;

  return (
    <div
      className={cn(
        "rounded-xl border border-agency-warn-border bg-agency-warn-soft/60 px-4 py-3",
        className,
      )}
    >
      <p className="font-sans text-[13px] text-fg">
        Du har {count} {count === 1 ? "kladde" : "kladder"} til {name}.{" "}
        <Link href={href} className="font-medium text-agency-brand hover:underline">
          Gennemgå kladder
        </Link>
      </p>
      <p className="mt-1 font-sans text-[11px] text-fg-quiet">Kladde, kun synlig for dig indtil den udgives.</p>
    </div>
  );
}

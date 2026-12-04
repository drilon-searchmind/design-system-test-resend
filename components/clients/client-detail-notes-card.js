"use client";

import Link from "next/link";

import { ClientNoteAddForm, ClientNoteRow } from "@/components/clients/client-notes-list";
import { routes } from "@/config/routes";
import { TEAM } from "@/lib/crm/static-data";

/**
 * @param {{
 *   notes: import('@/lib/crm/client-notes').ClientNoteItem[];
 *   teamMembers?: import('@/lib/crm/pulse-types').PulseTeamMember[];
 *   clientSlug: string;
 *   canCreate?: boolean;
 *   disabledHint?: string;
 *   onCreated?: () => void;
 *   showAllHref?: string | null;
 *   variant?: 'default' | 'compact';
 * }} props `showAllHref` = null skjuler "Vis alle" (fx kundegrupper). `canCreate` styrer også
 *   om rettigheds-tjekkede Redigér/Slet vises (fra i demo og på kundegrupper).
 *   `variant: compact` = sekundær sidepanel (færre noter, mindre type).
 */
export function ClientDetailNotesCard({
  notes,
  teamMembers,
  clientSlug,
  canCreate = false,
  disabledHint,
  onCreated,
  showAllHref,
  variant = "default",
}) {
  const compact = variant === "compact";
  const previewCount = compact ? 3 : 5;
  const roster = teamMembers?.length ? teamMembers : TEAM;
  const allHref =
    showAllHref === null ? null : (showAllHref ?? `${routes.clients}/${encodeURIComponent(clientSlug)}/notes`);
  const preview = notes.slice(0, previewCount);

  return (
    <div
      className={
        compact ?
          "tally-panel flex h-full flex-col p-3 md:p-3.5"
        : "tally-panel p-4 md:p-5"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          {compact ? "Hurtige noter" : "Seneste noter"}
        </h2>
        {allHref ?
          <Link href={allHref} className="font-sans text-[11px] font-medium text-agency-brand hover:underline">
            Vis alle →
          </Link>
        : null}
      </div>
      {compact ?
        <p className="mt-1 font-sans text-[11px] text-fg-quiet">
          Hurtige kontaktpunkter — fuldt feed i aktivitetsloggen.
        </p>
      : null}
      <div className={compact ? "mt-2" : "mt-3"}>
        <ClientNoteAddForm
          clientSlug={clientSlug}
          canCreate={canCreate}
          disabledHint={disabledHint}
          onCreated={onCreated}
          compact
        />
      </div>
      <ul
        className={
          compact ?
            "mt-2 flex max-h-[800px] flex-col gap-2 overflow-y-auto overscroll-contain font-sans text-[12px]"
          : "mt-3 flex max-h-[800px] flex-col gap-3 overflow-y-auto overscroll-contain font-sans text-sm"
        }
      >
        {preview.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border bg-surface-muted/30 px-3 py-4 text-center text-[12px] text-fg-muted">
            Ingen noter endnu.
          </li>
        ) : (
          preview.map((n) => (
            <ClientNoteRow
              key={n.id}
              note={n}
              roster={roster}
              clientSlug={clientSlug}
              editable={canCreate}
              onDeleted={onCreated}
            />
          ))
        )}
      </ul>
    </div>
  );
}

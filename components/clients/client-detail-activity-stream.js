"use client";

import Link from "next/link";

import {
  ACTIVITY_KIND_LABELS,
  formatRelativeDa,
  formatDateTimeDa,
} from "@/lib/crm/client-activity";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

const NOTE_TYPE_LABELS = {
  note: "Note",
  call: "Opkald",
  meeting: "Møde",
  alert: "Alert",
  comment: "Kommentar",
};

/**
 * Midterste aktivitetsstrøm: kontaktpunkter (møde/opkald/note) + seneste CRM-hændelser.
 *
 * @param {{
 *   notes?: import('@/lib/crm/client-notes').ClientNoteItem[];
 *   latestActivity?: { at: string; kind: string; label: string } | null;
 *   lastContactedAt?: string | null;
 *   clientSlug: string;
 *   className?: string;
 * }} props
 */
export function ClientDetailActivityStream({
  notes = [],
  latestActivity = null,
  lastContactedAt = null,
  clientSlug,
  className,
}) {
  /** @type {{ id: string; at: string; kindLabel: string; body: string; tone: string }[]} */
  const items = [];

  for (const n of notes) {
    const type = String(n.type ?? "note");
    if (!["note", "call", "meeting", "alert", "comment"].includes(type)) continue;
    const at = n.occurredAt || n.at;
    if (!at) continue;
    items.push({
      id: `note-${n.id}`,
      at: String(at),
      kindLabel: NOTE_TYPE_LABELS[type] ?? type,
      body: String(n.body ?? "").trim() || "—",
      tone:
        type === "meeting" ? "meeting"
        : type === "call" ? "call"
        : type === "alert" ? "alert"
        : "note",
    });
  }

  if (latestActivity?.at) {
    const dup = items.some(
      (it) => Math.abs(new Date(it.at).getTime() - new Date(latestActivity.at).getTime()) < 120_000,
    );
    if (!dup) {
      items.push({
        id: `act-${latestActivity.at}`,
        at: latestActivity.at,
        kindLabel: ACTIVITY_KIND_LABELS[latestActivity.kind] ?? latestActivity.kind,
        body: latestActivity.label || "Aktivitet",
        tone: "crm",
      });
    }
  }

  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const preview = items.slice(0, 8);

  return (
    <div className={cn("tally-panel p-4 md:p-[var(--ds-studio-pad-main)]", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
            Aktivitet & kontaktpunkter
          </h2>
          <p className="mt-1 font-sans text-[12px] text-fg-quiet">
            Møder, opkald og noter — seneste først.
            {lastContactedAt ?
              <> · Sidst kontaktet {formatRelativeDa(lastContactedAt)}</>
            : null}
          </p>
        </div>
        <Link
          href={`${routes.clients}/${encodeURIComponent(clientSlug)}/notes`}
          className="font-sans text-[11px] font-medium text-agency-brand hover:underline"
        >
          Alle noter →
        </Link>
      </div>

      {preview.length === 0 ?
        <p className="mt-4 rounded-xl border border-dashed border-border px-3 py-6 text-center font-sans text-[13px] text-fg-muted">
          Ingen kontaktpunkter endnu — tilføj et møde eller opkald under noter.
        </p>
      : <ol className="mt-4 space-y-0">
          {preview.map((it, i) => (
            <li key={it.id} className="relative flex gap-3 pb-4 last:pb-0">
              <div className="flex w-3 flex-col items-center">
                <span
                  className={cn(
                    "mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-canvas",
                    it.tone === "meeting" && "bg-agency-brand",
                    it.tone === "call" && "bg-agency-ok",
                    it.tone === "alert" && "bg-agency-warn",
                    it.tone === "crm" && "bg-fg-soft",
                    it.tone === "note" && "bg-fg-quiet",
                  )}
                />
                {i < preview.length - 1 ?
                  <span className="mt-1 w-px flex-1 bg-border" aria-hidden />
                : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.04em] text-fg-soft">
                    {it.kindLabel}
                  </span>
                  <span
                    className="font-sans text-[11px] tabular-nums text-fg-quiet"
                    title={formatDateTimeDa(it.at)}
                  >
                    {formatRelativeDa(it.at)}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 font-sans text-[13px] text-fg">{it.body}</p>
              </div>
            </li>
          ))}
        </ol>
      }
    </div>
  );
}

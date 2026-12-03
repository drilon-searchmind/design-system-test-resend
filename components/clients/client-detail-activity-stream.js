"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { PulseIconSearch } from "@/components/pulse/pulse-icons";
import {
  ACTIVITY_FEED_FILTERS,
  ACTIVITY_KIND_LABELS,
  ACTIVITY_KIND_TONE,
  formatRelativeDa,
  formatDateTimeDa,
} from "@/lib/crm/client-activity";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/** @param {import('@/lib/crm/client-activity').ClientActivityEvent} ev */
function activitySearchBlob(ev) {
  const kindLabel = ACTIVITY_KIND_LABELS[ev.kind] ?? ev.kind;
  const meta = Array.isArray(ev.meta) ? ev.meta.map((m) => `${m.label} ${m.value}`).join(" ") : "";
  return [kindLabel, ev.kind, ev.title, ev.detail, ev.actorName, ev.targetName, meta]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/**
 * Teknisk aktivitetsstrøm for kunden: tid, opgaver, deadlines, kommentarer, kontakt, aftale.
 *
 * @param {{
 *   activityFeed?: import('@/lib/crm/client-activity').ClientActivityEvent[];
 *   notes?: import('@/lib/crm/client-notes').ClientNoteItem[];
 *   latestActivity?: { at: string; kind: string; label: string } | null;
 *   lastContactedAt?: string | null;
 *   clientSlug: string;
 *   className?: string;
 * }} props
 */
export function ClientDetailActivityStream({
  activityFeed = [],
  notes = [],
  latestActivity = null,
  lastContactedAt = null,
  clientSlug,
  className,
}) {
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");

  const events = useMemo(() => {
    /** @type {import('@/lib/crm/client-activity').ClientActivityEvent[]} */
    const list = Array.isArray(activityFeed) ? [...activityFeed] : [];

    // Fallback: ældre payloads uden activityFeed — bygg fra noter + seneste CRM-hændelse.
    if (list.length === 0) {
      for (const n of notes) {
        const type = String(n.type ?? "note");
        const at = n.occurredAt || undefined;
        if (!at) continue;
        const kind =
          type === "call" || type === "meeting" || type === "alert" || type === "comment" ? type : "note";
        list.push({
          id: `note-fallback-${n.id}`,
          at: String(at),
          kind,
          title: String(n.body ?? "").trim() || ACTIVITY_KIND_LABELS[kind] || kind,
          detail: n.taskTitle ? `Opgave: ${n.taskTitle}` : undefined,
          actorName: n.authorName || undefined,
          href: n.taskId ? `${routes.tasks}/${encodeURIComponent(n.taskId)}` : undefined,
          meta: [
            ...(n.authorName ? [{ label: "Af", value: n.authorName }] : []),
            ...(n.taskTitle ? [{ label: "Opgave", value: n.taskTitle }] : []),
          ],
        });
      }
      if (latestActivity?.at) {
        list.push({
          id: `act-${latestActivity.at}`,
          at: latestActivity.at,
          kind: latestActivity.kind,
          title: latestActivity.label || "Aktivitet",
        });
      }
    }

    return list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }, [activityFeed, notes, latestActivity]);

  const searched = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return events;
    return events.filter((ev) => activitySearchBlob(ev).includes(ql));
  }, [events, q]);

  const filtered = useMemo(() => {
    const def = ACTIVITY_FEED_FILTERS.find((f) => f.id === filter);
    if (!def || filter === "all" || !Array.isArray(def.kinds)) return searched;
    const allowed = new Set(def.kinds);
    return searched.filter((ev) => allowed.has(ev.kind));
  }, [searched, filter]);

  const counts = useMemo(() => {
    /** @type {Record<string, number>} */
    const map = { all: searched.length };
    for (const f of ACTIVITY_FEED_FILTERS) {
      if (f.id === "all" || !Array.isArray(f.kinds)) continue;
      const allowed = new Set(f.kinds);
      map[f.id] = searched.filter((ev) => allowed.has(ev.kind)).length;
    }
    return map;
  }, [searched]);

  return (
    <div className={cn("tally-panel p-4 md:p-[var(--ds-studio-pad-main)]", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
            Aktivitetslog
          </h2>
          <p className="mt-1 font-sans text-[12px] text-fg-quiet">
            Tid, opgaver, deadlines, kommentarer og kontakt — fuld transparens.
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

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <label className="relative flex min-w-0 w-full sm:max-w-[280px]">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-quiet">
            <PulseIconSearch size={14} />
          </span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Søg i aktivitet…"
            className={cn(
              "h-8 w-full rounded-md border border-border bg-surface-muted py-1 pl-9 pr-3",
              "font-sans text-[13px] text-fg placeholder:text-fg-quiet outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
            )}
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {ACTIVITY_FEED_FILTERS.map((f) => {
            const count = counts[f.id] ?? 0;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-sans text-[11px] transition-colors",
                  active ?
                    "border-agency-brand-border bg-agency-brand-soft text-agency-brand"
                  : "border-border-soft bg-surface-muted/40 text-fg-muted hover:border-border hover:text-fg",
                )}
              >
                {f.label}
                <span className={cn("tabular-nums", active ? "text-agency-brand" : "text-fg-quiet")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ?
        <p className="mt-4 rounded-xl border border-dashed border-border px-3 py-6 text-center font-sans text-[13px] text-fg-muted">
          {q.trim() ? "Ingen aktivitet matcher søgningen." : "Ingen aktivitet i denne kategori endnu."}
        </p>
      : <ol className="mt-4 max-h-[800px] space-y-0 overflow-y-auto overscroll-contain pr-1">
          {filtered.map((it, i) => {
            const tone = ACTIVITY_KIND_TONE[it.kind] ?? "note";
            const kindLabel = ACTIVITY_KIND_LABELS[it.kind] ?? it.kind;
            const body = (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.04em] text-fg-soft">
                    {kindLabel}
                  </span>
                  <span
                    className="font-sans text-[11px] tabular-nums text-fg-quiet"
                    title={formatDateTimeDa(it.at)}
                  >
                    {formatRelativeDa(it.at)}
                  </span>
                  {it.actorName ?
                    <span className="font-sans text-[11px] text-fg-quiet">· {it.actorName}</span>
                  : null}
                </div>
                <p className="mt-0.5 font-sans text-[13px] leading-snug text-fg">{it.title}</p>
                {it.detail ?
                  <p className="mt-1 line-clamp-3 font-sans text-[12px] leading-snug text-fg-muted">
                    {it.detail}
                  </p>
                : null}
                {Array.isArray(it.meta) && it.meta.length > 0 ?
                  <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                    {it.meta.map((row, idx) => (
                      <div key={`${it.id}-m-${idx}`} className="flex gap-1 font-sans text-[10px]">
                        <dt className="text-fg-quiet">{row.label}:</dt>
                        <dd className="text-fg-muted">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                : null}
              </>
            );

            return (
              <li key={it.id} className="relative flex gap-3 pb-4 last:pb-0">
                <div className="flex w-3 flex-col items-center">
                  <span
                    className={cn(
                      "mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-canvas",
                      tone === "meeting" && "bg-agency-brand",
                      tone === "call" && "bg-agency-ok",
                      tone === "warn" && "bg-agency-warn",
                      tone === "ok" && "bg-agency-ok",
                      tone === "time" && "bg-agency-brand",
                      tone === "task" && "bg-fg-soft",
                      tone === "comment" && "bg-fg-muted",
                      tone === "contract" && "bg-agency-brand",
                      tone === "commercial" && "bg-agency-warn",
                      tone === "nps" && "bg-agency-ok",
                      tone === "contact" && "bg-fg-quiet",
                      tone === "note" && "bg-fg-quiet",
                      tone === "muted" && "bg-border",
                    )}
                  />
                  {i < filtered.length - 1 ?
                    <span className="mt-1 w-px flex-1 bg-border" aria-hidden />
                  : null}
                </div>
                <div className="min-w-0 flex-1">
                  {it.href ?
                    <Link href={it.href} className="block rounded-lg transition-colors hover:bg-surface-muted/50">
                      {body}
                    </Link>
                  : body}
                </div>
              </li>
            );
          })}
        </ol>
      }

    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { StickyPageHeader } from "@/components/crm/sticky-page-header";
import { notifyMeetingDraftsChanged } from "@/components/crm/use-meeting-drafts-count";
import { MeetingDraftTaskSuggestions } from "@/components/kladder/meeting-draft-task-suggestions";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { routes } from "@/config/routes";
import {
  MEETING_DRAFT_CONFIDENCE_LABELS,
  MEETING_DRAFT_STATUS_LABELS,
  REDACTION_PLACEHOLDER,
} from "@/lib/crm/meeting-drafts";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { formatIsoDateDa } from "@/lib/crm/format-da";
import { cn } from "@/lib/utils";

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   meetingDate: string | null;
 *   body: string;
 *   status: string;
 *   clientId: string | null;
 *   clientName: string | null;
 *   suggestedClientId: string | null;
 *   suggestedClientName: string | null;
 *   matchConfidence: string | null;
 *   matchReason: string;
 *   updatedAt: string | null;
 * }} DraftRow
 */

function confidenceBadgeClass(confidence) {
  if (confidence === "high") return "border-agency-ok-border bg-agency-ok-soft text-agency-ok";
  if (confidence === "low") return "border-agency-bad-border bg-agency-bad-soft text-agency-bad";
  return "border-agency-warn-border bg-agency-warn-soft text-agency-warn";
}

/**
 * @param {{ draft: DraftRow; selected: boolean; onSelect: () => void }} props
 */
function DraftListItem({ draft, selected, onSelect }) {
  const confidence = draft.matchConfidence;
  const label =
    confidence && MEETING_DRAFT_CONFIDENCE_LABELS[/** @type {'high'|'medium'|'low'} */ (confidence)]
      ? MEETING_DRAFT_CONFIDENCE_LABELS[/** @type {'high'|'medium'|'low'} */ (confidence)]
      : null;
  const customer = draft.clientName || draft.suggestedClientName || "Ingen kunde valgt";
  const dateLabel = draft.meetingDate ? formatIsoDateDa(draft.meetingDate) : "Ingen dato";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full rounded-xl border px-3 py-3 text-left transition",
        selected
          ? "border-accent bg-surface-active"
          : "border-border bg-surface hover:border-border-strong hover:bg-surface-muted",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 truncate font-sans text-[13px] font-medium text-fg">
          {draft.title || "Uden titel"}
        </p>
        <span className="shrink-0 font-sans text-[10px] text-fg-quiet">
          {MEETING_DRAFT_STATUS_LABELS[/** @type {'draft'|'published'|'discarded'} */ (draft.status)] ??
            draft.status}
        </span>
      </div>
      <p className="mt-1 font-sans text-[11px] text-fg-muted">
        {dateLabel} · {customer}
      </p>
      {label ?
        <span
          className={cn(
            "mt-2 inline-flex rounded-full border px-2 py-0.5 font-sans text-[10px] font-medium",
            confidenceBadgeClass(confidence),
          )}
          title={draft.matchReason || undefined}
        >
          {label}
        </span>
      : null}
    </button>
  );
}

/**
 * @param {{
 *   draft: DraftRow;
 *   onUpdated: (draft: DraftRow) => void;
 *   onRemoved: (id: string) => void;
 * }} props
 */
function DraftDetailPanel({ draft, onUpdated, onRemoved }) {
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const [clientId, setClientId] = useState(draft.clientId || draft.suggestedClientId || "");
  const [clientOptions, setClientOptions] = useState(
    /** @type {{ value: string; label: string }[]} */ ([]),
  );
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [notice, setNotice] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [selection, setSelection] = useState(/** @type {{ start: number; end: number } | null} */ (null));

  const isDraft = draft.status === "draft";
  const confidence = draft.matchConfidence;
  const confidenceLabel =
    confidence && MEETING_DRAFT_CONFIDENCE_LABELS[/** @type {'high'|'medium'|'low'} */ (confidence)]
      ? MEETING_DRAFT_CONFIDENCE_LABELS[/** @type {'high'|'medium'|'low'} */ (confidence)]
      : null;

  useEffect(() => {
    setTitle(draft.title);
    setBody(draft.body);
    setClientId(draft.clientId || draft.suggestedClientId || "");
    setNotice(null);
    setError(null);
    setSelection(null);
  }, [draft.id, draft.title, draft.body, draft.clientId, draft.suggestedClientId]);

  useEffect(() => {
    let cancelled = false;
    async function loadClients() {
      try {
        const qs = new URLSearchParams(databaseApiQuery({ q: "" }));
        const res = await fetch(`/api/meeting-drafts/clients?${qs}`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        const rows = Array.isArray(data.clients) ? data.clients : [];
        /** @type {{ value: string; label: string }[]} */
        const opts = rows.map((c) => ({
          value: String(c.id),
          label: String(c.name ?? c.slug ?? c.id),
        }));
        // Ensure current / suggested client is present even if not in first page.
        const ensure = [
          draft.clientId && draft.clientName
            ? { value: draft.clientId, label: draft.clientName }
            : null,
          draft.suggestedClientId && draft.suggestedClientName
            ? { value: draft.suggestedClientId, label: draft.suggestedClientName }
            : null,
        ].filter(Boolean);
        for (const e of ensure) {
          if (e && !opts.some((o) => o.value === e.value)) opts.unshift(e);
        }
        setClientOptions(opts);
      } catch {
        /* ignore */
      }
    }
    void loadClients();
    return () => {
      cancelled = true;
    };
  }, [draft.clientId, draft.clientName, draft.suggestedClientId, draft.suggestedClientName]);

  const dirty =
    isDraft &&
    (title !== draft.title ||
      body !== draft.body ||
      clientId !== (draft.clientId || draft.suggestedClientId || ""));

  const save = useCallback(async () => {
    if (!isDraft) return;
    setSaving(true);
    setError(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}?${qs}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          title,
          body,
          clientId: clientId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke gemme");
      onUpdated(/** @type {DraftRow} */ (data.draft));
      setNotice("Gemt");
      notifyMeetingDraftsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke gemme");
    } finally {
      setSaving(false);
    }
  }, [body, clientId, draft.id, isDraft, onUpdated, title]);

  const publish = useCallback(async () => {
    if (!isDraft) return;
    if (!clientId) {
      setError("Vælg en kunde før du udgiver");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      if (dirty) {
        const qsSave = databaseApiQuery();
        const saveRes = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}?${qsSave}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ title, body, clientId }),
        });
        const saveData = await saveRes.json().catch(() => ({}));
        if (!saveRes.ok) throw new Error(saveData?.error ?? "Kunne ikke gemme før udgivelse");
      } else if (clientId !== draft.clientId) {
        const qsPatch = databaseApiQuery();
        const patchRes = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}?${qsPatch}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ clientId }),
        });
        const patchData = await patchRes.json().catch(() => ({}));
        if (!patchRes.ok) throw new Error(patchData?.error ?? "Kunne ikke sætte kunde");
      }

      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}/publish?${qs}`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke udgive");
      onUpdated(/** @type {DraftRow} */ (data.draft));
      setNotice("Udgivet som mødenote");
      notifyMeetingDraftsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke udgive");
    } finally {
      setPublishing(false);
    }
  }, [body, clientId, dirty, draft.clientId, draft.id, isDraft, onUpdated, title]);

  const discard = useCallback(async () => {
    if (!isDraft) return;
    if (!window.confirm("Kassér denne kladde? Den slettes permanent efter opbevaringsperioden.")) {
      return;
    }
    setDiscarding(true);
    setError(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}/discard?${qs}`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke kassere");
      notifyMeetingDraftsChanged();
      onRemoved(draft.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke kassere");
    } finally {
      setDiscarding(false);
    }
  }, [draft.id, isDraft, onRemoved]);

  const redactSelection = useCallback(async () => {
    if (!isDraft || !selection || selection.end <= selection.start) return;
    setSaving(true);
    setError(null);
    try {
      // Persist any pending edits first so redact indices match server body.
      if (title !== draft.title || body !== draft.body || clientId !== (draft.clientId || "")) {
        const qsSave = databaseApiQuery();
        const saveRes = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}?${qsSave}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            title,
            body,
            clientId: clientId || null,
          }),
        });
        const saveData = await saveRes.json().catch(() => ({}));
        if (!saveRes.ok) throw new Error(saveData?.error ?? "Kunne ikke gemme før redaktion");
      }

      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draft.id)}?${qs}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ redact: selection }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke redigere");
      const next = /** @type {DraftRow} */ (data.draft);
      setBody(next.body);
      setTitle(next.title);
      onUpdated(next);
      setSelection(null);
      setNotice(`Tekst markeret som ${REDACTION_PLACEHOLDER}`);
      notifyMeetingDraftsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke redigere");
    } finally {
      setSaving(false);
    }
  }, [body, clientId, draft.body, draft.clientId, draft.id, draft.title, isDraft, onUpdated, selection, title]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-sans text-[11px] font-medium uppercase tracking-[0.06em] text-fg-quiet">
            Kladde, kun synlig for dig
          </p>
          {draft.meetingDate ?
            <p className="font-sans text-[12px] text-fg-muted">
              Møde: {formatIsoDateDa(draft.meetingDate)}
            </p>
          : null}
        </div>
        {confidenceLabel ?
          <span
            className={cn(
              "inline-flex rounded-full border px-2.5 py-1 font-sans text-[11px] font-medium",
              confidenceBadgeClass(confidence),
            )}
            title={draft.matchReason || undefined}
          >
            Match: {confidenceLabel}
          </span>
        : null}
      </div>

      {confidence === "low" ?
        <p className="rounded-lg border border-agency-warn-border bg-agency-warn-soft px-3 py-2 font-sans text-[12px] text-agency-warn">
          Lav match-sikkerhed
          {draft.matchReason ? `: ${draft.matchReason}` : ""}. Tjek kunden før du udgiver.
        </p>
      : null}

      <label className="block space-y-1.5">
        <span className="font-sans text-[11px] font-medium text-fg-muted">Titel</span>
        <input
          type="text"
          value={title}
          disabled={!isDraft}
          onChange={(e) => setTitle(e.target.value)}
          className={cn(
            "w-full rounded-xl border border-border bg-canvas px-3 py-2 font-sans text-[14px] text-fg",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            !isDraft && "opacity-70",
          )}
        />
      </label>

      <label className="block space-y-1.5">
        <span className="font-sans text-[11px] font-medium text-fg-muted">Kunde (påkrævet for udgivelse)</span>
        <SearchableSelect
          value={clientId}
          onChange={(v) => setClientId(String(v ?? ""))}
          options={clientOptions}
          placeholder="Vælg kunde"
          disabled={!isDraft}
          searchThreshold={0}
          allowEmpty
          emptyOptionLabel="Vælg kunde"
        />
        {draft.suggestedClientName && !draft.clientId ?
          <span className="block font-sans text-[11px] text-fg-quiet">
            Forslag: {draft.suggestedClientName}
          </span>
        : null}
      </label>

      <label className="block min-h-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-sans text-[11px] font-medium text-fg-muted">Note</span>
          {isDraft ?
            <button
              type="button"
              disabled={!selection || selection.end <= selection.start}
              onClick={redactSelection}
              className={cn(
                "rounded-full border border-border px-2.5 py-1 font-sans text-[11px] text-fg-muted",
                "hover:bg-surface-muted disabled:opacity-40",
              )}
            >
              Markér som fjernet
            </button>
          : null}
        </div>
        <textarea
          value={body}
          disabled={!isDraft}
          onChange={(e) => setBody(e.target.value)}
          onSelect={(e) => {
            const el = e.currentTarget;
            setSelection({ start: el.selectionStart, end: el.selectionEnd });
          }}
          rows={14}
          className={cn(
            "min-h-[220px] w-full resize-y rounded-xl border border-border bg-canvas px-3 py-2 font-sans text-[13px] leading-relaxed text-fg",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            !isDraft && "opacity-70",
          )}
        />
        <p className="font-sans text-[11px] text-fg-quiet">
          Markér tekst og klik Markér som fjernet for at erstatte med {REDACTION_PLACEHOLDER}. Ændringen er
          permanent når noten udgives.
        </p>
      </label>

      {error ?
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 font-sans text-[12px] text-agency-bad">
          {error}
        </p>
      : null}
      {notice ?
        <p className="rounded-lg border border-agency-ok-border bg-agency-ok-soft px-3 py-2 font-sans text-[12px] text-agency-ok">
          {notice}
        </p>
      : null}

      <MeetingDraftTaskSuggestions
        draftId={draft.id}
        clientId={clientId}
        noteBody={body}
      />

      {isDraft ?
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <button
            type="button"
            disabled={saving || !dirty}
            onClick={() => void save()}
            className={cn(
              "rounded-full border border-border bg-surface-muted px-4 py-2 font-sans text-[13px] font-medium text-fg",
              "hover:bg-surface-active disabled:opacity-40",
            )}
          >
            {saving ? "Gemmer…" : "Gem"}
          </button>
          <button
            type="button"
            disabled={publishing || !clientId}
            onClick={() => void publish()}
            className={cn(
              "rounded-full bg-accent px-4 py-2 font-sans text-[13px] font-medium text-canvas",
              "hover:brightness-95 disabled:opacity-40",
            )}
          >
            {publishing ? "Udgiver…" : "Udgiv"}
          </button>
          <button
            type="button"
            disabled={discarding}
            onClick={() => void discard()}
            className={cn(
              "rounded-full border border-agency-bad-border px-4 py-2 font-sans text-[13px] font-medium text-agency-bad",
              "hover:bg-agency-bad-soft disabled:opacity-40",
            )}
          >
            {discarding ? "Kasserer…" : "Kassér"}
          </button>
        </div>
      : (
        <p className="border-t border-border pt-4 font-sans text-[12px] text-fg-muted">
          Denne kladde er {MEETING_DRAFT_STATUS_LABELS[/** @type {'draft'|'published'|'discarded'} */ (draft.status)]?.toLowerCase() ?? draft.status} og kan ikke redigeres.
        </p>
      )}
    </div>
  );
}

export function KladderPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clientFilter = searchParams.get("client") ?? "";

  const [drafts, setDrafts] = useState(/** @type {DraftRow[]} */ ([]));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [selectedId, setSelectedId] = useState(/** @type {string | null} */ (null));
  const [statusFilter, setStatusFilter] = useState("draft");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = databaseApiQuery({
        status: statusFilter,
        clientId: clientFilter || undefined,
      });
      const res = await fetch(`/api/meeting-drafts?${qs}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke hente kladder");
      const rows = Array.isArray(data.drafts) ? /** @type {DraftRow[]} */ (data.drafts) : [];
      setDrafts(rows);
      setSelectedId((prev) => {
        if (prev && rows.some((d) => d.id === prev)) return prev;
        return rows[0]?.id ?? null;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
      setDrafts([]);
    } finally {
      setLoading(false);
    }
  }, [clientFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => drafts.find((d) => d.id === selectedId) ?? null,
    [drafts, selectedId],
  );

  const filterClientName = useMemo(() => {
    if (!clientFilter) return null;
    const hit = drafts.find(
      (d) => d.clientId === clientFilter || d.suggestedClientId === clientFilter,
    );
    return hit?.clientName || hit?.suggestedClientName || null;
  }, [clientFilter, drafts]);

  return (
    <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
      <StickyPageHeader>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[28px] font-semibold tracking-tight text-fg sm:text-[32px]">
              Kladder
            </h1>
            <p className="mt-1 max-w-xl font-sans text-[13px] text-fg-muted">
              Mødenoter fra Claude. Private indtil du udgiver dem. Kladde, kun synlig for dig.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 font-sans text-[12px] text-fg-muted">
              Status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] text-fg"
              >
                <option value="draft">Kladder</option>
                <option value="published">Udgivne</option>
                <option value="discarded">Kasserede</option>
                <option value="all">Alle</option>
              </select>
            </label>
            {clientFilter ?
              <button
                type="button"
                onClick={() => router.replace(routes.kladder)}
                className="rounded-full border border-border px-3 py-1.5 font-sans text-[12px] text-fg-muted hover:bg-surface-muted"
              >
                Ryd kundefilter{filterClientName ? ` (${filterClientName})` : ""}
              </button>
            : null}
          </div>
        </div>
      </StickyPageHeader>

      {error ?
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-4 py-3 font-sans text-[13px] text-agency-bad">
          {error}
        </p>
      : null}

      {loading ?
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="h-48 animate-pulse rounded-2xl bg-skeleton" />
          <div className="h-96 animate-pulse rounded-2xl bg-skeleton" />
        </div>
      : drafts.length === 0 ?
        <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <p className="font-sans text-[14px] text-fg-muted">Ingen kladder lige nu.</p>
          <p className="mt-1 font-sans text-[12px] text-fg-quiet">
            Når Claude opretter mødenoter, lander de her til gennemgang.
          </p>
        </div>
      : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="flex max-h-[min(70vh,720px)] flex-col gap-2 overflow-y-auto pr-1">
            {drafts.map((draft) => (
              <DraftListItem
                key={draft.id}
                draft={draft}
                selected={draft.id === selectedId}
                onSelect={() => setSelectedId(draft.id)}
              />
            ))}
          </div>
          {selected ?
            <DraftDetailPanel
              key={selected.id}
              draft={selected}
              onUpdated={(next) => {
                setDrafts((prev) => prev.map((d) => (d.id === next.id ? next : d)));
              }}
              onRemoved={(id) => {
                setDrafts((prev) => prev.filter((d) => d.id !== id));
                setSelectedId((prev) => (prev === id ? null : prev));
              }}
            />
          : (
            <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center font-sans text-[13px] text-fg-muted">
              Vælg en kladde i listen.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

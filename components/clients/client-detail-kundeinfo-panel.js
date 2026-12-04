"use client";

import { useCallback, useRef, useState } from "react";

import { KbArticleBody } from "@/components/kb/kb-article-body";
import { KbArticleRichEditor, readKbArticleEditorHtml } from "@/components/kb/kb-article-rich-editor";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { cn } from "@/lib/utils";

/**
 * @param {{
 *   clientSlug: string;
 *   clientName: string;
 *   infoMd?: string;
 *   canEdit?: boolean;
 *   onSaved?: (infoMd: string) => void;
 *   saveUrl?: string;
 * }} props
 */
export function ClientDetailKundeinfoPanel({
  clientSlug,
  clientName,
  infoMd = "",
  canEdit = false,
  onSaved,
  saveUrl,
}) {
  const bodyRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const savingRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [savedHtml, setSavedHtml] = useState(/** @type {{ base: string; html: string } | null} */ (null));
  const displayHtml = savedHtml && savedHtml.base === infoMd ? savedHtml.html : infoMd;

  const startEdit = useCallback(() => {
    if (!canEdit) return;
    setError(null);
    setEditing(true);
  }, [canEdit]);

  const save = useCallback(async () => {
    if (!canEdit || savingRef.current) return;
    const nextInfoMd = readKbArticleEditorHtml(bodyRef.current);
    const prev = savedHtml && savedHtml.base === infoMd ? savedHtml.html : infoMd;
    if (nextInfoMd === prev) {
      setEditing(false);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const qs = databaseApiQuery();
      const base = saveUrl ?? `/api/clients/${encodeURIComponent(clientSlug)}`;
      const res = await fetch(`${base}?${qs}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ infoMd: nextInfoMd || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data?.error === "string" ? data.error : "Kunne ikke gemme");

      setSavedHtml({ base: infoMd, html: nextInfoMd });
      setEditing(false);
      onSaved?.(nextInfoMd);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fejl ved gem");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [canEdit, clientSlug, infoMd, onSaved, saveUrl, savedHtml]);

  /** Autosave when focus leaves the panel (click away). */
  const handleFocusOut = useCallback(
    (/** @type {import('react').FocusEvent<HTMLDivElement>} */ e) => {
      if (!editing) return;
      const next = e.relatedTarget;
      if (next instanceof Node && panelRef.current?.contains(next)) return;
      void save();
    },
    [editing, save],
  );

  return (
    <div
      ref={panelRef}
      className="flex flex-col gap-3"
      onBlurCapture={handleFocusOut}
    >
      <p className="font-sans text-[13px] leading-relaxed text-fg-muted">
        Intern kundewiki for {clientName}. Klik i feltet for at redigere — gemmes automatisk, når du
        klikker væk.
        {!canEdit ?
          <span className="mt-1 block text-[11px] text-fg-quiet">
            Demo — redigering kræver database-tilstand.
          </span>
        : null}
        {saving ?
          <span className="ml-2 text-[11px] font-medium text-fg-quiet">Gemmer…</span>
        : null}
      </p>

      {error ?
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 font-sans text-[12px] text-agency-bad">
          {error}
        </p>
      : null}

      {editing ?
        <KbArticleRichEditor
          key={`edit-${clientSlug}`}
          editorRef={bodyRef}
          initialHtml={displayHtml}
          placeholder="Skriv kundeinfo, procedurer, kontekst og noter…"
          className="min-h-[min(40vh,360px)]"
        />
      : (
        <button
          type="button"
          disabled={!canEdit}
          onClick={startEdit}
          className={cn(
            "tally-panel min-w-0 overflow-hidden text-left transition-colors",
            canEdit && "cursor-text hover:border-agency-brand-border",
            !canEdit && "cursor-default",
          )}
        >
          <div className="p-4 md:p-[length:var(--ds-studio-pad-main)]">
            {displayHtml.trim() ?
              <KbArticleBody bodyMd={displayHtml} />
            : (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <p className="font-sans text-[14px] font-medium text-fg">Ingen kundeinfo endnu</p>
                <p className="max-w-md font-sans text-[13px] text-fg-muted">
                  {canEdit ?
                    "Klik her for at tilføje kontekst — mål, kontakter, særhensyn, links og interne noter."
                  : "Skift til database-tilstand for at oprette kundeinfo."}
                </p>
              </div>
            )}
          </div>
        </button>
      )}
    </div>
  );
}

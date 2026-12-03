"use client";

import { useCallback, useMemo, useState } from "react";

import { SearchableSelect } from "@/components/ui/searchable-select";
import { routes } from "@/config/routes";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { cn } from "@/lib/utils";

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   description: string;
 *   assigneeMemberKey: string | null;
 *   departmentKey: string | null;
 *   priority: string;
 *   dueInDays: number;
 *   rationale: string;
 *   selected: boolean;
 * }} SuggestionRow
 */

const PRIORITY_OPTIONS = [
  { value: "high", label: "Høj" },
  { value: "medium", label: "Middel" },
  { value: "low", label: "Lav" },
];

/**
 * Review Claude-suggested tasks from a meeting draft: tick, edit, bundle, create.
 *
 * @param {{
 *   draftId: string;
 *   clientId: string;
 *   noteBody: string;
 *   className?: string;
 * }} props
 */
export function MeetingDraftTaskSuggestions({ draftId, clientId, noteBody, className }) {
  const [suggestions, setSuggestions] = useState(/** @type {SuggestionRow[]} */ ([]));
  const [team, setTeam] = useState(/** @type {{ key: string; name: string }[]} */ ([]));
  const [departments, setDepartments] = useState(/** @type {{ key: string; name: string }[]} */ ([]));
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [notice, setNotice] = useState(/** @type {string | null} */ (null));
  const [modelUsed, setModelUsed] = useState(/** @type {string | null} */ (null));

  const selectedCount = useMemo(
    () => suggestions.filter((s) => s.selected).length,
    [suggestions],
  );

  const teamOptions = useMemo(
    () => [
      { value: "", label: "Ingen ansvarlig" },
      ...team.map((m) => ({ value: m.key, label: m.name })),
    ],
    [team],
  );

  const deptOptions = useMemo(
    () => [
      { value: "", label: "Ingen afdeling" },
      ...departments.map((d) => ({ value: d.key, label: d.name || d.key })),
    ],
    [departments],
  );

  const suggest = useCallback(async () => {
    if (!clientId) {
      setError("Vælg en kunde først");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draftId)}/suggest-tasks?${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ clientId, body: noteBody }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke foreslå opgaver");
      const rows = Array.isArray(data.suggestions) ? data.suggestions : [];
      setSuggestions(
        rows.map((r) => ({
          id: String(r.id),
          title: String(r.title ?? ""),
          description: String(r.description ?? ""),
          assigneeMemberKey: r.assigneeMemberKey ? String(r.assigneeMemberKey) : null,
          departmentKey: r.departmentKey ? String(r.departmentKey) : null,
          priority: String(r.priority ?? "medium"),
          dueInDays: typeof r.dueInDays === "number" ? r.dueInDays : 7,
          rationale: String(r.rationale ?? ""),
          selected: r.selected !== false,
        })),
      );
      setTeam(Array.isArray(data.team) ? data.team : []);
      setDepartments(Array.isArray(data.departments) ? data.departments : []);
      setModelUsed(typeof data.model === "string" ? data.model : null);
      if (!rows.length) setNotice("Ingen action points fundet i noten.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, [clientId, draftId, noteBody]);

  /** @param {string} id @param {Partial<SuggestionRow>} patch */
  const patchRow = useCallback((id, patch) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const bundleSelected = useCallback(() => {
    const selected = suggestions.filter((s) => s.selected);
    if (selected.length < 2) {
      setError("Markér mindst to opgaver for at samle dem");
      return;
    }
    setError(null);
    const bundleId = `bundle-${Date.now()}`;
    const titles = selected.map((s) => s.title).filter(Boolean);
    const /** @type {SuggestionRow} */ bundled = {
      id: bundleId,
      title: titles.length <= 2 ? titles.join(" + ") : `${titles[0]} m.fl.`,
      description: selected
        .map((s) => {
          const head = s.title ? `• ${s.title}` : "•";
          return s.description ? `${head}\n${s.description}` : head;
        })
        .join("\n\n"),
      assigneeMemberKey: selected[0]?.assigneeMemberKey ?? null,
      departmentKey: selected[0]?.departmentKey ?? null,
      priority: selected.some((s) => s.priority === "high") ? "high" : selected[0]?.priority ?? "medium",
      dueInDays: Math.min(...selected.map((s) => s.dueInDays || 7)),
      rationale: `Samlet fra ${selected.length} forslag`,
      selected: true,
    };
    const drop = new Set(selected.map((s) => s.id));
    setSuggestions((prev) => [bundled, ...prev.filter((s) => !drop.has(s.id))]);
    setNotice(`Samlede ${selected.length} forslag til én opgave. Ret titel/tekst inden du opretter.`);
  }, [suggestions]);

  const createSelected = useCallback(async () => {
    const selected = suggestions.filter((s) => s.selected && s.title.trim());
    if (!selected.length) {
      setError("Markér mindst én opgave");
      return;
    }
    if (!clientId) {
      setError("Vælg en kunde først");
      return;
    }
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/meeting-drafts/${encodeURIComponent(draftId)}/create-tasks?${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          clientId,
          tasks: selected.map((s) => ({
            title: s.title.trim(),
            description: s.description,
            assigneeMemberKey: s.assigneeMemberKey,
            departmentKey: s.departmentKey,
            priority: s.priority,
            dueInDays: s.dueInDays,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !(Array.isArray(data.created) && data.created.length)) {
        throw new Error(data?.error ?? "Kunne ikke oprette opgaver");
      }
      const n = Array.isArray(data.created) ? data.created.length : 0;
      const failN = Array.isArray(data.failed) ? data.failed.length : 0;
      setNotice(
        failN ?
          `Oprettede ${n} opgave${n === 1 ? "" : "r"}. ${failN} fejlede.`
        : `Oprettede ${n} opgave${n === 1 ? "" : "r"}.`,
      );
      const createdTitles = new Set(
        (Array.isArray(data.created) ? data.created : []).map((c) => String(c.title ?? "")),
      );
      setSuggestions((prev) =>
        prev.map((s) => (s.selected && createdTitles.has(s.title.trim()) ? { ...s, selected: false } : s)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
    } finally {
      setCreating(false);
    }
  }, [clientId, draftId, suggestions]);

  return (
    <div className={cn("space-y-3 rounded-xl border border-border bg-canvas/40 p-3 sm:p-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-sans text-[12px] font-medium text-fg">Opgaver fra action points</p>
          <p className="mt-0.5 font-sans text-[11px] text-fg-quiet">
            Claude foreslår opgaver. Du vælger hvilke der oprettes. Intet oprettes automatisk.
          </p>
          {modelUsed ?
            <p className="mt-0.5 font-sans text-[10px] text-fg-quiet">Model: {modelUsed}</p>
          : null}
        </div>
        <button
          type="button"
          disabled={loading || !clientId}
          onClick={() => void suggest()}
          className={cn(
            "rounded-full border border-border bg-surface-muted px-3 py-1.5 font-sans text-[12px] font-medium text-fg",
            "hover:bg-surface-active disabled:opacity-40",
          )}
        >
          {loading ? "Foreslår…" : suggestions.length ? "Foreslå igen" : "Foreslå opgaver"}
        </button>
      </div>

      {!clientId ?
        <p className="font-sans text-[12px] text-agency-warn">Vælg en kunde ovenfor for at foreslå opgaver.</p>
      : null}

      {error ?
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 font-sans text-[12px] text-agency-bad">
          {error}
        </p>
      : null}
      {notice ?
        <p className="rounded-lg border border-agency-ok-border bg-agency-ok-soft px-3 py-2 font-sans text-[12px] text-agency-ok">
          {notice}{" "}
          {notice.startsWith("Oprettede") ?
            <a href={routes.tasks} className="font-medium underline">
              Åbn opgaver
            </a>
          : null}
        </p>
      : null}

      {suggestions.length > 0 ?
        <ul className="space-y-3">
          {suggestions.map((s) => (
            <li
              key={s.id}
              className={cn(
                "rounded-xl border px-3 py-3",
                s.selected ? "border-border bg-surface" : "border-border/60 bg-surface/40 opacity-70",
              )}
            >
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={s.selected}
                  onChange={(e) => patchRow(s.id, { selected: e.target.checked })}
                  className="mt-1 size-4 accent-[var(--ds-accent)]"
                  aria-label={`Vælg ${s.title || "opgave"}`}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    type="text"
                    value={s.title}
                    onChange={(e) => patchRow(s.id, { title: e.target.value })}
                    className="w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-sans text-[13px] font-medium text-fg"
                  />
                  <textarea
                    value={s.description}
                    onChange={(e) => patchRow(s.id, { description: e.target.value })}
                    rows={3}
                    className="w-full resize-y rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-sans text-[12px] text-fg"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="font-sans text-[10px] text-fg-muted">Ansvarlig</span>
                      <SearchableSelect
                        value={s.assigneeMemberKey ?? ""}
                        onChange={(v) => patchRow(s.id, { assigneeMemberKey: v || null })}
                        options={teamOptions}
                        searchThreshold={0}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-sans text-[10px] text-fg-muted">Afdeling</span>
                      <SearchableSelect
                        value={s.departmentKey ?? ""}
                        onChange={(v) => patchRow(s.id, { departmentKey: v || null })}
                        options={deptOptions}
                        searchThreshold={0}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-sans text-[10px] text-fg-muted">Prioritet</span>
                      <SearchableSelect
                        value={s.priority}
                        onChange={(v) => patchRow(s.id, { priority: String(v || "medium") })}
                        options={PRIORITY_OPTIONS}
                        searchThreshold={99}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-sans text-[10px] text-fg-muted">Frist (dage)</span>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={s.dueInDays}
                        onChange={(e) =>
                          patchRow(s.id, { dueInDays: Math.max(0, Math.min(90, Number(e.target.value) || 0)) })
                        }
                        className="w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-sans text-[12px] text-fg"
                      />
                    </label>
                  </div>
                  {s.rationale ?
                    <p className="font-sans text-[11px] text-fg-quiet">{s.rationale}</p>
                  : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      : null}

      {suggestions.length > 0 ?
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <button
            type="button"
            disabled={selectedCount < 2}
            onClick={bundleSelected}
            className={cn(
              "rounded-full border border-border px-3 py-1.5 font-sans text-[12px] font-medium text-fg",
              "hover:bg-surface-muted disabled:opacity-40",
            )}
          >
            Saml valgte til én opgave
          </button>
          <button
            type="button"
            disabled={creating || selectedCount === 0}
            onClick={() => void createSelected()}
            className={cn(
              "rounded-full bg-accent px-3 py-1.5 font-sans text-[12px] font-medium text-canvas",
              "hover:brightness-95 disabled:opacity-40",
            )}
          >
            {creating ?
              "Opretter…"
            : `Opret ${selectedCount} valgt${selectedCount === 1 ? "" : "e"}`}
          </button>
          <button
            type="button"
            onClick={() => {
              const allOn = suggestions.every((s) => s.selected);
              setSuggestions((prev) => prev.map((s) => ({ ...s, selected: !allOn })));
            }}
            className="rounded-full px-2 py-1.5 font-sans text-[11px] text-fg-muted hover:text-fg"
          >
            {suggestions.every((s) => s.selected) ? "Fjern alle markeringer" : "Markér alle"}
          </button>
        </div>
      : null}
    </div>
  );
}

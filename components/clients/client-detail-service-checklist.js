"use client";

import { useState } from "react";

import { SearchableSelect } from "@/components/ui/searchable-select";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { DEPARTMENTS } from "@/lib/crm/static-data";
import { cn } from "@/lib/utils";

/**
 * Horizontal service checklist: active/inactive + assignee on activate.
 * Replaces capacity % mix (Dec 2).
 *
 * @param {{
 *   client: Record<string, any>;
 *   team?: Array<{ id: string; name: string }>;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailServiceChecklist({ client, team = [], canEdit = false, onSaved }) {
  const active = new Set(client.servicesActive ?? []);
  const assignees = client.deptAssignees ?? {};

  const [saving, setSaving] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState(/** @type {string | null} */ (null));

  const persist = async (nextServices, nextAssignees) => {
    setError(null);
    const res = await fetch(`/api/clients/${encodeURIComponent(client.id)}?${databaseApiQuery()}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        servicesActive: nextServices,
        deptAssignees: nextAssignees,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error ?? "Kunne ikke gemme");
    onSaved?.();
  };

  const toggle = async (deptId) => {
    if (!canEdit || client.isGroup) return;
    setSaving(deptId);
    try {
      const next = new Set(active);
      /** @type {Record<string, string | null>} */
      const nextAssignees = { ...assignees };
      if (next.has(deptId)) {
        next.delete(deptId);
        nextAssignees[deptId] = null;
      } else {
        next.add(deptId);
      }
      await persist([...next], nextAssignees);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
    } finally {
      setSaving(null);
    }
  };

  const setAssignee = async (deptId, memberId) => {
    if (!canEdit || client.isGroup) return;
    setSaving(deptId);
    try {
      const member = team.find((m) => m.id === memberId);
      // Store display name (same convention as client edit form)
      await persist([...active], {
        ...assignees,
        [deptId]: member?.name || memberId || null,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
    } finally {
      setSaving(null);
    }
  };

  /** Resolve stored assignee (id or name) to select value (member id). */
  const assigneeSelectValue = (deptId) => {
    const raw = assignees[deptId];
    if (!raw) return "";
    const byId = team.find((m) => m.id === raw);
    if (byId) return byId.id;
    const byName = team.find((m) => m.name === raw);
    return byName?.id ?? "";
  };

  return (
    <div className="tally-panel p-4 md:p-[var(--ds-studio-pad-main)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
            Services & ansvarlige
          </h2>
          <p className="mt-1 font-sans text-[12px] text-fg-quiet">
            Markér aktive ydelser og tildel ansvarlig. Ingen timebudget pr. ydelse.
          </p>
        </div>
      </div>

      {error ?
        <p className="mt-3 rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 text-[12px] text-agency-bad">
          {error}
        </p>
      : null}

      <ul className="mt-4 flex flex-wrap gap-2">
        {DEPARTMENTS.map((d) => {
          const on = active.has(d.id);
          const busy = saving === d.id;
          return (
            <li
              key={d.id}
              className={cn(
                "flex min-w-[160px] flex-col gap-1.5 rounded-xl border px-3 py-2.5",
                on ? "border-agency-brand-border bg-agency-brand-soft/40" : "border-border bg-surface-muted/40",
              )}
            >
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!canEdit || busy || Boolean(client.isGroup)}
                  onChange={() => void toggle(d.id)}
                  className="size-3.5 rounded border-border text-agency-brand"
                />
                <span className="font-sans text-[12px] font-semibold text-fg">{d.short ?? d.name}</span>
              </label>
              {on ?
                <SearchableSelect
                  options={team.map((m) => ({ value: m.id, label: m.name }))}
                  value={assigneeSelectValue(d.id)}
                  disabled={!canEdit || busy || Boolean(client.isGroup)}
                  onChange={(v) => void setAssignee(d.id, v)}
                  allowEmpty
                  emptyOptionLabel="Vælg ansvarlig…"
                  searchPlaceholder="Søg…"
                  triggerClassName="h-8 rounded-lg border border-border bg-canvas px-2 font-sans text-[11px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-agency-brand"
                  aria-label={`Ansvarlig ${d.short ?? d.name}`}
                />
              : <p className="font-sans text-[10px] text-fg-quiet">Inaktiv</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

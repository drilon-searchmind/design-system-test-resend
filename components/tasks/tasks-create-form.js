"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { TaskEstimateHoursSelect } from "@/components/tasks/task-estimate-hours-select";
import { readRichTextEditorHtml, TaskRichTextEditor } from "@/components/tasks/task-rich-text-editor";
import { TeamMemberMultiSelect } from "@/components/tasks/team-member-multi-select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { normalizeDeptKey } from "@/lib/crm/dept-keys";
import { resolveAssigneeToMemberKey } from "@/lib/crm/member-discipline-map";
import { snapTaskEstimateHours } from "@/lib/crm/task-estimate-hours";
import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";
import { cn } from "@/lib/utils";

/**
 * @param {number} offsetDays
 */
function isoDatePlusCalendarDays(offsetDays) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}

/**
 * @typedef {{
 *   key: string;
 *   title: string;
 *   hint: string;
 *   departmentKey: string;
 *   priority: "high" | "medium" | "low";
 *   suggestedHours: number | null;
 *   defaultDueOffsetDays: number;
 *   assigneeMemberKeys?: string[];
 *   billable?: boolean;
 * }} TaskTemplatePreset
 */

/**
 * @param {{
 *   departments: Array<{ id: string; name: string }>;
 *   team: Array<{ id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   clientsPicklist: Array<{ value: string; label: string }>;
 *   clientDeptAssigneesBySlug?: Record<string, Record<string, string>>;
 *   taskTemplatesForCreate?: TaskTemplatePreset[];
 *   mineAssigneeKey?: string;
 *   submitting?: boolean;
 *   error?: string | null;
 *   onSubmit: (body: Record<string, unknown>) => void;
 *   onCancel: () => void;
 *   variant?: "card" | "modal";
 *   parentTaskId?: string;
 *   lockedClientSlug?: string;
 * }} props `lockedClientSlug` hides the client picker and always submits that client.
 *   `clientDeptAssigneesBySlug` maps kunde-slug → afdeling → memberKey/navn (kanalansvarlig).
 */
export function TasksCreateForm({
  departments,
  team,
  clientsPicklist,
  clientDeptAssigneesBySlug = {},
  taskTemplatesForCreate = [],
  mineAssigneeKey = "",
  submitting,
  error,
  onSubmit,
  onCancel,
  variant = "card",
  parentTaskId = "",
  lockedClientSlug = "",
}) {
  const isSubTaskCreate = Boolean(parentTaskId.trim());
  const lockedSlug = String(lockedClientSlug ?? "").trim();
  const descriptionRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [templateKey, setTemplateKey] = useState("");
  const [title, setTitle] = useState("");
  const [hint, setHint] = useState("");
  const [clientSlug, setClientSlug] = useState(
    lockedSlug || clientsPicklist[0]?.value || "",
  );
  const [departmentKey, setDepartmentKey] = useState("");
  const [selectedAssignees, setSelectedAssignees] = useState(() => new Set());
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("todo");
  const [billable, setBillable] = useState(/** @type {"yes" | "no"} */ ("yes"));
  const [estimateHours, setEstimateHours] = useState("");
  const [loadWarning, setLoadWarning] = useState(/** @type {string | null} */ (null));
  const [loadChecking, setLoadChecking] = useState(false);

  const teamPicklist = useMemo(
    () => team.map((m) => ({ key: m.id, name: m.name })),
    [team],
  );

  /**
   * Kanalansvarlig for kunde + afdeling (fra kundens deptAssignees).
   * @param {string} slug
   * @param {string} dept
   */
  const resolveChannelAssigneeKey = useCallback(
    (slug, dept) => {
      const s = String(slug ?? "").trim();
      const d = String(dept ?? "").trim();
      if (!s || !d || d === "—") return null;
      const assignees = clientDeptAssigneesBySlug[s];
      if (!assignees || typeof assignees !== "object") return null;
      const raw =
        assignees[d] ||
        assignees[normalizeDeptKey(d)] ||
        Object.entries(assignees).find(([k]) => normalizeDeptKey(k) === normalizeDeptKey(d))?.[1] ||
        "";
      if (!String(raw).trim()) return null;
      return resolveAssigneeToMemberKey(String(raw), teamPicklist);
    },
    [clientDeptAssigneesBySlug, teamPicklist],
  );

  /** @param {string} slug @param {string} dept */
  const applyChannelAssignee = useCallback(
    (slug, dept) => {
      const key = resolveChannelAssigneeKey(slug, dept);
      if (key) setSelectedAssignees(new Set([key]));
    },
    [resolveChannelAssigneeKey],
  );

  useEffect(() => {
    const due = dueDate.trim().slice(0, 10);
    const keys = [...selectedAssignees];
    if (!due || keys.length === 0) {
      setLoadWarning(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setLoadChecking(true);
        try {
          /** @type {string[]} */
          const warnings = [];
          for (const memberKey of keys.slice(0, 4)) {
            const qs = databaseApiQuery({ memberKey, dueDate: due });
            const res = await fetch(`/api/tasks/assignee-load?${qs}`, { cache: "no-store" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) continue;
            if (data?.overloaded && typeof data.warning === "string") warnings.push(data.warning);
          }
          if (!cancelled) setLoadWarning(warnings[0] ?? null);
        } catch {
          if (!cancelled) setLoadWarning(null);
        } finally {
          if (!cancelled) setLoadChecking(false);
        }
      })();
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dueDate, selectedAssignees]);

  const applyTemplate = useCallback(
    (nextKey) => {
      setTemplateKey(nextKey);
      if (!nextKey) return;
      const tpl = taskTemplatesForCreate.find((t) => t.key === nextKey);
      if (!tpl) return;
      setTitle(tpl.title);
      setHint(tpl.hint ?? "");
      if (descriptionRef.current && tpl.hint) {
        descriptionRef.current.innerHTML = tpl.hint.includes("<") ? tpl.hint : `<p>${tpl.hint}</p>`;
      }
      const nextDept = tpl.departmentKey ? tpl.departmentKey : "";
      setDepartmentKey(nextDept);
      setPriority(tpl.priority);
      if (typeof tpl.defaultDueOffsetDays === "number" && Number.isFinite(tpl.defaultDueOffsetDays)) {
        setDueDate(isoDatePlusCalendarDays(tpl.defaultDueOffsetDays));
      }
      {
        const snapped = snapTaskEstimateHours(tpl.suggestedHours);
        setEstimateHours(snapped == null ? "" : String(snapped));
      }
      const channelKey = resolveChannelAssigneeKey(lockedSlug || clientSlug, nextDept);
      if (channelKey) {
        setSelectedAssignees(new Set([channelKey]));
      } else if (Array.isArray(tpl.assigneeMemberKeys) && tpl.assigneeMemberKeys.length) {
        setSelectedAssignees(new Set(tpl.assigneeMemberKeys));
      } else {
        setSelectedAssignees(new Set());
      }
      setBillable(tpl.billable === false ? "no" : "yes");
    },
    [taskTemplatesForCreate, resolveChannelAssigneeKey, lockedSlug, clientSlug],
  );

  const submit = useCallback(() => {
    const description = readRichTextEditorHtml(descriptionRef.current);
    /** @type {Record<string, unknown>} */
    const body = {
      title: title.trim(),
      hint,
      description,
      priority,
      status,
      billable: billable === "yes",
    };
    if (!isSubTaskCreate) {
      body.clientSlug = lockedSlug || clientSlug;
      body.priority = priority;
    } else {
      body.parentTaskId = parentTaskId.trim();
    }
    if (dueDate.trim()) body.dueDate = dueDate.trim().slice(0, 10);
    if (departmentKey && departmentKey !== "—") body.departmentKey = departmentKey;
    if (selectedAssignees.size) body.assigneeMemberKeys = [...selectedAssignees];
    if (templateKey.trim()) body.templateKey = templateKey.trim();
    const eh = snapTaskEstimateHours(estimateHours);
    if (eh != null) body.estimateHours = eh;
    onSubmit(body);
  }, [
    title,
    hint,
    clientSlug,
    lockedSlug,
    departmentKey,
    selectedAssignees,
    dueDate,
    priority,
    status,
    billable,
    templateKey,
    estimateHours,
    onSubmit,
    isSubTaskCreate,
    parentTaskId,
  ]);

  const isModal = variant === "modal";

  return (
    <div
      className={cn(isModal ? "flex flex-col gap-4" : "tally-panel p-4 md:p-5")}
      role="region"
      aria-label={isModal ? "Opret ny opgave — formular" : isSubTaskCreate ? "Opret delopgave" : "Opret opgave"}
    >
      {isModal ? null : (
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          {isSubTaskCreate ? "Ny delopgave" : "Ny opgave"}
        </h2>
      )}
      <div className={cn("grid gap-4 sm:grid-cols-2", !isModal && "mt-4")}>
        {taskTemplatesForCreate.length > 0 ?
          <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted sm:col-span-2">
            <span>Skabelon (valgfri)</span>
            <SearchableSelect
              options={taskTemplatesForCreate.map((t) => ({ value: t.key, label: t.title }))}
              value={templateKey}
              onChange={applyTemplate}
              allowEmpty
              emptyOptionLabel="— Ingen (start forfra)"
              searchPlaceholder="Søg skabelon…"
              triggerClassName="bg-surface-muted"
              aria-label="Skabelon"
            />
            <span className="font-sans text-[11px] leading-snug text-fg-quiet">
              Udfylder titel, beskrivelse, disciplin, ansvarlige, tidstype og deadline; du kan rette alt før oprettelse.
            </span>
          </label>
        : null}
        <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
          <span>Titel *</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={cn(
              "rounded-md border border-border bg-surface-muted px-3 py-2 font-sans text-[13px] text-fg",
              "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
            )}
          />
        </label>
        {!isSubTaskCreate && !lockedSlug ?
          <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
            <span>Kunde *</span>
            <SearchableSelect
              options={clientsPicklist}
              value={clientSlug}
              onChange={(next) => {
                setClientSlug(next);
                applyChannelAssignee(next, departmentKey);
              }}
              placeholder="Vælg kunde…"
              searchPlaceholder="Søg kunde…"
              formatGroupLabel={(name) => `Kundegruppe · ${name}`}
              triggerClassName="bg-surface-muted"
              aria-label="Kunde"
            />
          </label>
        : !isSubTaskCreate && lockedSlug ?
          <p className="flex flex-col justify-end font-sans text-[12px] leading-snug text-fg-muted">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Kunde</span>
            <span className="mt-1 text-fg">
              {clientsPicklist.find((c) => c.value === lockedSlug)?.label ?? lockedSlug}
            </span>
          </p>
        : (
          <p className="flex flex-col justify-end font-sans text-[12px] leading-snug text-fg-muted">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Kunde</span>
            <span className="mt-1">Arves fra hovedopgaven.</span>
          </p>
        )}

        <div className="flex flex-col gap-1.5 font-sans text-[12px] text-fg-muted sm:col-span-2">
          <span>Beskrivelse</span>
          <TaskRichTextEditor
            editorRef={descriptionRef}
            disabled={submitting}
            placeholder="Beskriv opgaven — formatering, lister m.m."
          />
        </div>

        <label className="hidden flex-col gap-1 font-sans text-[12px] text-fg-muted sm:col-span-2">
          <span>Kort hint (valgfri)</span>
          <input
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="Kort linje til lister og overblik"
            className={cn(
              "rounded-md border border-border bg-surface-muted px-3 py-2 font-sans text-[13px] text-fg",
              "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
            )}
          />
        </label>

        <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
          <span>Afdeling</span>
          <SearchableSelect
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            value={departmentKey}
            onChange={(next) => {
              setDepartmentKey(next);
              applyChannelAssignee(lockedSlug || clientSlug, next);
            }}
            allowEmpty
            emptyOptionLabel="—"
            searchPlaceholder="Søg afdeling…"
            triggerClassName="bg-surface-muted"
            aria-label="Afdeling"
          />
          {(lockedSlug || clientSlug) && departmentKey ?
            <span className="font-sans text-[11px] leading-snug text-fg-quiet">
              Ansvarlig sættes til kanalens assignee på kunden, når den er sat.
            </span>
          : null}
        </label>

        <div className="flex flex-col gap-1.5 font-sans text-[12px] text-fg-muted">
          <span>Ansvarlig</span>
          <TeamMemberMultiSelect
            team={team}
            selected={selectedAssignees}
            onChange={setSelectedAssignees}
            mineAssigneeKey={mineAssigneeKey}
            emptyLabel="Vælg ansvarlige"
            allSelectedLabel="Alle ansvarlige"
            countLabel={(n) => `${n} ansvarlige`}
            showQuickActions
          />
        </div>

        <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
          <span>Deadline</span>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={cn(
              "rounded-md border border-border bg-surface-muted px-3 py-2 font-sans text-[13px] text-fg",
              "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
            )}
          />
        </label>
        <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
          <span>Estimerede timer</span>
          <TaskEstimateHoursSelect
            value={estimateHours}
            onChange={(hours) => setEstimateHours(hours == null ? "" : String(hours))}
            disabled={submitting}
          />
          <span className="font-sans text-[11px] leading-snug text-fg-quiet">
            Vælg hele eller halve timer (0,5–16 t).
          </span>
        </label>
        <div className="flex flex-col gap-1.5 font-sans text-[12px] text-fg-muted sm:col-span-2">
          <span>Tidstype</span>
          <PulseSegmentedControl
            size="sm"
            active={billable}
            onChange={(id) => setBillable(/** @type {"yes" | "no"} */ (id))}
            tabs={[
              { id: "yes", label: "Fakturerbar" },
              { id: "no", label: "Intern" },
            ]}
          />
          <span className="font-sans text-[11px] leading-snug text-fg-quiet">
            Styrer standard for tidsregistrering på opgaven — kan overrides i timer.
          </span>
        </div>
        {!isSubTaskCreate && SHOW_TASK_PRIORITY ?
          <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
            <span>Prioritet</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={cn(
                "rounded-md border border-border bg-surface-muted px-3 py-2 font-sans text-[13px] text-fg",
                "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
              )}
            >
              <option value="high">Høj</option>
              <option value="medium">Medium</option>
              <option value="low">Lav</option>
            </select>
          </label>
        : null}
        <label className="flex flex-col gap-1 font-sans text-[12px] text-fg-muted">
          <span>Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={cn(
              "rounded-md border border-border bg-surface-muted px-3 py-2 font-sans text-[13px] text-fg",
              "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
            )}
          >
            <option value="todo">Todo</option>
            <option value="doing">I gang</option>
            <option value="review">Review</option>
            <option value="blocked">Blokeret</option>
            <option value="done">Færdig</option>
          </select>
        </label>
      </div>
      {loadWarning ?
        <p className="mt-3 rounded-lg border border-agency-warn-border bg-agency-warn-soft px-3 py-2 font-sans text-[12px] leading-snug text-agency-warn">
          {loadChecking ? "Tjekker belastning… " : "Heads-up: "}
          {loadWarning} Du kan stadig oprette opgaven.
        </p>
      : loadChecking ?
        <p className="mt-3 font-sans text-[11px] text-fg-quiet">Tjekker belastning for ansvarlige…</p>
      : null}
      {error ?
        <p className="mt-3 rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 font-sans text-[12px] text-agency-bad">
          {error}
        </p>
      : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={submitting || !title.trim()}
          onClick={() => submit()}
          className={cn(
            "inline-flex h-9 items-center rounded-md px-4 font-sans text-[13px] font-medium",
            "bg-agency-brand text-white hover:opacity-90 disabled:opacity-40",
          )}
        >
          {submitting ? "Opretter…" : "Opret"}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="inline-flex h-9 items-center rounded-md border border-border bg-surface-muted px-4 font-sans text-[13px] text-fg-muted hover:bg-surface-card"
        >
          Annuller
        </button>
      </div>
    </div>
  );
}

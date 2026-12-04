"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { CrmAvatar } from "@/components/crm/crm-avatar";
import { CrmDialog } from "@/components/crm/crm-dialog";
import { TaskPriorityChip } from "@/components/crm/task-priority-chip";
import { TaskStatusChip } from "@/components/crm/task-status-chip";
import { useDataSource } from "@/components/crm/use-data-source";
import { PulseIconChevronDown, PulseIconChevronRight } from "@/components/pulse/pulse-icons";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { TasksCreateForm } from "@/components/tasks/tasks-create-form";
import { TaskSubtaskBadge } from "@/components/tasks/task-subtask-badge";
import { routes, taskHref } from "@/config/routes";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import {
  formatHoursCompactDa,
  formatHoursDecimalDa,
  formatIsoDateDa,
  formatMinutesDa,
} from "@/lib/crm/format-da";
import { DEPARTMENTS } from "@/lib/crm/static-data";
import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";
import {
  TASK_DEMO_REF_DATE,
  taskDaysUntilDue,
  taskDueReferenceTodayIso,
  taskIsDone,
  taskIsOverdue,
  taskIsSubTaskRow,
} from "@/lib/crm/task-utils";
import { cn } from "@/lib/utils";

const GRID_WITH_PRIO =
  "grid-cols-[minmax(200px,2.2fr)_minmax(92px,0.92fr)_minmax(40px,0.38fr)_minmax(70px,0.68fr)_minmax(72px,0.7fr)_minmax(58px,0.55fr)_minmax(64px,0.6fr)_minmax(80px,0.78fr)_36px]";
const GRID_NO_PRIO =
  "grid-cols-[minmax(200px,2.2fr)_minmax(92px,0.92fr)_minmax(40px,0.38fr)_minmax(72px,0.7fr)_minmax(58px,0.55fr)_minmax(64px,0.6fr)_minmax(80px,0.78fr)_36px]";
const GRID = SHOW_TASK_PRIORITY ? GRID_WITH_PRIO : GRID_NO_PRIO;

/**
 * @typedef {{
 *   id: string;
 *   at: string;
 *   dur: number;
 *   desc: string;
 *   memberKey?: string;
 *   memberName?: string;
 * }} ClientTaskTimeLogEntry
 */

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   status: 'todo' | 'doing' | 'review' | 'done' | 'blocked';
 *   priority: 'low' | 'medium' | 'high';
 *   dueDate: string;
 *   dept?: string;
 *   assigneeId?: string;
 *   assigneeIds?: string[];
 *   estimateHours?: number | null;
 *   loggedMinutes?: number;
 *   timeLog?: ClientTaskTimeLogEntry[];
 *   isSubTask?: boolean;
 *   parentTaskId?: string;
 *   parentTaskTitle?: string;
 * }} ClientTask
 */

/** @typedef {{ id: string; name: string; short?: string }} ClientTaskDepartment */

const NO_DEPT = "__none";

/** Statiske klassenavne så Tailwind kan se dem. */
const DEPT_DOT = /** @type {Record<string, string>} */ ({
  seo: "bg-agency-dep-seo",
  ppc: "bg-agency-dep-ppc",
  social: "bg-agency-dep-social",
  email: "bg-agency-dep-email",
  geo: "bg-agency-dep-geo",
  creative: "bg-agency-dep-creative",
  content: "bg-agency-dep-content",
  martech: "bg-agency-dep-martech",
  web: "bg-agency-dep-web",
  cro: "bg-agency-dep-cro",
});

/**
 * @param {{
 *   row: ClientTask;
 *   teamById: Record<string, { id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   deptById: Map<string, ClientTaskDepartment>;
 *   refDateIso: string;
 *   showBorder: boolean;
 * }} props
 */
function ClientTaskRow({ row, teamById, deptById, refDateIso, showBorder }) {
  const [timeOpen, setTimeOpen] = useState(false);
  const keys =
    Array.isArray(row.assigneeIds) && row.assigneeIds.length ? row.assigneeIds
    : row.assigneeId ? [row.assigneeId]
    : [];
  const assignees = keys.map((id) => teamById[id]).filter(Boolean);
  const primary = assignees[0] ?? null;
  const dept = row.dept ? deptById.get(row.dept) : undefined;
  const deptShort = dept?.short ?? (row.dept ? row.dept.slice(0, 4).toUpperCase() : "—");
  const done = taskIsDone(row.status);
  const overdue = taskIsOverdue(row, refDateIso);
  const daysLeft = !done && row.dueDate ? taskDaysUntilDue(row.dueDate, refDateIso) : null;
  const timeLog = Array.isArray(row.timeLog) ? row.timeLog : [];
  const loggedMinutes =
    typeof row.loggedMinutes === "number" && Number.isFinite(row.loggedMinutes) ?
      row.loggedMinutes
    : timeLog.reduce((s, e) => s + (Number(e.dur) || 0), 0);
  const hasTime = loggedMinutes > 0 || timeLog.length > 0;
  const href = taskHref(row);

  return (
    <div
      className={cn(
        showBorder && "border-b border-border-soft",
        taskIsSubTaskRow(row) && "bg-surface-muted/35",
        overdue && "bg-agency-bad-soft/20 shadow-[inset_3px_0_0_var(--agency-bad)]",
      )}
    >
      <div
        className={cn(
          "grid w-full gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-muted md:px-4 md:py-2.5",
          GRID,
          overdue && "hover:bg-agency-bad-soft/35",
        )}
      >
        <Link href={href} className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="font-sans text-[13px] font-medium leading-snug text-fg">{row.title}</div>
            {taskIsSubTaskRow(row) ? <TaskSubtaskBadge compact /> : null}
            {overdue ?
              <span className="rounded-md border border-agency-bad-border bg-agency-bad-soft px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-agency-bad">
                Overskredet
              </span>
            : null}
          </div>
          {taskIsSubTaskRow(row) && row.parentTaskTitle ?
            <div className="mt-0.5 line-clamp-1 font-sans text-[10px] text-fg-quiet">Under {row.parentTaskTitle}</div>
          : null}
        </Link>

        <Link href={href} className="flex min-w-0 items-center gap-1.5">
          {assignees.length > 0 ?
            <>
              <div className="flex shrink-0 -space-x-1.5">
                {assignees.slice(0, 3).map((a) => (
                  <CrmAvatar
                    key={a.id}
                    label={a.avatar ?? a.name.slice(0, 2)}
                    src={a.image}
                    hue={a.hue ?? 220}
                    className="size-5 text-[9px] ring-2 ring-canvas"
                  />
                ))}
              </div>
              <span className="truncate font-sans text-[12px] text-fg-muted">
                {primary?.name}
                {assignees.length > 1 ? ` +${assignees.length - 1}` : ""}
              </span>
            </>
          : <span className="text-fg-quiet">—</span>}
        </Link>

        <Link href={href} className="hidden items-center justify-center gap-1 sm:flex" title={dept?.name}>
          {row.dept ? <span className={cn("size-1.5 rounded-full", DEPT_DOT[row.dept] ?? "bg-fg-quiet")} /> : null}
          <span className="text-[10px] font-semibold text-fg-muted">{deptShort}</span>
        </Link>

        {SHOW_TASK_PRIORITY ?
          <Link href={href} className="flex items-center">
            <TaskPriorityChip priority={row.priority} className="origin-left scale-95" />
          </Link>
        : null}

        <Link href={href} className="flex items-center">
          <TaskStatusChip status={row.status} className="origin-left scale-95" />
        </Link>

        <Link href={href} className="flex items-center">
          {typeof row.estimateHours === "number" && Number.isFinite(row.estimateHours) ?
            <span className="inline-flex min-w-[2.5rem] items-center justify-center rounded-md border border-agency-brand-border bg-agency-brand-soft px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-agency-brand">
              {formatHoursCompactDa(row.estimateHours)}t
            </span>
          : <span className="text-[12px] text-fg-quiet">—</span>}
        </Link>

        <div className="flex items-center">
          {hasTime ?
            <button
              type="button"
              aria-expanded={timeOpen}
              aria-label={
                timeOpen ?
                  `Skjul tidslog (${formatHoursDecimalDa(loggedMinutes)})`
                : `Vis tidslog (${formatHoursDecimalDa(loggedMinutes)})`
              }
              title="Tidslog"
              onClick={() => setTimeOpen((v) => !v)}
              className={cn(
                "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums transition-colors",
                timeOpen ?
                  "border-agency-brand-border bg-agency-brand-soft text-agency-brand"
                : "border-border bg-surface-muted text-fg-muted hover:border-agency-brand-border hover:text-agency-brand",
              )}
            >
              {formatHoursCompactDa(loggedMinutes / 60)}t
              <PulseIconChevronDown
                size={10}
                className={cn("transition-transform", timeOpen && "rotate-180")}
              />
            </button>
          : <span className="text-[12px] text-fg-quiet" title="Ingen tid registreret">
              —
            </span>}
        </div>

        <Link href={href} className="flex min-w-0 flex-col gap-0.5">
          <span
            className={cn(
              "text-[12px] tabular-nums text-fg",
              overdue && "font-semibold text-agency-bad",
              !overdue && daysLeft !== null && daysLeft <= 7 && daysLeft >= 0 && "text-agency-warn",
              done && "text-fg-muted",
            )}
          >
            {formatIsoDateDa(row.dueDate)}
          </span>
          {!done ?
            <span
              className={cn(
                "text-[10px] tabular-nums",
                overdue && "text-agency-bad",
                !overdue && daysLeft !== null && daysLeft <= 7 && daysLeft >= 0 && "text-agency-warn",
                !overdue && (daysLeft === null || daysLeft > 7) && "text-fg-quiet",
              )}
            >
              {overdue ?
                `${Math.abs(daysLeft ?? 0)} d overskredet`
              : daysLeft === 0 ?
                "I dag"
              : `Om ${daysLeft} d`}
            </span>
          : <span className="text-[10px] text-fg-quiet">Afsluttet</span>}
        </Link>

        <Link href={href} className="flex items-center justify-self-end" aria-label={`Åbn ${row.title}`}>
          <PulseIconChevronRight className="text-fg-quiet" />
        </Link>
      </div>

      {timeOpen && hasTime ?
        <div className="border-t border-border-soft bg-surface-muted/40 px-3 py-2.5 md:px-4">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Tidslog</p>
            <p className="font-sans text-[12px] tabular-nums text-fg">
              {formatHoursDecimalDa(loggedMinutes)}
              <span className="text-fg-quiet"> · {formatMinutesDa(loggedMinutes)}</span>
              <span className="text-fg-quiet"> · {timeLog.length} poster</span>
            </p>
          </div>
          {timeLog.length === 0 ?
            <p className="font-sans text-[12px] text-fg-muted">Ingen poster at vise.</p>
          : <ul className="flex flex-col gap-1.5">
              {timeLog.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-lg border border-border-soft bg-canvas/60 px-2.5 py-1.5 font-sans text-[12px]"
                >
                  <span className="text-[11px] tabular-nums text-fg-soft">{e.at}</span>
                  <span className="text-[11px] font-medium tabular-nums text-agency-brand">
                    {formatMinutesDa(e.dur)}
                  </span>
                  {e.memberName ?
                    <span className="text-[11px] font-medium text-fg">{e.memberName}</span>
                  : null}
                  <span className="min-w-[40%] flex-1 text-fg-muted">{e.desc || "—"}</span>
                </li>
              ))}
            </ul>
          }
        </div>
      : null}
    </div>
  );
}

const TABLE_HEAD = (
  <div
    className={cn(
      "grid gap-3 border-b border-border bg-surface-muted/90 px-3 py-2",
      "text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft md:px-4",
      GRID,
    )}
  >
    <span>Opgave</span>
    <span>Ansvarlig</span>
    <span className="hidden sm:inline">Afd.</span>
    {SHOW_TASK_PRIORITY ? <span>Prio</span> : null}
    <span>Status</span>
    <span className="text-agency-brand">Est.</span>
    <span>Tid</span>
    <span>Deadline</span>
    <span />
  </div>
);

/**
 * @param {{
 *   tasks: ClientTask[];
 *   clientLabel: string;
 *   clientSlug?: string;
 *   team?: Array<{ id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   departments?: ClientTaskDepartment[];
 *   deptAssignees?: Record<string, string>;
 *   onCreated?: () => void;
 * }} props `departments` fra databasen (navne); demo/fallback = static DEPARTMENTS.
 */
export function ClientDetailTasksCard({
  tasks,
  clientLabel,
  clientSlug = "",
  team = [],
  departments,
  deptAssignees = {},
  onCreated,
}) {
  const dataSource = useDataSource();
  const refDateIso = dataSource === "demo" ? TASK_DEMO_REF_DATE : taskDueReferenceTodayIso();
  const [showDone, setShowDone] = useState(false);
  const [deptFilter, setDeptFilter] = useState("all");
  const [grouped, setGrouped] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState(/** @type {string | null} */ (null));
  const openCount = tasks.filter((t) => !taskIsDone(t.status)).length;
  const overdueCount = tasks.filter((t) => taskIsOverdue(t, refDateIso)).length;
  const canCreate = dataSource === "database" && Boolean(clientSlug.trim());

  const clientsPicklist = useMemo(
    () => (clientSlug ? [{ value: clientSlug, label: clientLabel || clientSlug }] : []),
    [clientLabel, clientSlug],
  );

  const clientDeptAssigneesBySlug = useMemo(() => {
    if (!clientSlug.trim()) return {};
    return { [clientSlug]: deptAssignees && typeof deptAssignees === "object" ? deptAssignees : {} };
  }, [clientSlug, deptAssignees]);

  const openCreateModal = useCallback(() => {
    setCreateFormKey((n) => n + 1);
    setShowCreate(true);
    setCreateError(null);
  }, []);

  const closeCreateModal = useCallback(() => {
    setShowCreate(false);
    setCreateError(null);
  }, []);

  const handleCreateSubmit = useCallback(
    async (body) => {
      if (!canCreate) return;
      setCreateSubmitting(true);
      setCreateError(null);
      try {
        const qs = databaseApiQuery();
        const res = await fetch(`/api/tasks?${qs}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, clientSlug }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error ?? "Kunne ikke oprette opgave");
        closeCreateModal();
        onCreated?.();
        window.dispatchEvent(new Event("crm-notifications-changed"));
      } catch (e) {
        setCreateError(e instanceof Error ? e.message : "Fejl");
      } finally {
        setCreateSubmitting(false);
      }
    },
    [canCreate, clientSlug, closeCreateModal, onCreated],
  );

  const teamById = useMemo(() => Object.fromEntries(team.map((m) => [m.id, m])), [team]);
  const deptById = useMemo(() => {
    /** @type {Map<string, ClientTaskDepartment>} */
    const map = new Map(DEPARTMENTS.map((d) => [d.id, { id: d.id, name: d.name, short: d.short }]));
    for (const d of departments ?? []) {
      const prev = map.get(d.id);
      map.set(d.id, { id: d.id, name: d.name || prev?.name || d.id, short: d.short ?? prev?.short });
    }
    return map;
  }, [departments]);

  const deptOptions = useMemo(
    () => [...deptById.values()].map((d) => ({ id: d.id, name: d.name || d.id })),
    [deptById],
  );

  const sorted = useMemo(() => {
    const visible = showDone ? tasks : tasks.filter((t) => !taskIsDone(t.status));
    return [...visible].sort((a, b) => {
      const ad = taskIsDone(a.status) ? 1 : 0;
      const bd = taskIsDone(b.status) ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31");
    });
  }, [tasks, showDone]);

  /** Afdelinger med opgaver (i den aktuelle visning), med antal — sorteret efter antal. */
  const deptGroups = useMemo(() => {
    /** @type {Map<string, ClientTask[]>} */
    const byDept = new Map();
    for (const t of sorted) {
      const key = t.dept && t.dept !== "—" ? t.dept : NO_DEPT;
      const list = byDept.get(key);
      if (list) list.push(t);
      else byDept.set(key, [t]);
    }
    return [...byDept.entries()]
      .map(([key, rows]) => ({
        key,
        label: key === NO_DEPT ? "Uden afdeling" : (deptById.get(key)?.name ?? key),
        rows,
      }))
      .sort((a, b) => (a.key === NO_DEPT ? 1 : b.key === NO_DEPT ? -1 : b.rows.length - a.rows.length));
  }, [sorted, deptById]);

  const activeFilter = deptFilter === "all" || deptGroups.some((g) => g.key === deptFilter) ? deptFilter : "all";
  const sections =
    activeFilter !== "all" ? deptGroups.filter((g) => g.key === activeFilter)
    : grouped ? deptGroups
    : [{ key: "all", label: "", rows: sorted }];

  return (
    <section className="tally-panel overflow-hidden" aria-label="Opgaver">
      <div className="flex flex-col gap-3 border-b border-border px-3 py-3 md:flex-row md:flex-wrap md:items-center md:gap-2 md:px-4">
        <h3 className="font-sans text-sm font-semibold text-fg">Opgaver</h3>
        <span className="inline-flex h-[22px] items-center rounded-full border border-agency-brand-border bg-agency-brand-soft px-2 text-[11px] font-medium tabular-nums text-agency-brand">
          {openCount} åbne
        </span>
        {overdueCount > 0 ?
          <span className="inline-flex h-[22px] items-center rounded-full border border-agency-bad-border bg-agency-bad-soft px-2 text-[11px] font-medium tabular-nums text-agency-bad">
            {overdueCount} overskredet
          </span>
        : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 md:ml-auto">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-[11px] text-fg-muted">
            <input
              type="checkbox"
              checked={grouped}
              onChange={(e) => setGrouped(e.target.checked)}
              className="size-3.5 accent-[var(--agency-brand)]"
            />
            Gruppér pr. afdeling
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-[11px] text-fg-muted">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)}
              className="size-3.5 accent-[var(--agency-brand)]"
            />
            Vis afsluttede
          </label>
          <Link href={routes.tasks} className="font-sans text-[11px] font-medium text-agency-brand hover:underline">
            Hele opgavelisten →
          </Link>
          {canCreate ?
            <button
              type="button"
              onClick={openCreateModal}
              aria-haspopup="dialog"
              aria-expanded={showCreate}
              className={cn(
                "inline-flex h-[30px] items-center rounded-md border px-3 font-sans text-[12px] font-medium",
                showCreate ?
                  "border-agency-brand-border bg-agency-brand-soft text-agency-brand"
                : "border-border bg-surface-muted text-fg hover:border-agency-brand-border hover:bg-agency-brand-soft hover:text-agency-brand",
              )}
            >
              Opret opgave
            </button>
          : null}
        </div>
      </div>

      <CrmDialog
        open={showCreate && canCreate}
        onClose={closeCreateModal}
        ariaLabel="Ny opgave"
        maxWidthClass="w-[min(100vw-1.5rem,640px)]"
      >
        <div className="flex max-h-[min(92vh,920px)] flex-col">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4 md:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Ny registrering</p>
              <h2 className="font-sans text-[17px] font-semibold leading-snug text-fg md:text-[18px]">
                Ny opgave · {clientLabel}
              </h2>
            </div>
            <button
              type="button"
              onClick={closeCreateModal}
              disabled={createSubmitting}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted text-lg leading-none text-fg-muted hover:border-agency-brand-border hover:text-fg disabled:opacity-40"
              aria-label="Luk"
            >
              ×
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4 md:px-6 md:pb-8">
            <TasksCreateForm
              key={createFormKey}
              departments={deptOptions}
              team={team}
              clientsPicklist={clientsPicklist}
              clientDeptAssigneesBySlug={clientDeptAssigneesBySlug}
              lockedClientSlug={clientSlug}
              submitting={createSubmitting}
              error={createError}
              onSubmit={handleCreateSubmit}
              onCancel={closeCreateModal}
              variant="modal"
            />
          </div>
        </div>
      </CrmDialog>

      {deptGroups.length > 1 ?
        <div className="overflow-x-auto border-b border-border-soft px-3 py-2 md:px-4">
          <PulseSegmentedControl
            size="sm"
            active={activeFilter}
            onChange={setDeptFilter}
            tabs={[
              { id: "all", label: "Alle", count: sorted.length },
              ...deptGroups.map((g) => ({
                id: g.key,
                label: g.key === NO_DEPT ? "Uden afd." : (deptById.get(g.key)?.short ?? g.label),
                count: g.rows.length,
              })),
            ]}
          />
        </div>
      : null}

      {sorted.length === 0 ?
        <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
          <p className="text-[13px] text-fg-muted">Ingen opgaver for {clientLabel}.</p>
          {canCreate ?
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-[30px] items-center rounded-md border border-agency-brand-border bg-agency-brand-soft px-3 font-sans text-[12px] font-medium text-agency-brand"
            >
              Opret opgave
            </button>
          : null}
        </div>
      : <div className="max-h-[800px] overflow-x-auto overflow-y-auto overscroll-contain">
          <div className="min-w-[980px]">
            {TABLE_HEAD}
            {sections.map((section) => (
              <div key={section.key}>
                {section.label ?
                  <div className="flex items-center gap-2 border-b border-border-soft bg-surface-muted/50 px-3 py-1.5 md:px-4">
                    <span className={cn("size-2 rounded-full", DEPT_DOT[section.key] ?? "bg-fg-quiet")} />
                    <span className="font-sans text-[11.5px] font-semibold text-fg">{section.label}</span>
                    <span className="font-sans text-[11px] tabular-nums text-fg-quiet">
                      {section.rows.length} {section.rows.length === 1 ? "opgave" : "opgaver"}
                    </span>
                  </div>
                : null}
                {section.rows.map((t, i) => (
                  <ClientTaskRow
                    key={t.id}
                    row={t}
                    teamById={teamById}
                    deptById={deptById}
                    refDateIso={refDateIso}
                    showBorder={i < section.rows.length - 1}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      }
    </section>
  );
}

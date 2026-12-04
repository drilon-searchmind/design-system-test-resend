"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ClientLogo } from "@/components/clients/client-logo";
import { AdvancedFilterBar } from "@/components/crm/advanced-filter-bar";
import { usePersistedState } from "@/lib/use-persisted-state";
import { TasksKanban } from "@/components/tasks/tasks-kanban";
import {
  TasksAssigneeFilter,
  taskMatchesAssigneeFilter,
} from "@/components/tasks/tasks-assignee-filter";
import { CrmAvatar } from "@/components/crm/crm-avatar";
import { TaskPriorityChip } from "@/components/crm/task-priority-chip";
import { TaskStatusChip } from "@/components/crm/task-status-chip";
import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";
import {
  PulseIconChevronDown,
  PulseIconChevronRight,
  PulseIconGrid,
  PulseIconList,
  PulseIconSearch,
} from "@/components/pulse/pulse-icons";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { routes, taskHref } from "@/config/routes";
import { TaskSubtaskBadge } from "@/components/tasks/task-subtask-badge";
import {
  TASK_DIRECTORY_BUILTIN_PRESETS,
  applyFilterRules,
  taskDirectoryAccessors,
  taskDirectoryFilterFields,
} from "@/lib/crm/advanced-filter";
import { loadLastFilterState, saveLastFilterState } from "@/lib/crm/filter-presets";
import { taskIsSubTaskRow } from "@/lib/crm/task-utils";
import { formatHoursCompactDa, formatIsoDateDa } from "@/lib/crm/format-da";
import {
  TASK_STATUS_SECTION_LABELS,
  TASK_STATUS_SECTION_ORDER,
  taskDaysUntilDue,
  taskIsDone,
  taskIsOverdue,
  taskPriorityRank,
} from "@/lib/crm/task-utils";
import { cn } from "@/lib/utils";

const TASKS_FILTER_SCOPE = "tasks-directory";

/** @param {unknown} v */
const validateScope = (v) =>
  v === "all" || v === "open" || v === "overdue" || v === "done" || v === "high" || v === "watching" ?
    v
  : null;
/** @param {unknown} v */
const validateSort = (v) => {
  if (v === "prio" && !SHOW_TASK_PRIORITY) return "due";
  return v === "due" || v === "prio" || v === "title" || v === "created" ? v : null;
};
/** @param {unknown} v */
const validateDensity = (v) => (v === "list" || v === "cards" ? v : null);

const GRID_WITH_PRIO =
  "grid-cols-[minmax(200px,2.2fr)_minmax(120px,1fr)_minmax(92px,0.92fr)_minmax(40px,0.38fr)_minmax(70px,0.68fr)_minmax(72px,0.7fr)_minmax(58px,0.55fr)_minmax(80px,0.78fr)_36px]";
const GRID_NO_PRIO =
  "grid-cols-[minmax(200px,2.2fr)_minmax(120px,1fr)_minmax(92px,0.92fr)_minmax(40px,0.38fr)_minmax(72px,0.7fr)_minmax(58px,0.55fr)_minmax(80px,0.78fr)_36px]";
const GRID = SHOW_TASK_PRIORITY ? GRID_WITH_PRIO : GRID_NO_PRIO;

/**
 * @param {{
 *   row: {
 *     id: string;
 *     title: string;
 *     hint?: string;
 *     clientName: string;
 *     clientLogo: string;
 *     clientHue: number;
 *     clientPrimaryDomain?: string;
 *     assigneeId: string;
 *     assigneeIds?: string[];
 *     dept: string;
 *     status: string;
 *     priority: string;
 *     dueDate: string;
 *     estimateHours?: number | null;
 *     isSubTask?: boolean;
 *     parentTaskId?: string;
 *     parentTaskTitle?: string;
 *   };
 *   teamById: Record<string, { id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   deptById: Record<string, { id: string; name?: string; short?: string }>;
 *   taskDueReferenceIso: string;
 *   showBorder?: boolean;
 * }} props
 */
function TaskTableRow({ row, teamById, deptById, taskDueReferenceIso, showBorder = true }) {
  const assigneeKeys =
    Array.isArray(row.assigneeIds) && row.assigneeIds.length ?
      row.assigneeIds
    : row.assigneeId ?
      [row.assigneeId]
    : [];
  const assignees = assigneeKeys.map((id) => teamById[id]).filter(Boolean);
  const primaryAssignee = assignees[0] ?? null;
  const dep = deptById[row.dept];
  const overdue = taskIsOverdue(row, taskDueReferenceIso);
  const daysLeft = !taskIsDone(row.status) ? taskDaysUntilDue(row.dueDate, taskDueReferenceIso) : null;

  const depShort =
    typeof dep?.short === "string" ?
      dep.short
    : typeof dep?.id === "string" ?
      dep.id.slice(0, 4).toUpperCase()
    : "—";

  return (
    <Link
      href={taskHref(row)}
      className={cn(
        "grid w-full gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-muted md:px-4 md:py-2.5",
        GRID,
        showBorder && "border-b border-border-soft",
        taskIsSubTaskRow(row) && "bg-surface-muted/35",
        overdue && "bg-agency-bad-soft/20 shadow-[inset_3px_0_0_var(--agency-bad)] hover:bg-agency-bad-soft/35",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="font-sans text-[13px] font-medium leading-snug text-fg">{row.title}</div>
          {taskIsSubTaskRow(row) ? <TaskSubtaskBadge compact /> : null}
          {!taskIsSubTaskRow(row) && typeof row.subTaskCount === "number" && row.subTaskCount > 0 ?
            <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-1.5 py-0.5 font-sans text-[10px] font-semibold tabular-nums text-fg-muted">
              {row.subTaskDoneCount ?? 0}/{row.subTaskCount} del
            </span>
          : null}
        </div>
        {taskIsSubTaskRow(row) && row.parentTaskTitle ?
          <div className="mt-0.5 line-clamp-1 font-sans text-[10px] text-fg-quiet">Under {row.parentTaskTitle}</div>
        : null}
      </div>

      <div className="flex min-w-0 items-center gap-2">
        <ClientLogo
          client={{
            id: row.clientId,
            name: row.clientName,
            logo: row.clientLogo,
            hue: row.clientHue,
            primaryDomain: row.clientPrimaryDomain || null,
          }}
          variant="solid"
          className="size-[26px] rounded-md text-[10.5px]"
        />
        <span className="truncate font-sans text-[12px] text-fg-muted">{row.clientName}</span>
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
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
              {primaryAssignee?.name}
              {assignees.length > 1 ? ` +${assignees.length - 1}` : ""}
            </span>
          </>
        : <span className="text-fg-quiet">—</span>}
      </div>

      <div className="hidden items-center justify-center sm:flex">
        <span className="text-[10px] font-semibold text-fg-muted">{depShort}</span>
      </div>

      {SHOW_TASK_PRIORITY ?
        <div className="flex items-center">
          <TaskPriorityChip
            priority={/** @type {'high'|'medium'|'low'} */ (row.priority)}
            className="origin-left scale-95"
          />
        </div>
      : null}

      <div className="flex items-center">
        <TaskStatusChip status={row.status} className="origin-left scale-95" />
      </div>

      <div className="flex items-center">
        {typeof row.estimateHours === "number" && Number.isFinite(row.estimateHours) ?
          <span className="inline-flex min-w-[2.5rem] items-center justify-center rounded-md border border-agency-brand-border bg-agency-brand-soft px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-agency-brand">
            {formatHoursCompactDa(row.estimateHours)}t
          </span>
        : <span className="text-[12px] text-fg-quiet">—</span>}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span
          className={cn(
            "text-[12px] tabular-nums text-fg",
            overdue && "font-semibold text-agency-bad",
            !overdue && daysLeft !== null && daysLeft <= 7 && daysLeft >= 0 && "text-agency-warn",
            taskIsDone(row.status) && "text-fg-muted",
          )}
        >
          {formatIsoDateDa(row.dueDate)}
        </span>
        {!taskIsDone(row.status) ?
          <span
            className={cn(
              "text-[10px] tabular-nums",
              overdue && "text-agency-bad",
              !overdue && daysLeft !== null && daysLeft <= 7 && daysLeft >= 0 && "text-agency-warn",
              !overdue && (daysLeft === null || daysLeft > 7) && "text-fg-quiet",
            )}
          >
            {overdue ?
              `${Math.abs(taskDaysUntilDue(row.dueDate, taskDueReferenceIso))} d overskredet`
            : daysLeft === 0 ?
              "I dag"
            : `Om ${daysLeft} d`}
          </span>
        : <span className="text-[10px] text-fg-quiet">Afsluttet</span>}
      </div>

      <PulseIconChevronRight className="justify-self-end text-fg-quiet" />
    </Link>
  );
}

/**
 * @param {{
 *   tasks: Array<{
 *     id: string;
 *     title: string;
 *     hint?: string;
 *     clientName: string;
 *     clientLogo: string;
 *     clientHue: number;
 *     assigneeId: string;
 *     assigneeIds?: string[];
 *     dept: string;
 *     status: string;
 *     priority: string;
 *     dueDate: string;
 *     estimateHours?: number | null;
 *   }>;
 *   departments: Array<{ id: string; name?: string; short?: string }>;
 *   team: Array<{ id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   taskDueReferenceIso: string;
 *   mineAssigneeKey: string;
 *   selectedAssignees: Set<string>;
 *   onSelectedAssigneesChange: (next: Set<string>) => void;
 *   onStatusChange?: (task: any, nextStatus: string) => void;
 *   periodLabel?: string;
 *   headingId?: string;
 *   toolbarTitle?: string;
 *   quickPreset?: string;
 *   onQuickPresetChange?: (preset: string) => void;
 * }} props
 */
export function TasksDirectory({
  tasks,
  departments,
  team,
  taskDueReferenceIso,
  mineAssigneeKey,
  selectedAssignees,
  onSelectedAssigneesChange,
  onStatusChange,
  periodLabel = "",
  headingId = "tasks-directory-heading",
  toolbarTitle = "Alle opgaver",
  quickPreset,
  onQuickPresetChange,
}) {
  const [q, setQ] = useState("");
  const [scopeFilter, setScopeFilter] = usePersistedState(
    "crm:tasks:scope:v2",
    /** @type {"all" | "open" | "overdue" | "done" | "high" | "watching"} */ ("all"),
    { validate: validateScope },
  );

  useEffect(() => {
    if (typeof quickPreset === "string" && quickPreset && quickPreset !== scopeFilter) {
      if (validateScope(quickPreset)) setScopeFilter(/** @type {any} */ (quickPreset));
    }
  }, [quickPreset]); // eslint-disable-line react-hooks/exhaustive-deps

  /** @param {typeof scopeFilter} next */
  function applyScope(next) {
    setScopeFilter(next);
    onQuickPresetChange?.(next);
  }
  const [sort, setSort] = usePersistedState("crm:tasks:sort:v1", "due", { validate: validateSort });
  const [density, setDensity] = usePersistedState("crm:tasks:density:v1", "list", { validate: validateDensity });
  const [filterRules, setFilterRules] = useState(
    /** @type {import('@/lib/crm/advanced-filter').FilterRule[]} */ ([]),
  );
  const [filtersHydrated, setFiltersHydrated] = useState(false);

  useEffect(() => {
    const last = loadLastFilterState(TASKS_FILTER_SCOPE);
    if (last) {
      setFilterRules(Array.isArray(last.rules) ? last.rules : []);
      if (typeof last.q === "string") setQ(last.q);
    }
    setFiltersHydrated(true);
  }, []);

  useEffect(() => {
    if (!filtersHydrated) return;
    saveLastFilterState(TASKS_FILTER_SCOPE, {
      rules: filterRules,
      quickFilter: scopeFilter,
      q,
    });
  }, [filtersHydrated, filterRules, scopeFilter, q]);

  const deptById = useMemo(() => {
    /** @type {Record<string, (typeof departments)[number]>} */
    const m = {};
    for (const d of departments) {
      m[d.id] = d;
    }
    return m;
  }, [departments]);

  const teamById = useMemo(() => {
    /** @type {Record<string, (typeof team)[number]>} */
    const m = {};
    for (const t of team) {
      m[t.id] = t;
    }
    return m;
  }, [team]);

  const hasUnassignedTasks = useMemo(
    () =>
      tasks.some((t) => {
        const ids =
          Array.isArray(t.assigneeIds) && t.assigneeIds.length ?
            t.assigneeIds
          : t.assigneeId?.trim() ?
            [t.assigneeId.trim()]
          : [];
        return ids.length === 0;
      }),
    [tasks],
  );

  const assigneeScopedTasks = useMemo(
    () => tasks.filter((t) => taskMatchesAssigneeFilter(t, selectedAssignees)),
    [tasks, selectedAssignees],
  );

  const openCount = useMemo(
    () => assigneeScopedTasks.filter((t) => !taskIsDone(t.status)).length,
    [assigneeScopedTasks],
  );
  const overdueCount = useMemo(
    () => assigneeScopedTasks.filter((t) => taskIsOverdue(t, taskDueReferenceIso)).length,
    [assigneeScopedTasks, taskDueReferenceIso],
  );

  const clientOptions = useMemo(() => {
    /** @type {Map<string, string>} */
    const m = new Map();
    for (const t of tasks) {
      const id = t.clientId || t.clientName;
      if (id && !m.has(String(id))) m.set(String(id), t.clientName || String(id));
    }
    return [...m.entries()].map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const filterFields = useMemo(
    () => taskDirectoryFilterFields(clientOptions, team),
    [clientOptions, team],
  );
  const taskAccessors = useMemo(
    () => taskDirectoryAccessors(taskDueReferenceIso),
    [taskDueReferenceIso],
  );

  const filtered = useMemo(() => {
    const mine = String(mineAssigneeKey ?? "").trim();
    let list = tasks.filter((t) => {
      const ql = q.trim().toLowerCase();
      if (
        ql &&
        !t.title.toLowerCase().includes(ql) &&
        !(t.hint?.toLowerCase().includes(ql)) &&
        !t.clientName.toLowerCase().includes(ql)
      ) {
        return false;
      }

      if (scopeFilter === "watching") {
        if (!mine || t.createdByMemberKey !== mine) return false;
        if (taskIsDone(t.status)) return false;
        const ids =
          Array.isArray(t.assigneeIds) && t.assigneeIds.length ?
            t.assigneeIds
          : t.assigneeId ?
            [t.assigneeId]
          : [];
        if (!ids.length || ids.includes(mine)) return false;
        return true;
      }

      if (!taskMatchesAssigneeFilter(t, selectedAssignees)) return false;
      if (scopeFilter === "open" && taskIsDone(t.status)) return false;
      if (scopeFilter === "overdue" && !taskIsOverdue(t, taskDueReferenceIso)) return false;
      if (scopeFilter === "done" && !taskIsDone(t.status)) return false;
      if (scopeFilter === "high" && (taskIsDone(t.status) || t.priority !== "high")) return false;
      return true;
    });

    list = applyFilterRules(list, filterRules, taskAccessors, filterFields);

    list.sort((a, b) => {
      if (sort === "due") {
        const ad = a.dueDate ? a.dueDate : "9999-12-31";
        const bd = b.dueDate ? b.dueDate : "9999-12-31";
        return ad.localeCompare(bd);
      }
      if (sort === "prio")
        return (
          taskPriorityRank(/** @type {'high'|'medium'|'low'} */ (a.priority)) -
          taskPriorityRank(/** @type {'high'|'medium'|'low'} */ (b.priority))
        );
      if (sort === "title") return a.title.localeCompare(b.title, "da");
      if (sort === "created") {
        const ac = typeof tCreated(a) === "string" ? tCreated(a) : "";
        const bc = typeof tCreated(b) === "string" ? tCreated(b) : "";
        return bc.localeCompare(ac);
      }
      return 0;
    });

    return list;
  }, [
    q,
    selectedAssignees,
    scopeFilter,
    sort,
    tasks,
    taskDueReferenceIso,
    filterRules,
    taskAccessors,
    filterFields,
    mineAssigneeKey,
  ]);

  /** @param {{ createdAt?: string }} t */
  function tCreated(t) {
    return typeof t.createdAt === "string" ? t.createdAt : "";
  }

  const groupedByStatus = useMemo(() => {
    /** @type {Map<string, typeof filtered>} */
    const buckets = new Map();
    for (const st of TASK_STATUS_SECTION_ORDER) {
      buckets.set(st, []);
    }
    for (const t of filtered) {
      const st =
        TASK_STATUS_SECTION_ORDER.includes(/** @type {(typeof TASK_STATUS_SECTION_ORDER)[number]} */ (t.status)) ?
          t.status
        : "todo";
      buckets.get(st)?.push(t);
    }
    return TASK_STATUS_SECTION_ORDER.map((status) => ({
      status,
      label: TASK_STATUS_SECTION_LABELS[status] ?? status,
      tasks: buckets.get(status) ?? [],
    })).filter((g) => g.tasks.length > 0);
  }, [filtered]);

  return (
    <section className="tally-panel overflow-hidden" aria-labelledby={headingId}>
      <div className="flex flex-col gap-3 border-b border-border px-3 py-3 md:flex-row md:flex-wrap md:items-center md:gap-2 md:px-4">
        <h3 id={headingId} className="font-sans text-sm font-semibold text-fg">
          {scopeFilter === "watching" ?
            "Følger · oprettet af mig"
          : scopeFilter === "done" ?
            "Historik · lukkede opgaver"
          : toolbarTitle}
        </h3>
        {periodLabel ?
          <span className="inline-flex h-[22px] items-center rounded-md border border-border bg-surface-muted px-2 text-[11px] font-medium capitalize text-fg-muted">
            {periodLabel}
          </span>
        : null}
        <span className="inline-flex h-[22px] items-center rounded-full border border-agency-brand-border bg-agency-brand-soft px-2 text-[11px] font-medium tabular-nums text-agency-brand">
          {filtered.length} af {tasks.length}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-2 md:ml-auto md:flex-row md:items-center md:justify-end">
          <label className="relative flex min-w-0 max-w-[220px] flex-1 md:max-w-[280px]">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-quiet">
              <PulseIconSearch size={14} />
            </span>
            <input
              type="search"
              placeholder="Søg opgave eller kunde…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={cn(
                "h-8 w-full rounded-md border border-border bg-surface-muted py-1 pl-9 pr-3",
                "font-sans text-[13px] text-fg placeholder:text-fg-quiet",
                "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
              )}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <TasksAssigneeFilter
              team={team}
              mineAssigneeKey={mineAssigneeKey}
              selected={selectedAssignees}
              onChange={onSelectedAssigneesChange}
              hasUnassignedTasks={hasUnassignedTasks}
            />

            <PulseSegmentedControl
              size="sm"
              active={
                scopeFilter === "high" || scopeFilter === "watching" || scopeFilter === "done" ?
                  "all"
                : scopeFilter
              }
              onChange={(id) => applyScope(/** @type {"all" | "open" | "overdue"} */ (id))}
              tabs={[
                { id: "all", label: "Alle status" },
                { id: "open", label: "Åbne", count: openCount },
                { id: "overdue", label: "Overskredet", count: overdueCount },
              ]}
            />

            <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface-muted px-2 font-sans text-[12px] text-fg-muted">
              <span className="sr-only">Sorter</span>
              <select
                value={sort}
                onChange={(e) => setSort(/** @type {any} */ (e.target.value))}
                className="bg-transparent font-sans text-[12px] text-fg outline-none"
              >
                <option value="due">Deadline</option>
                {SHOW_TASK_PRIORITY ? <option value="prio">Prioritet</option> : null}
                <option value="title">Titel</option>
                <option value="created">Oprettet</option>
              </select>
            </label>
          </div>

          <PulseSegmentedControl
            size="sm"
            active={density}
            onChange={setDensity}
            tabs={[
              { id: "list", label: "", icon: () => <PulseIconList size={12} /> },
              { id: "cards", label: "", icon: () => <PulseIconGrid size={12} /> },
            ]}
          />
        </div>

        <div className="w-full basis-full">
          <AdvancedFilterBar
            scope={TASKS_FILTER_SCOPE}
            fields={filterFields}
            rules={filterRules}
            onRulesChange={setFilterRules}
            builtinPresets={TASK_DIRECTORY_BUILTIN_PRESETS}
          />
        </div>
      </div>

      {density === "cards" ?
        <TasksKanban
          tasks={filtered}
          departments={departments}
          team={team}
          taskDueReferenceIso={taskDueReferenceIso}
          onStatusChange={onStatusChange}
        />
      : <div className="overflow-x-auto">
          <div className="min-w-[1080px]">
            <div
              className={cn(
                "grid gap-3 border-b border-border bg-surface-muted/90 px-3 py-2",
                "text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft md:px-4",
                GRID,
              )}
            >
              <button
                type="button"
                className="text-left font-[inherit] text-[inherit] hover:text-fg"
                onClick={() => setSort("title")}
              >
                Opgave {sort === "title" ? <PulseIconChevronDown className="inline opacity-70" /> : null}
              </button>
              <span>Kunde</span>
              <span>Ansvarlig</span>
              <span className="hidden sm:inline" />
              {SHOW_TASK_PRIORITY ?
                <button
                  type="button"
                  className="text-left font-[inherit] text-[inherit] hover:text-fg"
                  onClick={() => setSort("prio")}
                >
                  Prio {sort === "prio" ? <PulseIconChevronDown className="inline opacity-70" /> : null}
                </button>
              : null}
              <span>Status</span>
              <span className="text-agency-brand">Est.</span>
              <button
                type="button"
                className="text-left font-[inherit] text-[inherit] hover:text-fg"
                onClick={() => setSort("due")}
              >
                Deadline {sort === "due" ? <PulseIconChevronDown className="inline opacity-70" /> : null}
              </button>
              <span />
            </div>

            {groupedByStatus.map((group) => (
              <div key={group.status}>
                <div
                  className={cn(
                    "flex items-center gap-2 border-b border-border bg-surface-muted/60 px-3 py-2 md:px-4",
                    group.status === "done" && "opacity-90",
                  )}
                >
                  <TaskStatusChip status={group.status} className="scale-95" />
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] tabular-nums text-fg-quiet">
                    {group.tasks.length}
                  </span>
                </div>
                {group.tasks.map((row, i) => (
                  <TaskTableRow
                    key={row.id}
                    row={row}
                    teamById={teamById}
                    deptById={deptById}
                    taskDueReferenceIso={taskDueReferenceIso}
                    showBorder={i < group.tasks.length - 1}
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

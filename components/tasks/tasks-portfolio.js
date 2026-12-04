"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CrmDialog } from "@/components/crm/crm-dialog";
import { TasksCreateForm } from "@/components/tasks/tasks-create-form";
import { TasksDirectory } from "@/components/tasks/tasks-directory";
import {
  defaultTasksAssigneeSelection,
  formatTasksAssigneeFilterLabel,
  taskMatchesAssigneeFilter,
} from "@/components/tasks/tasks-assignee-filter";
import { TasksPageHeader } from "@/components/tasks/tasks-page-header";
import { TasksSummaryStrip } from "@/components/tasks/tasks-summary-strip";
import { useDataSource } from "@/components/crm/use-data-source";
import { getTasksDemoBundle } from "@/lib/crm/tasks-demo-bundle";
import { computeTasksSummary } from "@/lib/crm/task-utils";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { usePersistedState } from "@/lib/use-persisted-state";
import { taskStatusPatch } from "@/lib/crm/task-edit-utils";
import { useReportPeriodState } from "@/lib/crm/use-report-period-state";
import { taskHref } from "@/config/routes";
import { cn } from "@/lib/utils";

/** @typedef {ReturnType<typeof getTasksDemoBundle>} TasksPortfolioBundle */

/** @param {unknown} v */
function validateAssignees(v) {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? /** @type {string[]} */ (v) : null;
}

export function TasksPortfolio() {
  const dataSource = useDataSource();
  const router = useRouter();
  // Month selection is shared app-wide (see REPORT_PERIOD_STORAGE_KEY).
  const { selection, setSelection, primaryPeriod, queryParams, subtitle } = useReportPeriodState();
  const [bundle, setBundle] = useState(/** @type {TasksPortfolioBundle | null} */ (null));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [showCreate, setShowCreate] = useState(false);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState(/** @type {string | null} */ (null));
  const [defaultAssignees, setSelectedAssignees] = useState(/** @type {Set<string>} */ (new Set()));
  const [persistedAssignees, setPersistedAssignees] = usePersistedState(
    "crm:tasks:assignees:v1",
    /** @type {string[] | null} */ (null),
    { validate: validateAssignees },
  );
  const selectedAssignees = useMemo(
    () => (persistedAssignees ? new Set(persistedAssignees) : defaultAssignees),
    [persistedAssignees, defaultAssignees],
  );
  const handleAssigneesChange = useCallback(
    (/** @type {Set<string>} */ next) => setPersistedAssignees([...next]),
    [setPersistedAssignees],
  );
  const [moveError, setMoveError] = useState(/** @type {string | null} */ (null));
  const hasLoadedRef = useRef(false);
  const loadSeqRef = useRef(0);
  const assigneeFilterInitializedRef = useRef(false);

  const openCreateModal = useCallback(() => {
    setCreateFormKey((n) => n + 1);
    setShowCreate(true);
    setCreateError(null);
  }, []);

  const closeCreateModal = useCallback(() => {
    setShowCreate(false);
    setCreateError(null);
  }, []);

  const load = useCallback(async () => {
    const reqId = ++loadSeqRef.current;
    const isInitial = !hasLoadedRef.current;
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      if (dataSource === "demo") {
        const nextBundle = getTasksDemoBundle({ ...primaryPeriod, periods: selection.months });
        setBundle(nextBundle);
        if (!assigneeFilterInitializedRef.current) {
          setSelectedAssignees(
            defaultTasksAssigneeSelection(nextBundle.mineAssigneeKey ?? "", nextBundle.team),
          );
          assigneeFilterInitializedRef.current = true;
        }
        hasLoadedRef.current = true;
      } else {
        const qs = databaseApiQuery(queryParams);
        const res = await fetch(`/api/tasks?${qs}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Kunne ikke hente opgaver");
        if (reqId !== loadSeqRef.current) return;
        setBundle(data);
        if (!assigneeFilterInitializedRef.current) {
          setSelectedAssignees(
            defaultTasksAssigneeSelection(data.mineAssigneeKey ?? "", data.team ?? []),
          );
          assigneeFilterInitializedRef.current = true;
        }
        hasLoadedRef.current = true;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
      if (isInitial) setBundle(null);
    } finally {
      if (reqId === loadSeqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [dataSource, primaryPeriod, queryParams, selection.months]);

  useEffect(() => {
    hasLoadedRef.current = false;
    assigneeFilterInitializedRef.current = false;
  }, [dataSource]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const hasUnassignedTasks = useMemo(() => {
    if (!bundle) return false;
    return bundle.tasks.some((t) => {
      const ids =
        Array.isArray(t.assigneeIds) && t.assigneeIds.length ?
          t.assigneeIds
        : t.assigneeId?.trim() ?
          [t.assigneeId.trim()]
        : [];
      return ids.length === 0;
    });
  }, [bundle]);

  const assigneeFilteredTasks = useMemo(() => {
    if (!bundle) return [];
    return bundle.tasks.filter((t) => taskMatchesAssigneeFilter(t, selectedAssignees));
  }, [bundle, selectedAssignees]);

  const [quickPreset, setQuickPreset] = useState(/** @type {string} */ ("all"));

  const filteredSummary = useMemo(() => {
    if (!bundle) return null;
    const scoped = computeTasksSummary(
      assigneeFilteredTasks,
      bundle.taskDueReferenceIso,
      bundle.mineAssigneeKey ?? "",
    );
    // Watcher-tal skal tælles på tværs af ansvarlig-filter (opgaver tildelt andre).
    const all = computeTasksSummary(
      bundle.tasks,
      bundle.taskDueReferenceIso,
      bundle.mineAssigneeKey ?? "",
    );
    return {
      ...scoped,
      watchingCount: all.watchingCount,
      createdByMeCount: all.createdByMeCount,
    };
  }, [assigneeFilteredTasks, bundle]);

  const assigneeFilterLabel = useMemo(() => {
    if (!bundle) return null;
    return formatTasksAssigneeFilterLabel(
      selectedAssignees,
      bundle.team,
      bundle.mineAssigneeKey ?? "",
      hasUnassignedTasks,
    );
  }, [bundle, hasUnassignedTasks, selectedAssignees]);

  const mineLabel =
    bundle && bundle.tasks && bundle.team ?
      bundle.team.find((m) => m.id === bundle.mineAssigneeKey)?.name ??
      (bundle.mineAssigneeKey ? bundle.mineAssigneeKey : "")
    : "";

  const handleCreateSubmit = useCallback(
    async (body) => {
      if (dataSource !== "database") return;
      setCreateSubmitting(true);
      setCreateError(null);
      try {
        const qs = databaseApiQuery();
        const res = await fetch(`/api/tasks?${qs}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Kunne ikke oprette");
        closeCreateModal();
        await load();
        window.dispatchEvent(new Event("crm-notifications-changed"));
        if (typeof data?.wire?.id === "string" && data.wire.id) {
          router.push(taskHref(data.wire));
        }
      } catch (e) {
        setCreateError(e instanceof Error ? e.message : "Fejl");
      } finally {
        setCreateSubmitting(false);
      }
    },
    [closeCreateModal, dataSource, load, router],
  );

  /** Drag-and-drop / select status change: optimistic, rolled back on failure. */
  const handleStatusChange = useCallback(
    async (task, nextStatus) => {
      const prevStatus = task.status;
      setMoveError(null);
      /** @param {string} status */
      const apply = (status) =>
        setBundle((b) =>
          b ? { ...b, tasks: b.tasks.map((t) => (t.id === task.id ? { ...t, status } : t)) } : b,
        );
      apply(nextStatus);
      if (dataSource !== "database") return;
      try {
        const qs = databaseApiQuery();
        const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}?${qs}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskStatusPatch(nextStatus)),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error ?? "Kunne ikke opdatere status");
        void load();
      } catch (e) {
        apply(prevStatus);
        setMoveError(e instanceof Error ? e.message : "Kunne ikke opdatere status");
      }
    },
    [dataSource, load],
  );

  if (loading && !bundle) {
    return (
      <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
        <TasksPageHeader
          selection={selection}
          onSelectionChange={setSelection}
          subtitle={subtitle}
          loading
          summary={null}
          mineLabel={null}
          onOpenCreate={undefined}
          createModalOpen={false}
          dataSource={dataSource}
        />
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-8 w-28 animate-pulse rounded-lg bg-skeleton" />
          ))}
        </div>
        <div className="h-[420px] animate-pulse rounded-2xl bg-skeleton" />
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
        <TasksPageHeader
          selection={selection}
          onSelectionChange={setSelection}
          subtitle={subtitle}
          summary={null}
          mineLabel={null}
          dataSource={dataSource}
        />
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-4 py-3 font-sans text-[13px] text-agency-bad">
          {error ?? "Ingen data"}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
      <TasksPageHeader
        selection={selection}
        onSelectionChange={setSelection}
        subtitle={subtitle}
        refreshing={refreshing}
        summary={filteredSummary}
        assigneeFilterLabel={assigneeFilterLabel}
        mineLabel={mineLabel || bundle.mineAssigneeKey || null}
        onOpenCreate={dataSource === "database" ? openCreateModal : undefined}
        createModalOpen={showCreate}
        dataSource={dataSource}
        taskDueReferenceIso={bundle.taskDueReferenceIso}
        periodLabel={bundle.period.label}
      />

      <CrmDialog
        open={showCreate && dataSource === "database"}
        onClose={closeCreateModal}
        ariaLabel="Ny opgave"
        maxWidthClass="w-[min(100vw-1.5rem,640px)]"
      >
        <div className="flex max-h-[min(92vh,920px)] flex-col">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4 md:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
                Ny registrering
              </p>
              <h2 className="font-sans text-[17px] font-semibold leading-snug text-fg md:text-[18px]">Ny opgave</h2>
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
              departments={bundle.departments}
              team={bundle.team}
              clientsPicklist={bundle.clientsPicklist}
              clientDeptAssigneesBySlug={bundle.clientDeptAssigneesBySlug ?? {}}
              taskTemplatesForCreate={bundle.taskTemplatesForCreate ?? []}
              mineAssigneeKey={bundle.mineAssigneeKey ?? ""}
              submitting={createSubmitting}
              error={createError}
              onSubmit={handleCreateSubmit}
              onCancel={closeCreateModal}
              variant="modal"
            />
          </div>
        </div>
      </CrmDialog>

      <div className={cn("flex flex-col gap-[length:var(--ds-studio-stack)] transition-opacity", refreshing && "opacity-65")}>
        <TasksSummaryStrip
          summary={filteredSummary ?? bundle.summary}
          activePreset={quickPreset}
          onPreset={setQuickPreset}
        />

        <TasksDirectory
          tasks={bundle.tasks}
          departments={bundle.departments}
          team={bundle.team}
          taskDueReferenceIso={bundle.taskDueReferenceIso}
          mineAssigneeKey={bundle.mineAssigneeKey}
          selectedAssignees={selectedAssignees}
          onSelectedAssigneesChange={handleAssigneesChange}
          periodLabel={subtitle}
          onStatusChange={handleStatusChange}
          quickPreset={quickPreset}
          onQuickPresetChange={setQuickPreset}
        />
        {moveError ?
          <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-4 py-3 font-sans text-[13px] text-agency-bad">
            {moveError}
          </p>
        : null}

      </div>
    </div>
  );
}

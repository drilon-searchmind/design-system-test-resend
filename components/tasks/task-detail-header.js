"use client";

import { StickyPageHeader } from "@/components/crm/sticky-page-header";
import Link from "next/link";

import { TaskDetailInlineTitle } from "@/components/tasks/task-detail-inline-fields";
import { TaskSubtaskBadge } from "@/components/tasks/task-subtask-badge";
import { PulseIconDownload } from "@/components/pulse/pulse-icons";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/**
 * @param {{
 *   task: {
 *     id: string;
 *     title: string;
 *     status: 'todo' | 'doing' | 'review' | 'done' | 'blocked' | 'cancelled';
 *     priority: 'high' | 'medium' | 'low';
 *     dept: string;
 *     clientId?: string;
 *     clientName: string;
 *     clientLogo: string;
 *     clientHue: number;
 *     isSubTask?: boolean;
 *     parentTaskId?: string;
 *     parentTaskTitle?: string;
 *   };
 *   deptLabel: string;
 *   subtitle?: string;
 *   trailing?: import('react').ReactNode;
 *   showExport?: boolean;
 *   embedded?: boolean;
 *   onClose?: () => void;
 *   onTitleSave?: (next: string) => Promise<boolean>;
 *   titleStatus?: import('@/components/tasks/use-task-field-save').TaskFieldStatus | null;
 * }} props
 */
export function TaskDetailHeader({
  task,
  deptLabel,
  subtitle = "",
  trailing,
  showExport = true,
  embedded = false,
  onClose,
  onTitleSave,
  titleStatus = null,
}) {
  const isSubTask = task.isSubTask === true && Boolean(String(task.parentTaskId ?? "").trim());
  const subtitleTrimmed = subtitle.trim();
  const clientSlug = String(task.clientId ?? "").trim();
  const clientHref = clientSlug
    ? `${routes.clients}/${encodeURIComponent(clientSlug)}?tab=overblik`
    : "";

  return (
    <>
      {embedded ?
        <nav aria-label="Kontekst" className="font-sans text-[13px] text-fg-muted">
          <span>Min kalender</span>
          <span className="mx-2 text-fg-quiet">/</span>
          <span className="truncate text-fg">{task.title}</span>
        </nav>
      : <nav aria-label="Brødkrummer" className="font-sans text-[13px] text-fg-muted">
          <Link
            href={routes.tasks}
            className="text-fg-muted transition-colors hover:text-agency-brand hover:underline"
          >
            Opgaver
          </Link>
          <span className="mx-2 text-fg-quiet">/</span>
          <span className="truncate text-fg">{task.title}</span>
        </nav>
      }

      <StickyPageHeader className="flex flex-col gap-4 border-b border-border/70 pb-6 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span
            className={cn(
              "flex size-14 shrink-0 items-center justify-center rounded-xl border border-border",
              "text-sm font-semibold text-white md:size-[60px] md:text-[15px]",
            )}
            style={{
              background: `linear-gradient(135deg, oklch(62% 0.15 ${task.clientHue}), oklch(52% 0.18 ${task.clientHue + 28}))`,
            }}
          >
            {task.clientLogo}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
                {isSubTask ? "Delopgave" : "Opgave"} · {deptLabel}
              </p>
              {isSubTask ? <TaskSubtaskBadge compact /> : null}
            </div>
            <TaskDetailInlineTitle
              title={task.title}
              readOnly={!onTitleSave}
              status={titleStatus}
              onSave={onTitleSave}
            />
            <p className="mt-1 max-w-prose font-sans text-[13px] leading-snug text-fg-muted">
              {clientHref && task.clientName ?
                <Link
                  href={clientHref}
                  className="text-fg-muted transition-colors hover:text-agency-brand hover:underline"
                >
                  {task.clientName}
                </Link>
              : (task.clientName || null)}
              {subtitleTrimmed ?
                <>
                  <br />
                  {subtitleTrimmed}
                </>
              : null}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2 md:mt-1">
          {trailing ?? null}
          {showExport ?
            <button
              type="button"
              className="inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-surface-muted px-3 font-sans text-[11px] font-medium text-fg-muted transition-colors hover:border-agency-brand-border hover:bg-agency-brand-soft hover:text-agency-brand"
            >
              <PulseIconDownload size={12} /> Eksport
            </button>
          : null}
        </div>
      </StickyPageHeader>
    </>
  );
}

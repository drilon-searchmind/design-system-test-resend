"use client";

import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";
import { cn } from "@/lib/utils";

/**
 * Kompakte prædefinerede filtre (erstatter store KPI-kort).
 * @param {{
 *   summary: {
 *     total: number;
 *     openCount: number;
 *     overdueCount: number;
 *     highOpen: number;
 *     watchingCount?: number;
 *     doneCount?: number;
 *   };
 *   activePreset?: string | null;
 *   onPreset?: (preset: string) => void;
 * }} props
 */
export function TasksSummaryStrip({ summary, activePreset = null, onPreset }) {
  /** @type {Array<{ id: string; label: string; value: number; tone: string; hint: string }>} */
  const chips = [
    {
      id: "all",
      label: "Alle",
      value: summary.total,
      tone: "brand",
      hint: "Vis alle opgaver i perioden",
    },
    {
      id: "open",
      label: "Åbne",
      value: summary.openCount,
      tone: "ok",
      hint: "Kun åbne opgaver",
    },
    {
      id: "overdue",
      label: "Overskredet",
      value: summary.overdueCount,
      tone: summary.overdueCount > 0 ? "bad" : "ok",
      hint: "Opgaver med overskredet deadline",
    },
    ...(SHOW_TASK_PRIORITY ?
      [
        {
          id: "high",
          label: "Høj prio",
          value: summary.highOpen,
          tone: summary.highOpen > 0 ? "warn" : "ok",
          hint: "Åbne med høj prioritet",
        },
      ]
    : []),
    {
      id: "watching",
      label: "Følger (oprettet af mig)",
      value: summary.watchingCount ?? 0,
      tone: "brand",
      hint: "Opgaver du har oprettet og tildelt andre",
    },
    {
      id: "done",
      label: "Historik (lukkede)",
      value: summary.doneCount ?? 0,
      tone: "ok",
      hint: "Færdige og afbrudte i perioden",
    },
  ];

  const toneClass = {
    brand: "border-agency-brand-border bg-agency-brand-soft text-agency-brand",
    ok: "border-agency-ok-border bg-agency-ok-soft text-agency-ok",
    warn: "border-agency-warn-border bg-agency-warn-soft text-agency-warn",
    bad: "border-agency-bad-border bg-agency-bad-soft text-agency-bad",
  };

  return (
    <section aria-label="Hurtigfiltre" className="flex flex-wrap gap-2">
      {chips.map((chip) => {
        const active = activePreset === chip.id;
        const interactive = typeof onPreset === "function";
        const className = cn(
          "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-sans text-[12px] transition-colors",
          toneClass[chip.tone] ?? toneClass.brand,
          active && "ring-2 ring-agency-brand/50",
          interactive && "cursor-pointer hover:opacity-90",
        );
        if (!interactive) {
          return (
            <span key={chip.id} title={chip.hint} className={className}>
              <span className="font-medium">{chip.label}</span>
              <span className="tabular-nums font-semibold">{chip.value}</span>
            </span>
          );
        }
        return (
          <button
            key={chip.id}
            type="button"
            title={chip.hint}
            aria-pressed={active}
            onClick={() => onPreset(chip.id)}
            className={className}
          >
            <span className="font-medium">{chip.label}</span>
            <span className="tabular-nums font-semibold">{chip.value}</span>
          </button>
        );
      })}
    </section>
  );
}

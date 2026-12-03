"use client";

import { CrmHoverPopover } from "@/components/crm/crm-hover-popover";
import { cn } from "@/lib/utils";

/**
 * Hover that explains a calculated metric (inputs + formula), Apex-style.
 *
 * @param {{
 *   title: string;
 *   formula: string;
 *   rows: Array<{ label: string; value: string }>;
 *   result?: { label: string; value: string };
 *   note?: string;
 *   children: import('react').ReactNode;
 *   className?: string;
 *   align?: 'start' | 'center';
 *   block?: boolean;
 * }} props
 */
export function CalcExplainPopover({
  title,
  formula,
  rows,
  result,
  note,
  children,
  className,
  align = "start",
  block = false,
}) {
  const fillCard =
    block ||
    (typeof className === "string" &&
      (className.includes("h-full") || className.includes("w-full")));

  return (
    <CrmHoverPopover
      title={title}
      align={align}
      block={fillCard}
      prefer="below"
      className={className}
      content={
        <div className="space-y-2 font-sans text-[12px] text-fg-muted">
          <p className="rounded-md bg-surface-muted px-2 py-1.5 font-mono text-[11px] tabular-nums text-fg">
            {formula}
          </p>
          <dl className="space-y-1">
            {rows.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-3">
                <dt className="text-fg-quiet">{row.label}</dt>
                <dd className="tabular-nums text-fg">{row.value}</dd>
              </div>
            ))}
          </dl>
          {result ?
            <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2 font-medium text-fg">
              <span>{result.label}</span>
              <span className="tabular-nums">{result.value}</span>
            </div>
          : null}
          {note ? <p className="text-[11px] text-fg-quiet">{note}</p> : null}
        </div>
      }
    >
      {fillCard ?
        children
      : <span
          className={cn(
            "decoration-dotted underline-offset-2 hover:underline",
            "inline-flex min-w-0 max-w-full",
          )}
        >
          {children}
        </span>
      }
    </CrmHoverPopover>
  );
}

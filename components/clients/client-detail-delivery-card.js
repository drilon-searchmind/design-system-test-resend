"use client";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { PulseUtilBar } from "@/components/pulse/pulse-util-bar";
import {
  resolveClientMargin,
  sumTaskEstimateHours,
} from "@/lib/crm/margin-calc";
import { formatCurrencyCompact, formatPercent, formatHoursCompactDa } from "@/lib/crm/format-da";
import { cn } from "@/lib/utils";

/**
 * Budget (MRR), estimat (alle månedens opgaver), brugt tid, margin-slider.
 * @param {{
 *   client: import('@/lib/crm/static-data').CLIENTS[number];
 *   tasks?: Array<{ status: string; estimateHours?: number | null }>;
 *   periodLabel?: string;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailDeliveryCard({ client, tasks = [], periodLabel }) {
  const retainer = client.retainer ?? 0;
  const currency = client.currency ?? "DKK";
  const spent = client.hoursThisMonth ?? 0;
  const estimated = sumTaskEstimateHours(tasks);
  const calc = resolveClientMargin(client);
  const budgetHours = calc.budgetHours ?? 0;
  const util = calc.budgetUsedPct ?? 0;
  const utilTone = util > 1 ? "text-agency-bad" : util > 0.9 ? "text-agency-warn" : "text-agency-ok";
  const margin = calc.margin;
  const marginTone =
    margin == null ? "text-fg-quiet"
    : margin < 0 ? "text-agency-bad"
    : margin < 0.15 ? "text-agency-warn"
    : "text-agency-ok";

  return (
    <div className="tally-panel p-4 md:p-[var(--ds-studio-pad-main)]">
      <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
        Budget & tid{periodLabel ? ` · ${periodLabel}` : ""}
      </h2>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Budget</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-fg">
            {retainer > 0 ? formatCurrencyCompact(retainer, currency) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Estimeret</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-fg">
            {formatHoursCompactDa(estimated)} t
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Brugt</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-fg">
            {formatHoursCompactDa(spent)} t
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Margin</dt>
          <dd className={cn("mt-1 text-xl font-semibold tabular-nums tracking-tight", marginTone)}>
            <CalcExplainPopover
              title="Margin (md)"
              formula="(retainer − timer × timepris) / retainer"
              rows={[
                { label: "Retainer", value: formatCurrencyCompact(calc.retainer, currency) },
                { label: "Timer", value: `${formatHoursCompactDa(calc.hours)} t` },
                { label: "Timepris", value: `${calc.hourlyRate.toLocaleString("da-DK")} kr/t` },
                { label: "Tidsomkostning", value: formatCurrencyCompact(calc.timeCost, currency) },
              ]}
              result={{
                label: "Margin",
                value: margin == null ? "—" : formatPercent(margin),
              }}
            >
              {margin == null ? "—" : formatPercent(margin)}
            </CalcExplainPopover>
          </dd>
        </div>
      </dl>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] text-fg-muted">
            Tidsbudget
            {budgetHours > 0 ? ` (${formatHoursCompactDa(budgetHours)} t)` : ""}
          </p>
          <p className={cn("text-[15px] font-semibold tabular-nums", budgetHours > 0 ? utilTone : "text-fg-quiet")}>
            {budgetHours > 0 ? formatPercent(util) : "—"}
          </p>
        </div>
        <PulseUtilBar hours={spent} budget={budgetHours} className="mt-1.5" />
        {budgetHours > 0 ?
          <p className="mt-1.5 text-[11px] tabular-nums text-fg-quiet">
            {spent <= budgetHours ?
              `${formatHoursCompactDa(budgetHours - spent)} t tilbage`
            : `${formatHoursCompactDa(spent - budgetHours)} t over`}
          </p>
        : null}
      </div>
    </div>
  );
}

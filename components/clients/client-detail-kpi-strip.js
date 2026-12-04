"use client";

import Link from "next/link";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { KpiTrendHover } from "@/components/crm/kpi-trend-hover";
import { PulseKpiCard } from "@/components/pulse/pulse-kpi-card";
import { routes } from "@/config/routes";
import {
  DEFAULT_HOURLY_COST_DKK,
  resolveClientMargin,
} from "@/lib/crm/margin-calc";
import { formatCurrencyCompact, formatPercent, formatHoursCompactDa } from "@/lib/crm/format-da";

/**
 * @typedef {{
 *   hours?: import('@/components/crm/kpi-trend-hover').KpiTrendPoint[];
 *   nps?: import('@/components/crm/kpi-trend-hover').KpiTrendPoint[];
 *   tasksCreated?: import('@/components/crm/kpi-trend-hover').KpiTrendPoint[];
 *   mrr?: import('@/components/crm/kpi-trend-hover').KpiTrendPoint[];
 * }} ClientKpiTrends
 */

/**
 * @param {{
 *   client: import('@/lib/crm/static-data').CLIENTS[number] & {
 *     hoursByDept?: Record<string, number>;
 *     hourlyRate?: number;
 *   };
 *   timerLabel?: string;
 *   openTaskCount?: number;
 *   trends?: ClientKpiTrends | null;
 *   canEditRetainer?: boolean;
 *   onClientChanged?: () => void;
 * }} props
 */
export function ClientDetailKpiStrip({
  client,
  timerLabel = "Tid brugt",
  openTaskCount = 0,
  trends,
}) {
  const calc = resolveClientMargin(client);
  const margin = calc.margin ?? 0;
  const marginTone = margin < 0 ? "bad" : margin < 0.15 ? "warn" : "ok";
  const rate = calc.hourlyRate || DEFAULT_HOURLY_COST_DKK;

  const lastNps =
    client.npsHistory?.length > 0
      ? client.npsHistory[client.npsHistory.length - 1]?.score
      : null;
  const npsTone =
    lastNps == null ? "brand" : lastNps >= 60 ? "ok" : lastNps >= 40 ? "warn" : "bad";

  const currency = client.currency ?? "DKK";
  const oneOff = client.oneOffWebAmount ?? 0;
  const formatMrr = (/** @type {number} */ v) => formatCurrencyCompact(v, currency);
  const formatHours = (/** @type {number} */ v) => `${formatHoursCompactDa(v)} t`;

  return (
    <section className="grid items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <KpiTrendHover title="MRR" points={trends?.mrr} format={formatMrr} className="h-full min-w-0">
        <PulseKpiCard
          label="Retainer"
          value={`${formatCurrencyCompact(client.retainer, currency)} / md`}
          tone="brand"
          className="h-full w-full"
        />
      </KpiTrendHover>

      <KpiTrendHover title={timerLabel} points={trends?.hours} format={formatHours} className="h-full min-w-0">
        <Link href={routes.time} className="block h-full w-full">
          <PulseKpiCard
            label={timerLabel}
            value={formatHours(client.hoursThisMonth)}
            tone="brand"
            className="h-full w-full"
          />
        </Link>
      </KpiTrendHover>

      <CalcExplainPopover
        block
        title="Margin (md)"
        formula="(retainer − timer × timepris) / retainer"
        rows={[
          { label: "Retainer", value: formatCurrencyCompact(calc.retainer, currency) },
          { label: "Timer", value: formatHours(calc.hours) },
          { label: "Timepris", value: `${rate.toLocaleString("da-DK")} kr/t` },
          { label: "Tidsomkostning", value: formatCurrencyCompact(calc.timeCost, currency) },
        ]}
        result={{ label: "Margin", value: formatPercent(margin) }}
        className="h-full w-full min-w-0"
      >
        <PulseKpiCard label="Margin (md)" value={formatPercent(margin)} tone={marginTone} className="h-full w-full" />
      </CalcExplainPopover>

      <PulseKpiCard
        label="Engangs (md)"
        value={oneOff > 0 ? formatCurrencyCompact(oneOff, currency) : "—"}
        tone="brand"
        className="h-full w-full min-w-0"
      />

      <KpiTrendHover title="NPS" points={trends?.nps} className="h-full min-w-0">
        <PulseKpiCard
          label="Seneste NPS"
          value={lastNps != null ? String(lastNps) : "—"}
          tone={npsTone}
          className="h-full w-full"
        />
      </KpiTrendHover>
      <span className="sr-only">{openTaskCount} åbne opgaver</span>
    </section>
  );
}

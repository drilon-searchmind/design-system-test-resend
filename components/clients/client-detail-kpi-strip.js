"use client";

import Link from "next/link";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { KpiTrendHover } from "@/components/crm/kpi-trend-hover";
import { PulseKpiCard } from "@/components/pulse/pulse-kpi-card";
import { routes } from "@/config/routes";
import { DEPARTMENTS } from "@/lib/crm/static-data";
import {
  DEFAULT_HOURLY_COST_DKK,
  resolveClientMargin,
} from "@/lib/crm/margin-calc";
import { formatCurrency, formatCurrencyCompact, formatPercent, formatHoursCompactDa } from "@/lib/crm/format-da";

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
  const oneOffMonth = client.oneOffWebMonth ?? null;
  const formatMrr = (/** @type {number} */ v) => formatCurrencyCompact(v, currency);
  const formatHours = (/** @type {number} */ v) => `${formatHoursCompactDa(v)} t`;

  const deptLabel = Object.fromEntries(
    DEPARTMENTS.map((d) => [d.id, d.short ?? d.name]),
  );
  const hoursByDept = client.hoursByDept && typeof client.hoursByDept === "object" ? client.hoursByDept : {};
  const deptRows = Object.entries(hoursByDept)
    .filter(([, h]) => typeof h === "number" && h > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, h]) => ({
      label: deptLabel[id] ?? (id === "andet" ? "Uden afdeling" : id),
      value: formatHours(h),
    }));

  const budgetNote =
    calc.budgetHours != null ?
      `Tidsbudget (MRR ÷ ${rate.toLocaleString("da-DK")} kr/t): ${formatHours(calc.budgetHours)}. Margin starter konceptuelt på 100 % ved månedens start og falder med registreret tid.`
    : "Margin starter konceptuelt på 100 % ved månedens start og falder med registreret tid.";

  return (
    <section className="grid items-stretch gap-[length:var(--ds-studio-stack)] sm:grid-cols-2 xl:grid-cols-5">
      <KpiTrendHover title="MRR" points={trends?.mrr} format={formatMrr} className="h-full min-w-0">
        <CalcExplainPopover
          block
          title="Retainer (MRR)"
          formula="fast retainer + signerede kontrakter"
          rows={[
            {
              label: "Fast retainer",
              value: formatCurrency(client.retainerBase ?? client.retainer ?? 0, currency),
            },
            {
              label: "Fra kontrakter",
              value: formatCurrency(client.retainerFromContracts ?? 0, currency),
            },
          ]}
          result={{
            label: "Samlet MRR",
            value: `${formatCurrencyCompact(client.retainer, currency)} / md`,
          }}
          note="Ændres via «Kontraktændring» — ikke frie beløbsfelter."
          className="h-full w-full"
        >
          <PulseKpiCard
            label="Retainer"
            value={`${formatCurrencyCompact(client.retainer, currency)} / md`}
            tone="brand"
            className="h-full w-full"
          />
        </CalcExplainPopover>
      </KpiTrendHover>

      <KpiTrendHover title={timerLabel} points={trends?.hours} format={formatHours} className="h-full min-w-0">
        <CalcExplainPopover
          block
          title={timerLabel}
          formula="Σ time entries (perioden) pr. ydelse"
          rows={[
            { label: "I alt", value: formatHours(client.hoursThisMonth) },
            ...deptRows,
          ]}
          result={{ label: timerLabel, value: formatHours(client.hoursThisMonth) }}
          note={
            deptRows.length ?
              "Hover viser fordeling pr. afdeling/ydelse. Klik for tidsregistrering."
            : "Ingen afdelings-tag på registreringer endnu. Klik for tidsregistrering."
          }
          className="h-full w-full"
        >
          <Link href={routes.time} className="block h-full w-full">
            <PulseKpiCard label={timerLabel} value={formatHours(client.hoursThisMonth)} tone="brand" className="h-full w-full" />
          </Link>
        </CalcExplainPopover>
      </KpiTrendHover>

      <CalcExplainPopover
        block
        title="Margin (md)"
        formula="(retainer − timer × timepris) / retainer"
        rows={[
          { label: "Retainer", value: formatCurrencyCompact(calc.retainer, currency) },
          { label: "Timer", value: formatHours(calc.hours) },
          {
            label: "Timepris",
            value: `${rate.toLocaleString("da-DK")} kr/t${
              client.hourlyRate != null && client.hourlyRate !== DEFAULT_HOURLY_COST_DKK ?
                " (override)"
              : ""
            }`,
          },
          { label: "Tidsomkostning", value: formatCurrencyCompact(calc.timeCost, currency) },
          ...(calc.budgetHours != null ?
            [{ label: "Tidsbudget", value: formatHours(calc.budgetHours) }]
          : []),
        ]}
        result={{ label: "Margin", value: formatPercent(margin) }}
        note={`${budgetNote} Mål ved månedsslut: mindst tocifret, helst 20 %+.`}
        className="h-full w-full min-w-0"
      >
        <PulseKpiCard label="Margin (md)" value={formatPercent(margin)} tone={marginTone} className="h-full w-full" />
      </CalcExplainPopover>

      <CalcExplainPopover
        block
        title="Engangsbeløb (md)"
        formula="oneOffWebAmount hvis oneOffWebMonth = valgt md"
        rows={[
          { label: "Engangssalg web", value: formatCurrency(oneOff, currency) },
          {
            label: "Mærket måned",
            value: oneOffMonth ?? (oneOff > 0 ? "legacy / indeværende" : "—"),
          },
        ]}
        result={{ label: "Engangs (denne md)", value: formatCurrencyCompact(oneOff, currency) }}
        note="Femte KPI: månedens engangs. Beløbet er mærket med YYYY-MM og nulstilles i DB når den aktuelle rapportmåned ruller videre. Separate fra MRR."
        className="h-full w-full min-w-0"
      >
        <PulseKpiCard
          label="Engangs (md)"
          value={oneOff > 0 ? formatCurrencyCompact(oneOff, currency) : "—"}
          tone="brand"
          className="h-full w-full"
        />
      </CalcExplainPopover>

      <KpiTrendHover title="NPS" points={trends?.nps} className="h-full min-w-0">
        <PulseKpiCard
          label="Seneste NPS"
          value={lastNps != null ? String(lastNps) : "—"}
          tone={npsTone}
          className="h-full w-full"
        />
      </KpiTrendHover>
      {/* openTaskCount kept available for future 6th slot */}
      <span className="sr-only">{openTaskCount} åbne opgaver</span>
    </section>
  );
}

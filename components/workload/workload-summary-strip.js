import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { PulseKpiCard } from "@/components/pulse/pulse-kpi-card";
import { formatCompactNumber, formatHoursCompactDa, formatPercent } from "@/lib/crm/format-da";

/**
 * @param {{
 *   assigned: number;
 *   tracked: number;
 *   capacity: number;
 *   openTasks: number;
 *   openHigh: number;
 *   openOverdue: number;
 *   billableHoursMonth: number;
 * }} props
 */
export function WorkloadSummaryStrip({
  assigned,
  tracked,
  capacity,
  openTasks,
  openHigh,
  openOverdue,
  billableHoursMonth,
}) {
  const util = assigned > 0 ? tracked / assigned : 0;
  const sellThrough = capacity > 0 ? assigned / capacity : 0;

  const utilTone = util > 1.05 ? "bad" : util > 0.95 ? "warn" : util >= 0.75 ? "ok" : "brand";
  const sellTone = sellThrough > 1 ? "bad" : sellThrough > 0.92 ? "warn" : sellThrough > 0.75 ? "ok" : "brand";
  const backlogTone = openOverdue > 0 ? "bad" : openHigh > 4 ? "warn" : openTasks > 12 ? "warn" : "ok";

  return (
    <section className="grid gap-[length:var(--ds-studio-stack)] sm:grid-cols-2 xl:grid-cols-4">
      <CalcExplainPopover
        title="Åbne opgaver"
        formula="count(åbne opgaver i porteføljen)"
        rows={[
          { label: "Åbne", value: String(openTasks) },
          { label: "Høj prioritet", value: String(openHigh) },
          { label: "Overskredet", value: String(openOverdue) },
        ]}
        result={{ label: "Åbne opgaver", value: String(openTasks) }}
        className="w-full"
      >
        <PulseKpiCard label="Åbne opgaver" value={String(openTasks)} tone={backlogTone} className="w-full" />
      </CalcExplainPopover>

      <CalcExplainPopover
        title="Forbrug / tildelt"
        formula="tracked ÷ assigned"
        rows={[
          { label: "Registreret (tracked)", value: `${formatHoursCompactDa(tracked)} t` },
          { label: "Tildelt (assigned)", value: `${formatHoursCompactDa(assigned)} t` },
        ]}
        result={{
          label: "Forbrug",
          value: assigned > 0 ? formatPercent(util) : "—",
        }}
        note="Over 100 % betyder mere tid registreret end estimeret/tildelt."
        className="w-full"
      >
        <PulseKpiCard
          label="Forbrug / tildelt"
          value={assigned > 0 ? formatPercent(util) : "—"}
          tone={utilTone}
          className="w-full"
        />
      </CalcExplainPopover>

      <CalcExplainPopover
        title="Tildelt vs. kapacitet"
        formula="assigned ÷ capacity"
        rows={[
          { label: "Tildelt", value: `${formatHoursCompactDa(assigned)} t` },
          { label: "Kapacitet", value: `${formatHoursCompactDa(capacity)} t` },
        ]}
        result={{
          label: "Sell-through",
          value: capacity > 0 ? formatPercent(sellThrough) : "—",
        }}
        note="Hvor meget af teamets kapacitet der er solgt/tildelt."
        className="w-full"
      >
        <PulseKpiCard
          label="Tildelt vs. kapacitet"
          value={capacity > 0 ? formatPercent(sellThrough) : "—"}
          tone={sellTone}
          className="w-full"
        />
      </CalcExplainPopover>

      <CalcExplainPopover
        title="Fakturerbare timer"
        formula="Σ billable time entries (perioden)"
        rows={[
          {
            label: "Fakturerbare timer",
            value: `${formatCompactNumber(billableHoursMonth)} t`,
          },
        ]}
        result={{
          label: "Fakturerbare",
          value: `${formatCompactNumber(billableHoursMonth)} t`,
        }}
        className="w-full"
      >
        <PulseKpiCard
          label="Fakturerbare timer"
          value={`${formatCompactNumber(billableHoursMonth)} t`}
          tone="brand"
          className="w-full"
        />
      </CalcExplainPopover>
    </section>
  );
}

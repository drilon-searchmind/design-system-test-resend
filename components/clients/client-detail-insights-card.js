import { resolveClientMargin } from "@/lib/crm/margin-calc";
import { formatPercent, formatHoursCompactDa } from "@/lib/crm/format-da";
import { cn } from "@/lib/utils";

/**
 * @param {import('@/lib/crm/static-data').CLIENTS[number]} client
 * @param {number} utilRatio
 * @param {number | null} budgetHours
 * @param {number | null} margin
 */
function collectInsights(client, utilRatio, budgetHours, margin) {
  /** @type {Array<{ severity: 'bad'|'warn'|'neutral'; label: string; body: string }>} */
  const list = [];

  if (client.health === "bad") {
    list.push({ severity: "bad", label: "Kontosundhed", body: "Kritisk — gennemgå scope og forventninger." });
  }
  if (client.health === "warn") {
    list.push({ severity: "warn", label: "Kontosundhed", body: "Advarsel — afklar aftaler før næste leverance." });
  }
  if (budgetHours != null && budgetHours > 0 && utilRatio > 1) {
    list.push({
      severity: "bad",
      label: "Tidsbudget",
      body: `${formatHoursCompactDa(client.hoursThisMonth)} / ${formatHoursCompactDa(budgetHours)} t (${formatPercent(utilRatio)}).`,
    });
  }
  if (margin != null && margin < 0) {
    list.push({
      severity: "bad",
      label: "Margin",
      body: `Negativ denne måned (${formatPercent(margin)}).`,
    });
  } else if (margin != null && margin < 0.1) {
    list.push({
      severity: "warn",
      label: "Margin",
      body: `Under 10 % (${formatPercent(margin)}).`,
    });
  }

  client.tags?.forEach((tag) => {
    if (/budget|over\s*budget/i.test(tag)) {
      list.push({ severity: "warn", label: tag, body: "Prioritér forecasting." });
    }
    if (/eskaler/i.test(tag)) {
      list.push({ severity: "bad", label: tag, body: "Eskaleret konto." });
    }
  });

  const lastScore = client.npsHistory?.[client.npsHistory.length - 1]?.score;
  if (lastScore != null && lastScore < 45) {
    list.push({
      severity: "warn",
      label: "NPS",
      body: `Seneste måling ${lastScore} — follow-up.`,
    });
  }

  if (client.status === "paused") {
    list.push({ severity: "neutral", label: "Status", body: "På pause." });
  }

  if (client.status === "inactive") {
    list.push({ severity: "warn", label: "Status", body: "Inaktiv — lukning eller win-back." });
  }

  return list.slice(0, 6);
}

/**
 * @param {{ client: import('@/lib/crm/static-data').CLIENTS[number] }} props
 */
export function ClientDetailInsightsCard({ client }) {
  const calc = resolveClientMargin(client);
  const budgetHours = calc.budgetHours;
  const utilRatio =
    budgetHours != null && budgetHours > 0 ? client.hoursThisMonth / budgetHours : 0;
  const bullets = collectInsights(client, utilRatio, budgetHours, calc.margin);

  if (bullets.length === 0) return null;

  return (
    <div className="tally-panel p-4 md:p-5">
      <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
        Signaler
      </h2>
      <ul className="mt-3 flex flex-col gap-2 font-sans text-[13px]">
        {bullets.map((b, idx) => (
          <li
            key={`${idx}-${b.label}`}
            className={cn(
              "rounded-lg px-2.5 py-1.5",
              b.severity === "bad" && "bg-agency-bad-soft/40 text-agency-bad",
              b.severity === "warn" && "bg-agency-warn-soft/35 text-agency-warn",
              b.severity === "neutral" && "bg-surface-muted/50 text-fg-muted",
            )}
          >
            <span className="font-semibold text-fg">{b.label}</span>
            <span className="text-fg-muted"> — {b.body}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

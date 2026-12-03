"use client";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { DEPARTMENTS } from "@/lib/crm/static-data";
import { formatCurrency, formatCurrencyCompact } from "@/lib/crm/format-da";

/**
 * Admin-only: MRR-allokering pr. ydelse (proxy indtil e-conomic fakturalinjer findes).
 *
 * @param {{
 *   client: Record<string, any>;
 *   periodLabel?: string;
 * }} props
 */
export function ClientDetailAdminServiceBilling({ client, periodLabel }) {
  const currency = client.currency ?? "DKK";
  const mrr = client.retainer ?? 0;
  const budgets = client.serviceBudgets ?? {};
  const active = client.servicesActive ?? [];
  const deptById = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d]));

  const rows = (active.length ? active : Object.keys(budgets)).map((id) => {
    const amount = Number(budgets[id] ?? 0) || 0;
    return {
      id,
      label: deptById[id]?.short ?? deptById[id]?.name ?? id,
      amount,
      pct: mrr > 0 ? amount / mrr : null,
    };
  });
  const allocated = rows.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="tally-panel border-agency-brand-border/40 p-4 md:p-[var(--ds-studio-pad-main)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-agency-brand">
            Admin · pr. ydelse{periodLabel ? ` · ${periodLabel}` : ""}
          </p>
          <h2 className="mt-1 font-sans text-[13px] font-semibold text-fg">
            Allokeret MRR pr. ydelse
          </h2>
          <p className="mt-1 font-sans text-[12px] text-fg-quiet">
            Proxy for «faktureret pr. ydelse» — baseret på service-allokering, ikke e-conomic endnu.
          </p>
        </div>
        <CalcExplainPopover
          title="Allokeret vs MRR"
          formula="sum(serviceBudgets) ift. retainer"
          rows={[
            { label: "Samlet MRR", value: formatCurrency(mrr, currency) },
            { label: "Allokeret", value: formatCurrency(allocated, currency) },
          ]}
          result={{
            label: "Difference",
            value: formatCurrency(mrr - allocated, currency),
          }}
          note="Rigtig fakturering pr. ydelse kommer med e-conomic (Dec 2 D-sektion)."
        >
          <span className="font-sans text-[12px] font-semibold tabular-nums text-fg">
            {formatCurrencyCompact(allocated, currency)}
          </span>
        </CalcExplainPopover>
      </div>

      {rows.length === 0 ?
        <p className="mt-4 font-sans text-[13px] text-fg-muted">
          Ingen aktive services med beløb — sæt dem under Services & ansvarlige / historisk allokering.
        </p>
      : <ul className="mt-4 divide-y divide-border-soft">
          {rows.map((r) => (
            <li key={r.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="font-sans text-[13px] text-fg">{r.label}</span>
              <span className="font-sans text-[13px] tabular-nums text-fg-muted">
                {formatCurrency(r.amount, currency)}
                {r.pct != null ?
                  <span className="ml-2 text-[11px] text-fg-quiet">
                    ({Math.round(r.pct * 100)} %)
                  </span>
                : null}
              </span>
            </li>
          ))}
        </ul>
      }
    </div>
  );
}

"use client";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { formatCurrency, formatIsoDateDa } from "@/lib/crm/format-da";

const FIELD_LABELS = {
  retainerAmount: "MRR retainer",
  oneOffWebAmount: "Engangssalg",
  serviceAgreementAnnual: "Serviceaftale (år)",
};

/**
 * Visning af aftalebeløb. MRR/ændringer sker via «Kontraktændring» i headeren.
 *
 * @param {{
 *   client: Record<string, any>;
 *   commercialLog?: Array<{ at: string; by: string; note: string; changes: Record<string, { from: number | null; to: number | null }> }>;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailCommercialEditor({ client, commercialLog = [], canEdit = false }) {
  const currency = client.currency ?? "DKK";
  const baseRetainer = client.retainerBase ?? client.retainer ?? 0;
  const contractRetainer = client.retainerFromContracts ?? 0;
  const oneOff = client.oneOffWebAmount ?? 0;
  const serviceYear = client.serviceAgreementAnnual ?? 0;
  const totalMrr = client.retainer ?? 0;

  return (
    <div className="tally-panel p-4 md:p-[var(--ds-studio-pad-main)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Aftalebeløb</h2>
        {!canEdit ?
          <span
            className="font-sans text-[11px] text-fg-quiet"
            title="MRR ændres kun via accepteret kontrakt."
          >
            Ændringer via kontrakt
          </span>
        : (
          <span className="font-sans text-[11px] text-fg-quiet">Via Kontraktændring i toppen</span>
        )}
      </div>

      <p className="mt-2 font-sans text-[12px] text-fg-quiet">
        MRR, upsell og downsell ændres kun via accepteret kontrakt.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface-muted/30 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Retainer (MRR)</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-fg">
            <CalcExplainPopover
              title="Samlet MRR"
              formula="fast retainer + signerede kontrakter"
              rows={[
                { label: "Fast retainer", value: formatCurrency(baseRetainer, currency) },
                { label: "Fra kontrakter", value: formatCurrency(contractRetainer, currency) },
              ]}
              result={{ label: "Samlet MRR", value: formatCurrency(totalMrr, currency) }}
            >
              {formatCurrency(totalMrr, currency)}
            </CalcExplainPopover>
            <span className="text-[13px] font-medium text-fg-quiet"> / md</span>
          </p>
          <dl className="mt-3 space-y-1 text-[12px] text-fg-muted">
            <div className="flex justify-between gap-2">
              <dt>Fast</dt>
              <dd className="tabular-nums">{formatCurrency(baseRetainer, currency)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Fra kontrakter</dt>
              <dd className="tabular-nums">{formatCurrency(contractRetainer, currency)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-border bg-surface-muted/30 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Engangs &amp; service</p>
          <dl className="mt-3 space-y-2 text-[13px] text-fg">
            <div className="flex justify-between gap-2">
              <dt className="text-fg-muted">Engangssalg</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(oneOff, currency)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-fg-muted">Serviceaftale (år)</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(serviceYear, currency)}</dd>
            </div>
            {client.serviceEndsAt ?
              <div className="flex justify-between gap-2 border-t border-border-soft pt-2">
                <dt className="text-fg-muted">Slutdato</dt>
                <dd className="tabular-nums">{formatIsoDateDa(client.serviceEndsAt)}</dd>
              </div>
            : null}
          </dl>
        </div>
      </div>

      {commercialLog.length > 0 ?
        <div className="mt-4 border-t border-border-soft pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">Historik</p>
          <ul className="mt-2 space-y-2">
            {commercialLog.slice(0, 5).map((row, i) => (
              <li key={`${row.at}-${i}`} className="font-sans text-[12px] text-fg-muted">
                <span className="text-fg-quiet">{formatIsoDateDa(row.at)}</span>
                {" · "}
                {row.by}
                {row.note ? ` — ${row.note}` : ""}
                {row.changes ?
                  <span className="mt-0.5 block text-[11px] text-fg-quiet">
                    {Object.entries(row.changes)
                      .map(([k, v]) => {
                        const label = FIELD_LABELS[k] ?? k;
                        return `${label}: ${v.from ?? "—"} → ${v.to ?? "—"}`;
                      })
                      .join(" · ")}
                  </span>
                : null}
              </li>
            ))}
          </ul>
        </div>
      : null}
    </div>
  );
}

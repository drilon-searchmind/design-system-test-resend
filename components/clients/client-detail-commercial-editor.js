"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import { useDataSource } from "@/components/crm/use-data-source";
import { routes } from "@/config/routes";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { formatCurrency, formatIsoDateDa } from "@/lib/crm/format-da";

const FIELD_LABELS = {
  retainerAmount: "MRR retainer",
  oneOffWebAmount: "Engangssalg (web)",
  serviceAgreementAnnual: "Serviceaftale (år)",
};

/**
 * Visning af aftalebeløb. MRR/ændringer sker via «Kontraktændring» (kontraktudkast i DB).
 *
 * @param {{
 *   client: Record<string, any>;
 *   commercialLog?: Array<{ at: string; by: string; note: string; changes: Record<string, { from: number | null; to: number | null }> }>;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailCommercialEditor({ client, commercialLog = [], canEdit = false }) {
  const router = useRouter();
  const dataSource = useDataSource();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));

  const currency = client.currency ?? "DKK";
  const baseRetainer = client.retainerBase ?? client.retainer ?? 0;
  const contractRetainer = client.retainerFromContracts ?? 0;
  const oneOff = client.oneOffWebAmount ?? 0;
  const serviceYear = client.serviceAgreementAnnual ?? 0;
  const totalMrr = client.retainer ?? 0;

  const startChange = async () => {
    if (dataSource === "demo") {
      router.push(
        `${routes.contracts}?new=1&client=${encodeURIComponent(client.id)}&intent=change`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/contracts/change-draft?${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientSlug: client.id,
          clientId: client.mongoId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke oprette udkast");
      const id = data.contractKey || data.contractId;
      router.push(`${routes.contracts}/${encodeURIComponent(id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fejl");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tally-panel p-4 md:p-[var(--ds-studio-pad-main)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Aftalebeløb</h2>
        {canEdit && !client.isGroup ?
          <button
            type="button"
            disabled={busy}
            onClick={() => void startChange()}
            className="inline-flex h-8 items-center rounded-lg border border-agency-brand-border bg-agency-brand-soft px-3 font-sans text-[12px] font-semibold text-agency-brand disabled:opacity-50"
          >
            {busy ? "Opretter…" : "Kontraktændring"}
          </button>
        : !canEdit ?
          <span
            className="font-sans text-[11px] text-fg-quiet"
            title="MRR ændres kun via accepteret kontrakt."
          >
            Ændringer via kontrakt
          </span>
        : null}
      </div>

      <p className="mt-2 font-sans text-[12px] text-fg-quiet">
        MRR, upsell og downsell ændres kun via accepteret kontrakt. Knappen opretter et kontraktudkast i databasen klar til afsendelse.
      </p>
      {error ?
        <p className="mt-2 font-sans text-[12px] text-agency-bad">{error}</p>
      : null}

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
              <dt className="text-fg-muted">Engangssalg (web)</dt>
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

"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";

import { ALL_KNOWN_DEPARTMENTS } from "@/lib/crm/dept-keys";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { formatCurrency, formatIsoDateDa } from "@/lib/crm/format-da";
import {
  UPSELL_TYPES,
  formatUpsellPeriodDa,
  isBaseMrrUpsellType,
  isDownsellType,
  isTemporaryUpsellType,
  upsellSignedAmount,
} from "@/lib/crm/upsell-utils";
import { cn } from "@/lib/utils";

/** @param {string} id */
function deptName(id) {
  return ALL_KNOWN_DEPARTMENTS.find((d) => d.id === id)?.name ?? id;
}

/**
 * Historik over opsalg/nedsalg fra underskrevne kontrakter.
 * Oprettelse sker kun via «Kontraktændring» / ny kontrakt — ikke frie beløb.
 *
 * @param {{
 *   client: Record<string, any>;
 *   team?: Array<{ id: string; name: string }>;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailUpsellsCard({ client, canEdit = false, onSaved }) {
  const { data: session } = useSession();
  const isAdmin = session?.user?.isAdmin === true;
  const upsells = /** @type {import("@/lib/crm/upsell-utils").UpsellItem[]} */ (client.upsells ?? []);
  const currency = client.currency ?? "DKK";
  const activeIds = new Set((client.upsellMonth?.items ?? []).map((u) => u.id));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));

  /** @param {string} id */
  const remove = async (id) => {
    if (!window.confirm("Slet denne registrering? (En fast MRR-ændring rulles ikke tilbage på MRR.)")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(client.id)}/upsells/${encodeURIComponent(id)}?${databaseApiQuery()}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke slette");
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tally-panel p-4 md:p-[var(--ds-studio-pad-main)]">
      <div>
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Opsalg & nedsalg</h2>
        <p className="mt-1 max-w-prose text-[11px] leading-snug text-fg-quiet">
          Registreres automatisk, når en kontrakt underskrives. Ændringer i MRR, engangssalg og nedsalg sker via
          «Kontraktændring» under Aftalebeløb — ikke som frie beløb.
        </p>
      </div>

      {error ?
        <p className="mt-3 rounded-lg border border-agency-bad-border bg-agency-bad-soft px-3 py-2 text-[12px] text-agency-bad">
          {error}
        </p>
      : null}

      {upsells.length === 0 ?
        <p className="mt-4 text-[12px] text-fg-quiet">
          Ingen opsalg eller nedsalg endnu. Send en kontraktændring, når der sker en betalingændring.
        </p>
      : <ul className="mt-4 divide-y divide-border-muted">
          {upsells.map((u) => {
            const signed = upsellSignedAmount(u);
            return (
              <li key={u.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-fg">
                      {UPSELL_TYPES[u.type]?.label ?? u.type}
                    </span>
                    {activeIds.has(u.id) ?
                      <span className="rounded-full border border-agency-ok-border bg-agency-ok-soft px-2 py-0.5 text-[10px] font-semibold text-agency-ok">
                        Aktiv i perioden
                      </span>
                    : isBaseMrrUpsellType(u.type) ?
                      <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-fg-quiet">
                        Indgår i MRR
                      </span>
                    : null}
                    {u.department ?
                      <span className="text-[11px] text-fg-quiet">{deptName(u.department)}</span>
                    : null}
                  </div>
                  <span
                    className={cn(
                      "text-[13px] font-semibold tabular-nums",
                      signed < 0 ? "text-agency-bad" : "text-fg",
                    )}
                  >
                    {signed < 0 ? "−" : ""}
                    {formatCurrency(Math.abs(signed), u.currency || currency)}
                    {isTemporaryUpsellType(u.type) ? " / md" : ""}
                  </span>
                </div>
                <div className="text-[11px] text-fg-quiet">
                  Gælder {formatUpsellPeriodDa(u)}
                  {isAdmin && u.soldBy ?
                    ` · ${isDownsellType(u.type) ? "registreret af" : "solgt af"} ${u.soldBy}`
                  : ""}
                  {u.soldAt ? ` den ${formatIsoDateDa(u.soldAt)}` : ""}
                </div>
                {u.description ? <p className="text-[12px] text-fg-muted">{u.description}</p> : null}
                {canEdit && isAdmin ?
                  <div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(u.id)}
                      className="text-[11px] font-medium text-agency-bad hover:underline disabled:opacity-50"
                    >
                      Slet
                    </button>
                  </div>
                : null}
              </li>
            );
          })}
        </ul>
      }
    </div>
  );
}

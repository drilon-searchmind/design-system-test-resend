"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useDataSource } from "@/components/crm/use-data-source";
import { routes } from "@/config/routes";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { cn } from "@/lib/utils";

/**
 * Opretter kontraktændrings-udkast og navigerer til det.
 *
 * @param {{
 *   client: { id: string; mongoId?: string; isGroup?: boolean };
 *   className?: string;
 * }} props
 */
export function ClientDetailContractChangeButton({ client, className }) {
  const router = useRouter();
  const dataSource = useDataSource();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));

  if (client.isGroup) return null;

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
    <div className="relative">
      <button
        type="button"
        disabled={busy}
        onClick={() => void startChange()}
        title={error ?? undefined}
        className={cn(
          "inline-flex h-9 items-center rounded-md border border-agency-brand-border bg-agency-brand-soft",
          "px-3 font-sans text-[13px] font-semibold text-agency-brand",
          "transition-colors hover:bg-agency-brand-soft/80 disabled:opacity-50",
          className,
        )}
      >
        {busy ? "Opretter…" : "Kontraktændring"}
      </button>
      {error ?
        <p className="absolute right-0 top-full z-10 mt-1 max-w-[220px] rounded-md border border-agency-bad-border bg-agency-bad-soft px-2 py-1 font-sans text-[10px] text-agency-bad">
          {error}
        </p>
      : null}
    </div>
  );
}

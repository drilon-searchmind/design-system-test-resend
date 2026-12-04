"use client";

import { useState } from "react";

import { patchClient, QuickEditPopover } from "@/components/clients/client-quick-edit";
import { resolveClientDomain } from "@/lib/crm/client-domain";
import { cn } from "@/lib/utils";

/**
 * Domæner på kunde-overblikket. Primært domæne driver favicon-logoet (samme kilde som Alle kunder).
 *
 * @param {{
 *   domains: import('@/lib/crm/domains-data').ClientDomain[];
 *   client?: { primaryDomain?: string | null; clickUpTaskName?: string | null; domains?: unknown };
 *   clientSlug?: string;
 *   canEdit?: boolean;
 *   onSaved?: () => void;
 * }} props
 */
export function ClientDetailDomainsCard({
  domains,
  client,
  clientSlug,
  canEdit = false,
  onSaved,
}) {
  const [open, setOpen] = useState(true);

  const resolved =
    resolveClientDomain({
      primaryDomain: client?.primaryDomain,
      domains: domains.length ? domains : client?.domains,
      clickUpTaskName: client?.clickUpTaskName,
    }) || "";

  const list =
    domains.length > 0 ? domains
    : resolved ?
      [
        {
          id: "resolved-primary",
          clientId: clientSlug ?? "",
          domain: resolved,
          locale: "",
          isPrimary: true,
          cms: null,
        },
      ]
    : [];

  if (!list.length && !canEdit) return null;

  const primary = list.find((d) => d.isPrimary) ?? list[0];
  const primaryDomain = primary?.domain ?? resolved;
  const extras = list.filter((d) => d !== primary && d.domain !== primaryDomain);

  return (
    <div className="tally-panel px-4 py-3 md:px-5 md:py-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          Domæner &amp; sproglag
        </h2>
        <span className="font-sans text-[11px] tabular-nums text-fg-quiet">
          {list.length || (canEdit ? "—" : 0)}
        </span>
      </button>

      {open ? (
        <ul className="mt-3 space-y-2">
          <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-soft bg-surface-muted/30 px-3 py-2 text-[12px]">
            <QuickEditPopover
              title="Primært domæne"
              canEdit={Boolean(canEdit && clientSlug)}
              hint="Bruges til kundelogo (favicon), som på Alle kunder."
              fields={[
                {
                  name: "domain",
                  label: "Domæne",
                  type: "text",
                  placeholder: "fx kunde.dk",
                  required: false,
                },
              ]}
              initialValues={{ domain: primaryDomain }}
              onSubmit={async (v) => {
                await patchClient(/** @type {string} */ (clientSlug), {
                  primaryDomain: String(v.domain ?? "").trim(),
                });
                onSaved?.();
              }}
              onRemove={
                primaryDomain ?
                  async () => {
                    await patchClient(/** @type {string} */ (clientSlug), { primaryDomain: "" });
                    onSaved?.();
                  }
                : undefined
              }
              removeLabel="Fjern domæne"
            >
              {primaryDomain ?
                <span className="font-medium text-fg">{primaryDomain}</span>
              : (
                <span className="text-fg-quiet">{canEdit ? "+ Tilføj primært domæne" : "—"}</span>
              )}
            </QuickEditPopover>
            {primaryDomain ?
              <span
                className={cn(
                  "rounded-full border border-agency-brand-border/50 bg-agency-brand-soft/40",
                  "px-2 py-0.5 text-[10px] font-medium text-agency-brand",
                )}
              >
                Primær
              </span>
            : null}
            {primary?.locale ?
              <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-fg-muted">
                {primary.locale}
              </span>
            : null}
            {primary?.cms ?
              <span className="text-[11px] text-fg-muted">{primary.cms}</span>
            : null}
          </li>

          {extras.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-soft bg-surface-muted/30 px-3 py-2 text-[12px]"
            >
              <span className="font-medium text-fg">{d.domain}</span>
              {d.locale ?
                <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-fg-muted">
                  {d.locale}
                </span>
              : null}
              {d.cms ?
                <span className="text-[11px] text-fg-muted">{d.cms}</span>
              : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

"use client";

import { StickyPageHeader } from "@/components/crm/sticky-page-header";
import Link from "next/link";

import { ClientDetailAlertLamp } from "@/components/clients/client-detail-alert-lamp";
import { ClientLogo } from "@/components/clients/client-logo";
import { LastActivityValue } from "@/components/clients/client-metric-cells";
import { patchClient, QuickEditPopover } from "@/components/clients/client-quick-edit";
import { CrmAvatar } from "@/components/crm/crm-avatar";
import { HealthChip } from "@/components/crm/health-chip";
import { StatusChip } from "@/components/crm/status-chip";
import { routes } from "@/config/routes";
import { clientGroupHref } from "@/lib/crm/client-groups";
import {
  clientHealthScore,
  deriveClientLifecycleStatus,
  healthToneFromScore,
  latestNpsFromHistory,
} from "@/lib/crm/client-metrics";
import { formatIsoDateDa } from "@/lib/crm/format-da";
import { cn } from "@/lib/utils";

function ExternalLinkIcon({ className }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M9.5 2.5H11.5V4.5M6 8L11.5 2.5M5 2.5H2.5V11.5H11.5V9"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * @param {{
 *   client: import('@/lib/crm/static-data').CLIENTS[number] & {
 *     indeks?: number | null;
 *     latestNps?: number | null;
 *     hoursThisMonth?: number;
 *     hoursBudget?: number;
 *     npsHistory?: { score?: number }[];
 *     serviceEndsAt?: string;
 *   };
 *   owner: { name: string; role: string; avatar: string; hue: number; image?: string } | null;
 *   trailing?: import('react').ReactNode;
 *   group?: { cvr: string; name: string; href?: string } | null;
 *   latestActivity?: import('@/lib/crm/client-activity').ClientActivity | null;
 *   fallbackDomains?: Array<{ domain?: string; isPrimary?: boolean }>;
 *   team?: Array<{ id: string; name: string }>;
 *   canEdit?: boolean;
 *   isAdmin?: boolean;
 *   onClientChanged?: () => void;
 *   alerts?: Array<{
 *     id: string;
 *     severity?: string;
 *     title: string;
 *     body?: string;
 *     age?: string;
 *     client?: string | null;
 *   }>;
 * }} props Status/sundhed er afledt (ikke redigerbare). `isAdmin` beholdes for API-kompatibilitet.
 */
export function ClientDetailHeader({
  client,
  owner,
  trailing,
  group = null,
  latestActivity,
  fallbackDomains,
  team = [],
  canEdit = false,
  onClientChanged,
  alerts = [],
}) {
  const canEditOwner = canEdit && team.length > 0;
  /** @param {Record<string, unknown>} patch */
  const saveField = async (patch) => {
    await patchClient(client.id, patch);
    onClientChanged?.();
  };

  const latestNps =
    typeof client.latestNps === "number" ?
      client.latestNps
    : latestNpsFromHistory(client.npsHistory);

  const healthScore = clientHealthScore({
    indeks: client.indeks,
    latestNps,
    hoursThisMonth: client.hoursThisMonth,
    hoursBudget: client.hoursBudget,
    isGroup: client.isGroup,
    brands: client.brands,
  });
  const healthTone = healthToneFromScore(healthScore);
  const lifecycleStatus = deriveClientLifecycleStatus(client);
  const terminatedAt = typeof client.terminatedAt === "string" ? client.terminatedAt : "";
  const serviceEndsAt = typeof client.serviceEndsAt === "string" ? client.serviceEndsAt : "";
  const showLifecycleDates = Boolean(terminatedAt || serviceEndsAt);

  return (
    <>
      <nav aria-label="Brødkrummer" className="font-sans text-[13px] text-fg-muted">
        <Link
          href={routes.clients}
          className="text-fg-muted transition-colors hover:text-agency-brand hover:underline"
        >
          Kunder
        </Link>
        {group ?
          <>
            <span className="mx-2 text-fg-quiet">/</span>
            <Link
              href={group.href ?? clientGroupHref(group.cvr)}
              className="text-fg-muted transition-colors hover:text-agency-brand hover:underline"
            >
              {group.name}
            </Link>
          </>
        : null}
        <span className="mx-2 text-fg-quiet">/</span>
        <span className="text-fg">{client.name}</span>
      </nav>

      <StickyPageHeader className="flex flex-col gap-3 border-b border-border/40 pb-5 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <ClientLogo
            client={client}
            fallbackDomains={fallbackDomains}
            className="sph-hide size-12 rounded-xl text-sm md:size-14 md:text-[15px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="font-sans text-[22px] font-semibold tracking-tight text-fg">
                {client.name}
              </h1>
              {client.cvr || client.cvrs?.length ?
                <span className="font-sans text-[11px] tabular-nums text-fg-quiet">
                  CVR {client.cvr ?? client.cvrs.join(", ")}
                </span>
              : null}
              {client.googleDriveUrl ?
                <a
                  href={client.googleDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5",
                    "text-[11px] font-medium text-fg-muted transition-colors hover:border-agency-brand-border hover:text-agency-brand",
                  )}
                  title="Åbn Google Drive"
                >
                  <ExternalLinkIcon />
                  <span className="sr-only">Google Drive</span>
                </a>
              : null}
            </div>
            <div className="sph-hide mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[13px] text-fg-muted">
              <span className="max-w-prose truncate">
                {client.isGroup ? (client.brands ?? []).map((b) => b.name).join(" · ") : client.industry}
              </span>
              {owner || canEditOwner ?
                <>
                  <span className="text-fg-quiet">·</span>
                  <QuickEditPopover
                    title="Kundeansvarlig"
                    canEdit={canEditOwner}
                    className="align-middle"
                    fields={[
                      {
                        name: "ownerMemberKey",
                        label: "Teammedlem",
                        type: "select",
                        options: [
                          { value: "", label: "— Ingen —" },
                          ...team.map((m) => ({ value: m.id, label: m.name })),
                        ],
                      },
                    ]}
                    initialValues={{ ownerMemberKey: client.owner ?? "" }}
                    onSubmit={(v) => saveField({ ownerMemberKey: v.ownerMemberKey || null })}
                    onRemove={owner ? () => saveField({ ownerMemberKey: null }) : undefined}
                  >
                    {owner ?
                      <span className="inline-flex items-center gap-1.5 px-0.5 text-fg">
                        <CrmAvatar
                          label={owner.avatar}
                          src={owner.image}
                          hue={owner.hue}
                          className="size-5 text-[9px]"
                        />
                        <span>{owner.name}</span>
                      </span>
                    : <span className="px-1 text-agency-brand">+ Tildel</span>}
                  </QuickEditPopover>
                </>
              : null}
              <span className="text-fg-quiet">·</span>
              <span className="text-[12px] tabular-nums text-fg-quiet">
                <LastActivityValue activity={latestActivity} fallback={client.lastActivity} />
              </span>
            </div>

            <div className="sph-hide mt-2.5 flex flex-wrap items-center gap-1.5">
              <StatusChip status={lifecycleStatus} palette="agency" />
              <HealthChip
                health={healthTone}
                palette="agency"
                title={
                  healthScore != null ? `Score ${healthScore}` : "Afventer NPS, Indeks eller tid"
                }
              />
              {group ?
                <Link
                  href={group.href ?? clientGroupHref(group.cvr)}
                  className="inline-flex items-center rounded-full border border-border px-2.5 py-0.5 font-sans text-[11px] font-medium text-fg-muted hover:text-agency-brand"
                >
                  {group.name}
                </Link>
              : null}
            </div>

            {showLifecycleDates ?
              <div className="sph-hide mt-2 flex flex-wrap gap-1.5">
                {terminatedAt ?
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 font-sans text-[11px] text-fg-muted">
                    Opsagt
                    <span className="tabular-nums text-fg">{formatIsoDateDa(terminatedAt)}</span>
                  </span>
                : null}
                {serviceEndsAt ?
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 font-sans text-[11px] text-fg-muted">
                    Service slutter
                    <span className="tabular-nums text-fg">{formatIsoDateDa(serviceEndsAt)}</span>
                  </span>
                : null}
              </div>
            : null}
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-end gap-2">
          <ClientDetailAlertLamp clientId={client.id} alerts={alerts} />
          {trailing}
        </div>
      </StickyPageHeader>
    </>
  );
}

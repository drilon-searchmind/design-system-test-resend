"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ClientGroupRename } from "@/components/clients/client-group-rename";
import { ClientDetailContractChangeButton } from "@/components/clients/client-detail-contract-change-button";
import { ClientDetailEditActions } from "@/components/clients/client-detail-edit-actions";
import { ClientDetailEditForm } from "@/components/clients/client-detail-edit-form";
import {
  CLIENT_DETAIL_TAB_DEFS,
  CLIENT_DETAIL_TAB_IDS,
  ClientDetailTabbedBody,
} from "@/components/clients/client-detail-tabbed-body";
import { ClientDetailHeader } from "@/components/clients/client-detail-header";
import { ClientMeetingDraftsBanner } from "@/components/clients/client-meeting-drafts-banner";
import { ReportPeriodPicker } from "@/components/crm/report-period-picker";
import { useDataSource } from "@/components/crm/use-data-source";
import { routes } from "@/config/routes";
import {
  aggregateBrandClients,
  annotateClientsWithGroups,
  defaultGroupName,
  clientGroupKey,
  normalizeGroupKey,
} from "@/lib/crm/client-groups";
import { demoClientActivity, demoClientActivityFeed, demoClientTrends } from "@/lib/crm/client-activity";
import { clientToEditDraft, editDraftToPatch } from "@/lib/crm/client-edit-utils";
import { demoNoteItems } from "@/lib/crm/client-notes";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { domainsForClient } from "@/lib/crm/domains-data";
import { lastMonths } from "@/lib/crm/month-series";
import {
  CLIENTS,
  CONTRACTS,
  NOTES_BY_CLIENT,
  RETAINER_HISTORY,
  SMART_ALERTS,
  TASKS,
  TEAM,
  TIME_ENTRIES_TODAY,
} from "@/lib/crm/static-data";
import { DEMO_CLIENT_GROUP_NAMES } from "@/lib/crm/pulse-demo-bundle";
import { useReportPeriodState } from "@/lib/crm/use-report-period-state";
import { cn } from "@/lib/utils";

/**
 * @param {{ clientSlug: string; groupCvr?: string }} props `groupCvr` = vis kundegruppe (alle brands med samme CVR) i stedet for ét brand.
 */
export function ClientDetailShell({ clientSlug, groupCvr }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dataSource = useDataSource();
  const { data: session } = useSession();
  const isAdmin = session?.user?.isAdmin === true;
  const { selection, setSelection, queryParams, subtitle } = useReportPeriodState();
  const tabFromUrl = searchParams.get("tab");
  const initialTab =
    tabFromUrl &&
    CLIENT_DETAIL_TAB_IDS.includes(/** @type {(typeof CLIENT_DETAIL_TAB_IDS)[number]} */ (tabFromUrl))
      ? tabFromUrl
      : CLIENT_DETAIL_TAB_DEFS[0].id;
  const [detailTab, setDetailTab] = useState(initialTab);

  useEffect(() => {
    if (
      tabFromUrl &&
      CLIENT_DETAIL_TAB_IDS.includes(/** @type {(typeof CLIENT_DETAIL_TAB_IDS)[number]} */ (tabFromUrl))
    ) {
      setDetailTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  const [remote, setRemote] = useState(/** @type {Record<string, unknown> | null} */ (null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(/** @type {import('@/lib/crm/client-edit-utils').ClientEditDraft | null} */ (null));
  const [saving, setSaving] = useState(false);
  const [editNotice, setEditNotice] = useState(/** @type {string | null} */ (null));

  const apiBase = groupCvr ?
      `/api/clients/koncern/${encodeURIComponent(groupCvr)}`
    : `/api/clients/${encodeURIComponent(clientSlug)}`;

  const loadRemote = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = databaseApiQuery(queryParams);
      const res = await fetch(`${apiBase}?${qs}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        // Kundegruppen er opløst (kun ét brand tilbage) → gå til brandets egen side.
        if (typeof data?.redirectSlug === "string" && data.redirectSlug) {
          router.replace(`${routes.clients}/${encodeURIComponent(data.redirectSlug)}`);
          return;
        }
        throw new Error(data?.error ?? "Kunne ikke hente kunde");
      }
      setRemote(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fejl");
    } finally {
      setLoading(false);
    }
  }, [apiBase, queryParams, router]);

  useEffect(() => {
    if (dataSource !== "database") return;
    queueMicrotask(() => {
      void loadRemote();
    });
  }, [dataSource, loadRemote]);

  const startEdit = useCallback(() => {
    if (!remote?.client || typeof remote.client !== "object") return;
    const teamPicklist = Array.isArray(remote.team)
      ? remote.team.map((m) => ({
          id: String(/** @type {{ id: string }} */ (m).id),
          name: String(/** @type {{ name: string }} */ (m).name),
        }))
      : [];
    setDraft(
      clientToEditDraft(
        /** @type {import('@/lib/crm/static-data').CLIENTS[number]} */ (remote.client),
        teamPicklist,
      ),
    );
    setEditNotice(null);
    setEditing(true);
  }, [remote]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setDraft(null);
    setEditNotice(null);
  }, []);

  const saveEdit = useCallback(async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setEditNotice("Virksomhedsnavn er påkrævet.");
      return;
    }
    if (!draft.slug.trim()) {
      setEditNotice("Slug er påkrævet.");
      return;
    }

    setSaving(true);
    setEditNotice(null);
    try {
      const qs = databaseApiQuery();
      const res = await fetch(`/api/clients/${encodeURIComponent(clientSlug)}?${qs}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editDraftToPatch(
            draft,
            Array.isArray(remote?.team)
              ? remote.team.map((m) => ({
                  id: String(/** @type {{ id: string }} */ (m).id),
                  name: String(/** @type {{ name: string }} */ (m).name),
                }))
              : [],
          ),
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke gemme");

      const nextSlug = typeof data.slug === "string" ? data.slug : draft.slug;
      setEditing(false);
      setDraft(null);

      if (nextSlug !== clientSlug) {
        router.replace(`${routes.clients}/${encodeURIComponent(nextSlug)}`);
        return;
      }
      await loadRemote();
    } catch (e) {
      setEditNotice(e instanceof Error ? e.message : "Fejl ved gem");
    } finally {
      setSaving(false);
    }
  }, [clientSlug, draft, loadRemote, remote, router]);

  // Demo: udled koncern/brand-kontekst fra static-data (samme CVR = samme koncern).
  const demoAnnotated = annotateClientsWithGroups(CLIENTS, DEMO_CLIENT_GROUP_NAMES);
  const demoBrands =
    groupCvr ? demoAnnotated.filter((c) => clientGroupKey(c) === normalizeGroupKey(groupCvr)) : [];
  const demoGroupClient =
    groupCvr && demoBrands.length >= 2 ?
      aggregateBrandClients(demoBrands, {
        cvr: normalizeGroupKey(groupCvr),
        name: DEMO_CLIENT_GROUP_NAMES[normalizeGroupKey(groupCvr)] ?? defaultGroupName(demoBrands),
      })
    : null;
  const demoSingle = groupCvr ? null : demoAnnotated.find((c) => c.id === clientSlug);
  const demoClient = demoGroupClient ?? demoSingle ?? undefined;
  const demoGroupInfo =
    demoSingle?.groupCvr ?
      { cvr: demoSingle.groupCvr, name: demoSingle.groupName ?? "Kundegruppe" }
    : null;
  const demoBrandIds = demoGroupClient ? demoGroupClient.brands.map((b) => b.id) : [clientSlug];

  if (dataSource === "demo" && !demoClient) {
    return (
      <div className="space-y-4">
        <p className="font-sans text-[13px] text-fg-muted">
          Ingen kunde med id <span className="text-fg">{groupCvr ?? clientSlug}</span>.{" "}
          <Link href={routes.clients} className="text-agency-brand hover:underline">
            Tilbage til Kunder
          </Link>
        </p>
      </div>
    );
  }

  if (dataSource === "demo" && demoClient) {
    const owner = TEAM.find((t) => t.id === demoClient.owner);
    const notes = demoNoteItems(demoBrandIds.flatMap((id) => NOTES_BY_CLIENT[id] ?? []));
    const contract = demoGroupClient ? null : (CONTRACTS.find((row) => row.clientId === clientSlug) ?? null);
    const retainerHistory = demoGroupClient ? [] : (RETAINER_HISTORY[clientSlug] ?? []);
    const clientTasks = TASKS.filter((t) => demoBrandIds.includes(t.clientId)).map((t) => {
      const entries = TIME_ENTRIES_TODAY.filter((e) => e.task === t.id);
      const timeLog = entries.map((e) => ({
        id: e.id,
        at: e.at,
        dur: Number(e.dur) || 0,
        desc: typeof e.desc === "string" ? e.desc : "",
      }));
      return {
        ...t,
        loggedMinutes: timeLog.reduce((s, e) => s + e.dur, 0),
        timeLog,
      };
    });
    const demoTrends = demoClientTrends(demoClient, retainerHistory, lastMonths());
    const demoNotesRaw = NOTES_BY_CLIENT[demoBrandIds[0]] ?? [];
    const demoActivity = demoClientActivity(demoClient, {
      tasks: clientTasks,
      notes: demoNotesRaw,
    });
    const demoFeed = demoClientActivityFeed({
      tasks: clientTasks,
      notes: demoNotesRaw,
      team: TEAM,
    });

    return (
      <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
        <ClientDetailHeader
          client={demoClient}
          group={demoGroupInfo}
          latestActivity={demoActivity}
          fallbackDomains={demoBrandIds.flatMap((id) => domainsForClient(id))}
          owner={
            owner
              ? {
                  name: owner.name,
                  role: owner.role,
                  avatar: owner.avatar,
                  hue: owner.hue,
                }
              : null
          }
          alerts={SMART_ALERTS.filter((a) => a.client === demoClient.id || !a.client)}
          trailing={
            <div className="flex flex-col items-end gap-1">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ReportPeriodPicker selection={selection} onSelectionChange={setSelection} />
              </div>
              <span className="sph-hide hidden text-right font-sans text-[10px] text-fg-quiet sm:inline">
                Reference: {subtitle}
              </span>
            </div>
          }
        />

        <ClientDetailTabbedBody
          tab={detailTab}
          onTabChange={setDetailTab}
          client={demoClient}
          contract={contract}
          retainerHistory={retainerHistory}
          alerts={SMART_ALERTS}
          notes={notes}
          team={TEAM}
          tasks={clientTasks}
          trends={demoTrends}
          periodLabel={subtitle}
          kpiTimerLabel="Tid brugt"
          infoMd={typeof demoClient.infoMd === "string" ? demoClient.infoMd : ""}
          canEditKundeinfo={false}
          latestActivity={demoActivity ?? null}
          activityFeed={demoFeed}
        />
      </div>
    );
  }

  if (dataSource === "database" && remote && typeof remote === "object" && remote.client) {
    /** @type {import('@/lib/crm/static-data').CLIENTS[number]} */
    const c = /** @type {import('@/lib/crm/static-data').CLIENTS[number]} */ (remote.client);

    /** @type {import('@/lib/crm/pulse-types').PulseTeamMember | null} */
    const owner =
      remote.owner && typeof remote.owner === "object" && "name" in remote.owner
        ? /** @type {import('@/lib/crm/pulse-types').PulseTeamMember} */ (remote.owner)
        : null;

    const periodLabel =
      remote.period &&
      typeof remote.period === "object" &&
      remote.period !== null &&
      "label" in remote.period
        ? String(/** @type {{ label?: string }} */ (remote.period).label)
        : subtitle;

    const teamPicklist = Array.isArray(remote.team)
      ? remote.team.map((m) => ({
          id: String(/** @type {{ id: string }} */ (m).id),
          name: String(/** @type {{ name: string }} */ (m).name),
        }))
      : [];

    /** @type {{ cvr: string; name: string; href?: string } | null} */
    const groupInfo =
      !groupCvr && remote.group && typeof remote.group === "object" ?
        /** @type {{ cvr: string; name: string; href?: string }} */ (remote.group)
      : null;
    const isGroupPage = Boolean(groupCvr);

    const editActions =
      isGroupPage ?
        <ClientGroupRename
          cvr={String(groupCvr)}
          name={c.name}
          onRenamed={() => loadRemote()}
        />
      : <ClientDetailEditActions
          editing={editing}
          saving={saving}
          onEdit={startEdit}
          onSave={() => void saveEdit()}
          onCancel={cancelEdit}
        />;

    const ungroupBrand = async (brandSlug) => {
      const res = await fetch(`/api/clients/${encodeURIComponent(brandSlug)}?${databaseApiQuery()}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupKey: "-" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditNotice(typeof data?.error === "string" ? data.error : "Kunne ikke løsrive brand");
        return;
      }
      await loadRemote();
    };

    return (
      <div
        className={cn(
          "flex flex-col gap-[length:var(--ds-studio-stack)] transition-opacity",
          loading && !editing && "opacity-65",
        )}
      >
        {error ? (
          <p className="rounded-lg border border-agency-warn-border bg-agency-warn-soft px-4 py-2 font-sans text-[12px] text-agency-warn">
            {error} — viser senest indlæste data.
          </p>
        ) : null}
        {editNotice ? (
          <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-4 py-2 font-sans text-[12px] text-agency-bad">
            {editNotice}
          </p>
        ) : null}

        <ClientDetailHeader
          client={c}
          group={groupInfo}
          latestActivity={
            remote.latestActivity && typeof remote.latestActivity === "object" ?
              /** @type {import('@/lib/crm/client-activity').ClientActivity} */ (remote.latestActivity)
            : null
          }
          team={teamPicklist}
          canEdit={!isGroupPage && !editing}
          isAdmin={isAdmin}
          onClientChanged={() => void loadRemote()}
          owner={
            owner
              ? {
                  name: owner.name,
                  role: owner.role,
                  avatar: owner.avatar,
                  hue: owner.hue,
                }
              : null
          }
          alerts={
            isGroupPage && Array.isArray(c.brands) ?
              (Array.isArray(remote.alerts) ? remote.alerts : [])
                .filter((a) => a.client && c.brands.some((b) => b.id === a.client))
                .map((a) => ({ ...a, client: c.id }))
            : Array.isArray(remote.alerts) ? remote.alerts
            : []
          }
          trailing={
            <div className="flex flex-col items-end gap-2">
              <div className="flex flex-wrap items-center justify-end gap-2">
                {editActions}
                {!editing && isAdmin && !isGroupPage ?
                  <ClientDetailContractChangeButton client={c} />
                : null}
                {!editing ? (
                  <ReportPeriodPicker selection={selection} onSelectionChange={setSelection} />
                ) : null}
              </div>
              {!editing ? (
                <span className="max-w-[240px] text-right font-sans text-[10px] text-fg-quiet">
                  Timer &amp; KPI for {periodLabel}
                  <span className="hidden sm:inline">{` (${subtitle})`}</span>
                </span>
              ) : (
                <span className="text-right font-sans text-[10px] text-fg-quiet">
                  Redigerer kundedata — gem eller annuller
                </span>
              )}
            </div>
          }
        />

        {!editing && !isGroupPage ?
          <ClientMeetingDraftsBanner clientId={String(c.id)} clientName={String(c.name ?? "")} />
        : null}

        {editing && draft ? (
          <ClientDetailEditForm draft={draft} onChange={setDraft} team={teamPicklist} />
        ) : (
          <ClientDetailTabbedBody
            tab={detailTab}
            onTabChange={setDetailTab}
            client={c}
            contract={remote.contract ?? null}
            contractDetailHref={remote.contract ? null : undefined}
            retainerHistory={Array.isArray(remote.retainerHistory) ? remote.retainerHistory : []}
            alerts={Array.isArray(remote.alerts) ? remote.alerts : []}
            notes={Array.isArray(remote.notes) ? remote.notes : []}
            notesTeamMembers={Array.isArray(remote.team) ? remote.team : undefined}
            team={Array.isArray(remote.team) ? remote.team : undefined}
            tasks={Array.isArray(remote.tasks) ? remote.tasks : []}
            departments={Array.isArray(remote.departments) ? remote.departments : undefined}
            trends={remote.trends && typeof remote.trends === "object" ? remote.trends : null}
            periodLabel={periodLabel}
            kpiTimerLabel={
              typeof remote.kpiTimerLabel === "string" ? remote.kpiTimerLabel : "Tid brugt"
            }
            infoMd={typeof c.infoMd === "string" ? c.infoMd : ""}
            canEditKundeinfo
            commercialLog={Array.isArray(remote.commercialLog) ? remote.commercialLog : []}
            latestActivity={
              remote.latestActivity && typeof remote.latestActivity === "object" ?
                /** @type {{ at: string; kind: string; label: string }} */ (remote.latestActivity)
              : null
            }
            activityFeed={
              Array.isArray(remote.activityFeed) ?
                /** @type {import('@/lib/crm/client-activity').ClientActivityEvent[]} */ (remote.activityFeed)
              : []
            }
            onClientChanged={() => void loadRemote()}
            kundeinfoSaveUrl={isGroupPage ? apiBase : undefined}
            onUngroupBrand={isGroupPage ? ungroupBrand : undefined}
            onKundeinfoSaved={(nextInfoMd) => {
              setRemote((prev) => {
                if (!prev || typeof prev.client !== "object" || prev.client === null) return prev;
                return {
                  ...prev,
                  client: { .../** @type {Record<string, unknown>} */ (prev.client), infoMd: nextInfoMd },
                };
              });
            }}
          />
        )}
      </div>
    );
  }

  if (dataSource === "database" && error && !remote?.client) {
    return (
      <div className="space-y-4">
        <ClientDetailHeader
          client={{
            id: clientSlug,
            name: "Kunde",
            industry: "",
            logo: "?",
            hue: 220,
            status: "active",
            health: "ok",
            lastActivity: "—",
          }}
          owner={null}
          trailing={
            <ReportPeriodPicker selection={selection} onSelectionChange={setSelection} />
          }
        />
        <p className="rounded-lg border border-agency-bad-border bg-agency-bad-soft px-4 py-3 font-sans text-[13px] text-agency-bad">
          {error}{" "}
          <Link href={routes.clients} className="font-medium underline">
            Tilbage til Kunder
          </Link>
        </p>
      </div>
    );
  }

  if (dataSource === "database") {
    return (
      <div className="space-y-4">
        <ClientDetailHeader
          client={{
            id: clientSlug,
            name: "Indlæser…",
            industry: "",
            logo: "?",
            hue: 220,
            status: "active",
            health: "ok",
            lastActivity: "—",
          }}
          owner={null}
          trailing={
            <ReportPeriodPicker selection={selection} onSelectionChange={setSelection} />
          }
        />
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-skeleton" />
          <div className="h-40 animate-pulse rounded-2xl bg-skeleton" />
        </div>
      </div>
    );
  }

  return null;
}

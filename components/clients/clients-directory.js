"use client";

import { RetainerWithUpsell } from "@/components/clients/retainer-with-upsell";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useState } from "react";

import { ClientGridCard } from "@/components/clients/client-grid-card";
import { ClientLogo } from "@/components/clients/client-logo";
import { ClientsSummaryStrip } from "@/components/clients/clients-summary-strip";
import { DIRECTORY_COLUMN_HINTS, DirectoryColumnLabel } from "@/components/clients/directory-column-hint";
import { MetricHistoryHover } from "@/components/clients/metric-history-hover";
import { AdvancedFilterBar } from "@/components/crm/advanced-filter-bar";
import { DirectoryColumnFilter } from "@/components/crm/directory-column-filter";
import { CrmAvatar } from "@/components/crm/crm-avatar";
import { IndeksValue, LastActivityValue, NpsValue } from "@/components/clients/client-metric-cells";
import { StatusChip } from "@/components/crm/status-chip";
import {
  PulseIconChevronDown,
  PulseIconChevronRight,
  PulseIconGrid,
  PulseIconList,
  PulseIconSearch,
} from "@/components/pulse/pulse-icons";
import { PulseClientHoursMetric } from "@/components/pulse/pulse-hours-metric";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { CalcExplainPopover } from "@/components/crm/calc-explain-popover";
import {
  CLIENT_DIRECTORY_BUILTIN_PRESETS,
  PRESET_ACTIVE_ONLY,
  applyFilterRules,
  clientDirectoryAccessors,
  clientDirectoryFilterFields,
} from "@/lib/crm/advanced-filter";
import { buildCustomerEntities, customerHref } from "@/lib/crm/client-groups";
import { formatCurrencyCompact, formatHoursCompactDa, formatPercent } from "@/lib/crm/format-da";
import { DEFAULT_HOURLY_COST_DKK, resolveClientMargin } from "@/lib/crm/margin-calc";
import {
  ensureDemoClientFilterSeed,
  loadLastFilterState,
  saveLastFilterState,
} from "@/lib/crm/filter-presets";
import { usePulseDataOptional } from "@/components/pulse/pulse-data-context";
import { useDataSource } from "@/components/crm/use-data-source";
import { useDensity } from "@/components/theme/use-density";
import { CLIENTS as STATIC_CLIENTS, TEAM as STATIC_TEAM } from "@/lib/crm/static-data";
import { cn } from "@/lib/utils";

const CLIENTS_FILTER_SCOPE = "clients-directory";

const GRID_PULSE =
  "grid-cols-[minmax(200px,2.2fr)_minmax(88px,1.1fr)_minmax(72px,1fr)_minmax(120px,1.45fr)_minmax(52px,0.65fr)_minmax(72px,0.8fr)_minmax(56px,0.7fr)_40px]";
const GRID_FULL =
  "grid-cols-[minmax(160px,1.85fr)_minmax(68px,0.95fr)_minmax(76px,0.85fr)_minmax(64px,0.95fr)_minmax(44px,0.55fr)_minmax(64px,0.7fr)_minmax(52px,0.6fr)_minmax(72px,0.85fr)_36px]";

/**
 * @param {{
 *   variant?: 'pulse' | 'full';
 *   headingId?: string;
 *   toolbarTitle?: string;
 *   clients?: import('@/lib/crm/pulse-types').PulseClient[];
 *   team?: import('@/lib/crm/pulse-types').PulseTeamMember[];
 *   hoursColumnLabel?: string;
 *   showSummary?: boolean;
 * }} props
 */
export function ClientsDirectory({
  variant = "pulse",
  headingId,
  toolbarTitle = "Alle kunder",
  clients: clientsProp,
  team: teamProp,
  hoursColumnLabel,
  showSummary = false,
}) {
  const dataSource = useDataSource();
  const { data: session } = useSession();
  const isAdmin = session?.user?.isAdmin === true;
  const pulseCtx = usePulseDataOptional();
  const staticClients = dataSource === "demo" ? STATIC_CLIENTS : [];
  const staticTeam = dataSource === "demo" ? STATIC_TEAM : [];
  const CLIENTS = clientsProp ?? pulseCtx?.clients ?? staticClients;
  const TEAM = teamProp ?? pulseCtx?.team ?? staticTeam;
  const periodLabel = pulseCtx?.period?.label?.toLowerCase() ?? "denne måned";
  const resolvedHeadingId =
    headingId ?? (variant === "pulse" ? "pulse-clients-heading" : "clients-directory-heading");

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("name");
  const [density, setDensity] = useState("list");
  const [filterRules, setFilterRules] = useState(
    /** @type {import('@/lib/crm/advanced-filter').FilterRule[]} */ ([]),
  );
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const layoutDensity = useDensity();
  const showCvr = layoutDensity === "spacious";

  useEffect(() => {
    if (!isAdmin && filter === "unhealthy") setFilter("all");
  }, [isAdmin, filter]);

  useEffect(() => {
    const seeded = ensureDemoClientFilterSeed();
    const last = loadLastFilterState(CLIENTS_FILTER_SCOPE);
    if (last) {
      if (typeof last.q === "string") setQ(last.q);
      if (typeof last.quickFilter === "string") setFilter(last.quickFilter);
    }
    if (last?.rules?.length) {
      setFilterRules(Array.isArray(last.rules) ? last.rules : []);
    } else if (seeded?.activeRules?.length) {
      setFilterRules(seeded.activeRules);
    } else {
      // F5: hard default «Skjul stoppede» for alle (ikke kun demo-seed)
      setFilterRules(
        PRESET_ACTIVE_ONLY.rules.map((r) => ({
          ...r,
          id: `r_${Math.random().toString(36).slice(2, 10)}`,
        })),
      );
    }
    setFiltersHydrated(true);
  }, []);

  useEffect(() => {
    if (!filtersHydrated) return;
    saveLastFilterState(CLIENTS_FILTER_SCOPE, {
      rules: filterRules,
      quickFilter: filter,
      q,
    });
  }, [filtersHydrated, filterRules, filter, q]);

  // Kundegrupper (brands med samme CVR) vises som én kunde-række med udfoldelige brands.
  const customers = useMemo(() => buildCustomerEntities(CLIENTS), [CLIENTS]);
  const [expanded, setExpanded] = useState(() => new Set());
  const toggleExpanded = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const filterFields = useMemo(() => clientDirectoryFilterFields(TEAM), [TEAM]);
  const filterAccessors = useMemo(() => clientDirectoryAccessors(TEAM), [TEAM]);
  const unhealthyCount = useMemo(() => customers.filter((c) => c.health !== "ok").length, [customers]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let list = customers.filter((c) => {
      const industry = (c.industry ?? "").toLowerCase();
      const brandMatch = (c.brands ?? []).some(
        (b) => b.name.toLowerCase().includes(ql) || (b.industry ?? "").toLowerCase().includes(ql),
      );
      if (ql && !c.name.toLowerCase().includes(ql) && !industry.includes(ql) && !brandMatch) {
        return false;
      }
      if (isAdmin && filter === "unhealthy" && c.health === "ok") return false;
      if (filter === "over") {
        const budget = resolveClientMargin(c).budgetHours ?? c.hoursBudget;
        if (!(budget > 0) || c.hoursThisMonth <= budget) return false;
      }
      return true;
    });

    list = applyFilterRules(list, filterRules, filterAccessors, filterFields);

    list.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "da");
      if (sort === "retainer") return b.retainer - a.retainer;
      if (sort === "util") {
        const ab = resolveClientMargin(a).budgetHours ?? a.hoursBudget;
        const bb = resolveClientMargin(b).budgetHours ?? b.hoursBudget;
        const au = ab > 0 ? a.hoursThisMonth / ab : 0;
        const bu = bb > 0 ? b.hoursThisMonth / bb : 0;
        return bu - au;
      }
      return 0;
    });

    return list;
  }, [q, filter, sort, customers, isAdmin, filterRules, filterFields, filterAccessors]);

  const totals = useMemo(() => {
    const retainer = filtered.reduce((s, c) => s + (Number(c.retainer) || 0), 0);
    const hours = filtered.reduce((s, c) => s + (Number(c.hoursThisMonth) || 0), 0);
    const budget = filtered.reduce((s, c) => s + (Number(c.hoursBudget) || 0), 0);
    const upsell = filtered.reduce((s, c) => s + (Number(c.upsellMonth?.amount) || 0), 0);
    return { retainer, hours, budget, upsell, count: filtered.length };
  }, [filtered]);

  const gridCols = variant === "full" ? GRID_FULL : GRID_PULSE;
  const hoursLabel = hoursColumnLabel ?? "Timer denne md";
  const minW = variant === "full" ? "min-w-[920px]" : "min-w-[920px]";

  return (
    <div className="flex flex-col gap-[length:var(--ds-studio-stack)]">
      {showSummary ? <ClientsSummaryStrip customers={filtered} /> : null}
    <section className="tally-panel overflow-hidden" aria-labelledby={resolvedHeadingId}>
      <div className="flex flex-col gap-3 border-b border-border px-3 py-3 md:flex-row md:flex-wrap md:items-center md:gap-2 md:px-4">
        <h3 id={resolvedHeadingId} className="text-sm font-semibold tracking-[-0.02em] text-fg">
          {toolbarTitle}
        </h3>
        <span className="inline-flex h-[22px] items-center rounded-full border border-agency-brand-border bg-agency-brand-soft px-2 text-[11px] font-medium tabular-nums text-agency-brand">
          {filtered.length} af {customers.length}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-2 md:ml-auto md:flex-row md:items-center md:justify-end">
          <label className="relative flex min-w-0 max-w-[220px] flex-1 md:max-w-[240px]">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-quiet">
              <PulseIconSearch size={14} />
            </span>
            <input
              type="search"
              placeholder="Søg kunde…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={cn(
                "h-8 w-full rounded-full border border-border bg-surface-muted py-1 pl-9 pr-3",
                "text-[13px] text-fg placeholder:text-fg-quiet",
                "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
              )}
            />
          </label>

          <PulseSegmentedControl
            size="sm"
            active={filter}
            onChange={setFilter}
            tabs={[
              { id: "all", label: "Alle" },
              ...(isAdmin ? [{ id: "unhealthy", label: "Usunde", count: unhealthyCount }] : []),
              { id: "over", label: "Over budget" },
            ]}
          />

          <PulseSegmentedControl
            size="sm"
            active={density}
            onChange={setDensity}
            tabs={[
              { id: "list", label: "", icon: () => <PulseIconList size={12} /> },
              { id: "cards", label: "", icon: () => <PulseIconGrid size={12} /> },
            ]}
          />
        </div>

        <div className="w-full basis-full">
          <AdvancedFilterBar
            scope={CLIENTS_FILTER_SCOPE}
            fields={filterFields}
            rules={filterRules}
            onRulesChange={setFilterRules}
            builtinPresets={CLIENT_DIRECTORY_BUILTIN_PRESETS}
            defaultRules={PRESET_ACTIVE_ONLY.rules}
          />
        </div>
      </div>

      {density === "cards" ? (
        <div className="grid max-h-[80vh] gap-3 overflow-y-auto p-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] md:p-4">
          {filtered.map((c) => (
            <ClientGridCard key={c.id} client={c} variant={variant} />
          ))}
        </div>
      ) : (
        <div className="max-h-[80vh] overflow-x-auto overflow-y-auto">
          <div className={minW}>
            <div
              className={cn(
                "sticky top-0 z-10 grid gap-3 border-b border-border bg-surface-muted py-2 pl-7 pr-3",
                "text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft md:pl-8 md:pr-4",
                gridCols,
              )}
            >
              <DirectoryColumnLabel
                as="button"
                label="Kunde"
                hint={DIRECTORY_COLUMN_HINTS.kunde}
                className="flex items-center gap-1 text-left font-[inherit] text-[inherit] hover:text-fg"
                onClick={() => setSort("name")}
              >
                Kunde {sort === "name" ? <PulseIconChevronDown className="opacity-70" /> : null}
              </DirectoryColumnLabel>
              <DirectoryColumnFilter
                fieldId="owner"
                fields={filterFields}
                rules={filterRules}
                onRulesChange={setFilterRules}
              >
                <DirectoryColumnLabel label="Ejer" hint={DIRECTORY_COLUMN_HINTS.ejer} />
              </DirectoryColumnFilter>
              {variant === "full" ?
                <DirectoryColumnFilter
                  fieldId="status"
                  fields={filterFields}
                  rules={filterRules}
                  onRulesChange={setFilterRules}
                >
                  <DirectoryColumnLabel label="Status" hint={DIRECTORY_COLUMN_HINTS.status} />
                </DirectoryColumnFilter>
              : null}
              <DirectoryColumnLabel
                as="button"
                label="Retainer"
                hint={DIRECTORY_COLUMN_HINTS.retainer}
                className="text-left font-[inherit] text-[inherit] hover:text-fg"
                onClick={() => setSort("retainer")}
              />
              {variant !== "full" ? (
                <DirectoryColumnLabel
                  as="button"
                  label={hoursLabel}
                  hint={DIRECTORY_COLUMN_HINTS.timer}
                  className="text-left font-[inherit] text-[inherit] hover:text-fg"
                  onClick={() => setSort("util")}
                />
              ) : null}
              <DirectoryColumnFilter
                fieldId="margin"
                fields={filterFields}
                rules={filterRules}
                onRulesChange={setFilterRules}
              >
                <DirectoryColumnLabel label="Margin" hint={DIRECTORY_COLUMN_HINTS.margin} />
              </DirectoryColumnFilter>
              <DirectoryColumnFilter
                fieldId="nps"
                fields={filterFields}
                rules={filterRules}
                onRulesChange={setFilterRules}
              >
                <DirectoryColumnLabel label="Seneste NPS" hint={DIRECTORY_COLUMN_HINTS.nps} />
              </DirectoryColumnFilter>
              <DirectoryColumnFilter
                fieldId="indeks"
                fields={filterFields}
                rules={filterRules}
                onRulesChange={setFilterRules}
              >
                <DirectoryColumnLabel label="Indeks" hint={DIRECTORY_COLUMN_HINTS.indeks} />
              </DirectoryColumnFilter>
              {variant === "full" ? (
                <DirectoryColumnLabel
                  label="Seneste aktivitet"
                  hint={DIRECTORY_COLUMN_HINTS.aktivitet}
                  className="hidden sm:inline"
                />
              ) : null}
              <span />
            </div>

            {filtered.map((c, i) => {
              const isOpen = Boolean(c.isGroup) && (expanded.has(c.id) || q.trim().length > 0);
              const rowProps = { gridCols, variant, periodLabel, showCvr, team: TEAM };
              return (
                <div key={c.id} className={cn(i < filtered.length - 1 && "border-b border-border-soft")}>
                  <div className="flex items-stretch">
                    {c.isGroup ? (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Skjul" : "Vis"} brands for ${c.name}`}
                        onClick={() => toggleExpanded(c.id)}
                        className="flex w-7 shrink-0 items-center justify-center pl-1 text-fg-quiet hover:text-fg md:pl-2"
                      >
                        {isOpen ? <PulseIconChevronDown /> : <PulseIconChevronRight />}
                      </button>
                    ) : (
                      <span className="w-7 shrink-0 md:w-8" aria-hidden />
                    )}
                    <DirectoryRow client={c} {...rowProps} />
                  </div>
                  {isOpen ?
                    <div className="border-t border-border-soft bg-surface-muted/40">
                      {c.brands.map((b) => (
                        <div key={b.id} className="flex items-stretch">
                          <span className="w-7 shrink-0 md:w-8" aria-hidden />
                          <DirectoryRow client={b} nested {...rowProps} />
                        </div>
                      ))}
                    </div>
                  : null}
                </div>
              );
            })}

            {filtered.length > 0 ?
              <div
                className={cn(
                  "sticky bottom-0 z-10 grid gap-3 border-t border-border bg-surface-muted/95 py-2.5 pl-7 pr-3 backdrop-blur-sm md:pl-8 md:pr-4",
                  gridCols,
                )}
              >
                <div className="font-sans text-[12px] font-semibold text-fg">
                  Sum / total
                  <span className="ml-1.5 font-normal text-fg-quiet">({totals.count} kunder)</span>
                </div>
                <span />
                {variant === "full" ? <span /> : null}
                <span className="text-[12.5px] font-semibold tabular-nums text-fg">
                  {formatCurrencyCompact(totals.retainer)}
                  {totals.upsell !== 0 ?
                    <span className={cn("ml-1 font-normal", totals.upsell < 0 ? "text-agency-bad" : "text-fg-muted")}>
                      ({totals.upsell < 0 ? "−" : "+"}
                      {formatCurrencyCompact(Math.abs(totals.upsell))})
                    </span>
                  : null}
                </span>
                {variant !== "full" ?
                  <span className="text-[12px] font-semibold tabular-nums text-fg">
                    {totals.hours.toLocaleString("da-DK", { maximumFractionDigits: 1 })} t
                    <span className="ml-1 font-normal text-fg-quiet">
                      / {totals.budget.toLocaleString("da-DK", { maximumFractionDigits: 0 })}
                    </span>
                  </span>
                : null}
                <span />
                <span />
                <span />
                {variant === "full" ? <span className="hidden sm:inline" /> : null}
                <span />
              </div>
            : null}
          </div>
        </div>
      )}
    </section>
    </div>
  );
}

/**
 * @param {{
 *   client: Record<string, any>;
 *   nested?: boolean;
 *   gridCols: string;
 *   variant: 'pulse' | 'full';
 *   periodLabel: string;
 *   showCvr: boolean;
 *   team: import('@/lib/crm/pulse-types').PulseTeamMember[];
 * }} props
 */
function DirectoryRow({ client: c, nested = false, gridCols, variant, periodLabel, showCvr, team }) {
  const owner = team.find((t) => t.id === c.owner);

  return (
    <Link
      href={customerHref(c)}
      className={cn(
        "grid min-w-0 flex-1 gap-3 py-2 pr-3 text-left transition-colors hover:bg-surface-muted md:py-2.5 md:pr-4",
        gridCols,
      )}
    >
      <div className={cn("flex min-w-0 items-center gap-2.5", nested && "pl-3")}>
        <ClientLogo client={c} variant="solid" className="size-[26px] rounded-md text-[10.5px]" />
        <div className="min-w-0">
          <div className="truncate font-sans text-[13px] font-medium text-fg">{c.name}</div>
          <div className="truncate font-sans text-[11px] text-fg-quiet">
            {c.isGroup ?
              <span className="font-medium text-agency-brand">Kundegruppe · {c.groupSize} brands</span>
            : <>
                {showCvr && c.cvr ?
                  <>
                    <span className="tabular-nums">CVR {c.cvr}</span>
                    <span className="mx-1">·</span>
                  </>
                : null}
                {c.industry}
              </>
            }
          </div>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        {owner ?
          <>
            <CrmAvatar label={owner.avatar} src={owner.image} hue={owner.hue} className="size-5 text-[9px]" />
            <span className="truncate font-sans text-[12px] text-fg-muted">{owner.name}</span>
          </>
        : <span className="text-fg-quiet">—</span>}
      </div>

      {variant === "full" ?
        <div className="flex items-center">
          <StatusChip status={c.status} palette="agency" className="scale-95 origin-left" />
        </div>
      : null}

      <MetricHistoryHover clientId={c.id} metric="retainer" currency={c.currency} className="text-[12.5px] tabular-nums text-fg">
        <RetainerWithUpsell client={c} />
      </MetricHistoryHover>

      {variant !== "full" ?
        <PulseClientHoursMetric
          hoursThisMonth={c.hoursThisMonth}
          hoursBudget={c.hoursBudget}
          estimatedHoursOpen={c.estimatedHoursOpen}
          periodLabel={periodLabel}
          clientName={c.name}
          clientHref={customerHref(c)}
          utilBarClassName="max-w-[120px]"
        />
      : null}

      {(() => {
        const calc = resolveClientMargin(c);
        const m = calc.margin ?? c.monthlyProfitMargin ?? 0;
        return (
          <CalcExplainPopover
            title="Margin"
            formula="(retainer − timer × timepris) / retainer"
            rows={[
              {
                label: "Retainer (MRR)",
                value: formatCurrencyCompact(calc.retainer, c.currency ?? "DKK"),
              },
              { label: "Timer", value: `${formatHoursCompactDa(calc.hours)} t` },
              {
                label: "Timepris",
                value: `${DEFAULT_HOURLY_COST_DKK.toLocaleString("da-DK")} kr/t`,
              },
              {
                label: "Tidsomkostning",
                value: formatCurrencyCompact(calc.timeCost, c.currency ?? "DKK"),
              },
            ]}
            result={{ label: "Margin", value: formatPercent(m) }}
            note="Live beregnet. Hover historik via retainer/NPS-kolonner."
          >
            <MetricHistoryHover
              clientId={c.id}
              metric="margin"
              className={cn(
                "text-[12.5px] tabular-nums",
                m < 0 && "text-agency-bad",
                m >= 0 && m < 0.15 && "text-agency-warn",
                m >= 0.15 && "text-agency-ok",
              )}
            >
              {formatPercent(m)}
            </MetricHistoryHover>
          </CalcExplainPopover>
        );
      })()}

      <MetricHistoryHover clientId={c.id} metric="nps" className="text-[12.5px]">
        <NpsValue value={c.latestNps} />
      </MetricHistoryHover>

      <span className="text-[12.5px]">
        <IndeksValue
          value={c.indeks}
          status={c.indeksStatus}
          computedAt={c.indeksComputedAt}
          partial={c.indeksPartial}
        />
      </span>

      {variant === "full" ?
        <LastActivityValue
          activity={c.latestActivity}
          fallback={c.lastActivity}
          className="hidden truncate text-[11px] text-fg-muted sm:inline"
        />
      : null}

      <PulseIconChevronRight className="justify-self-end text-fg-quiet" />
    </Link>
  );
}
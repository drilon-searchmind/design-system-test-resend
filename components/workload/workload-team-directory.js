"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { CrmAvatar } from "@/components/crm/crm-avatar";
import { CrmHoverPopover } from "@/components/crm/crm-hover-popover";
import { PulseIconChevronDown, PulseIconSearch } from "@/components/pulse/pulse-icons";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { PulseUtilBar } from "@/components/pulse/pulse-util-bar";
import { LoadIndexFormulaHintContent } from "@/components/workload/load-index-formula-hint";
import { useDataSource } from "@/components/crm/use-data-source";
import { routes, workloadMemberHref } from "@/config/routes";
import { DEPARTMENTS as DEMO_DEPARTMENTS } from "@/lib/crm/static-data";
import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";
import { cn } from "@/lib/utils";

const GRID_WITH_HP =
  "grid-cols-[minmax(160px,1.4fr)_minmax(52px,0.45fr)_minmax(52px,0.45fr)_minmax(44px,0.38fr)_minmax(44px,0.38fr)_minmax(44px,0.38fr)_minmax(120px,0.95fr)_minmax(72px,0.6fr)]";
const GRID_NO_HP =
  "grid-cols-[minmax(160px,1.4fr)_minmax(52px,0.45fr)_minmax(52px,0.45fr)_minmax(44px,0.38fr)_minmax(44px,0.38fr)_minmax(120px,0.95fr)_minmax(72px,0.6fr)]";
const GRID = SHOW_TASK_PRIORITY ? GRID_WITH_HP : GRID_NO_HP;

const workloadHeaderHintClass =
  "font-[inherit] text-[inherit] underline decoration-dotted decoration-border/80 underline-offset-2 hover:text-fg";

/**
 * @param {{
 *   label: import('react').ReactNode;
 *   title: string;
 *   content?: import('react').ReactNode;
 *   children?: import('react').ReactNode;
 *   align?: "start" | "center";
 *   className?: string;
 * }} props
 */
function WorkloadHeaderHint({ label, title, content, children, align = "center", className }) {
  return (
    <CrmHoverPopover
      align={align}
      title={title}
      content={
        content ?? (
          <p className="font-sans text-[12px] leading-snug text-fg-muted">{children}</p>
        )
      }
      triggerClassName={cn(workloadHeaderHintClass, className)}
    >
      {label}
    </CrmHoverPopover>
  );
}

/**
 * @param {{
 *   rows: ReturnType<typeof import('@/lib/crm/workload-utils').buildTeamWorkloadRows>;
 *   departments?: { id: string; name: string; short: string; color: string }[];
 * }} props
 */
export function WorkloadTeamDirectory({ rows, departments }) {
  const dataSource = useDataSource();
  const searchParams = useSearchParams();
  const initialDept = searchParams.get("dept") ?? "all";

  const deptList =
    departments && departments.length > 0 ?
      departments
    : dataSource === "demo" ?
      DEMO_DEPARTMENTS.map((d) => ({ ...d, color: String(d.color) }))
    : [];

  const [q, setQ] = useState("");
  const [dept, setDept] = useState(initialDept);
  const [sort, setSort] = useState("load");

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (dept !== "all" && r.member.dept !== dept) return false;
      if (!ql) return true;
      const dep = deptList.find((d) => d.id === r.member.dept);
      const hay = [r.member.name, r.member.role, dep?.name, r.member.dept].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(ql);
    });
    list = [...list];
    list.sort((a, b) => {
      if (sort === "load") return b.loadIndex - a.loadIndex;
      if (sort === "open") return b.openCount - a.openCount;
      if (sort === "name") return a.member.name.localeCompare(b.member.name, "da");
      return 0;
    });
    return list;
  }, [q, sort, rows, deptList, dept]);

  return (
    <section className="tally-panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border px-3 py-3 md:flex-row md:flex-wrap md:items-center md:px-4">
        <div>
          <h2 className="font-sans text-sm font-semibold text-fg">Team-belægning</h2>
          <p className="mt-1 max-w-xl font-sans text-[11px] text-fg-muted">
            Belægningsindeks fra åbne opgaver og disciplintal. Klik på navnet for månedlig detaljevisning.
          </p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 md:max-w-none md:flex-row md:justify-end">
          <label className="relative flex min-w-0 max-w-[220px] flex-1 md:max-w-[260px]">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-quiet">
              <PulseIconSearch size={14} />
            </span>
            <input
              type="search"
              placeholder="Søg medarbejder…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={cn(
                "h-8 w-full rounded-md border border-border bg-surface-muted py-1 pl-9 pr-3",
                "font-sans text-[13px] text-fg placeholder:text-fg-quiet",
                "outline-none focus-visible:ring-2 focus-visible:ring-agency-brand",
              )}
            />
          </label>
          <PulseSegmentedControl
            size="sm"
            active={sort}
            onChange={setSort}
            tabs={[
              { id: "load", label: "Belægning" },
              { id: "open", label: "Åbne opgaver" },
              { id: "name", label: "Navn" },
            ]}
          />
        </div>
      </div>

      {deptList.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border-soft bg-surface-muted/30 px-3 py-2 md:px-4">
          <span className="mr-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Disciplin</span>
          <button
            type="button"
            onClick={() => setDept("all")}
            className={cn(
              "rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-medium transition-colors",
              dept === "all"
                ? "border-agency-brand-border bg-agency-brand-soft text-agency-brand"
                : "border-border bg-surface-card text-fg-muted hover:text-fg",
            )}
          >
            Alle
          </button>
          {deptList.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDept(d.id)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-medium transition-colors",
                dept === d.id
                  ? "border-agency-brand-border bg-agency-brand-soft text-agency-brand"
                  : "border-border bg-surface-card text-fg-muted hover:text-fg",
              )}
            >
              {d.short}
            </button>
          ))}
        </div>
      ) : null}

      <div className="max-h-[80vh] overflow-auto">
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div
              className={cn(
                "sticky top-0 z-10 grid gap-2 border-b border-border bg-surface-muted/95 px-3 py-2 backdrop-blur-sm",
                "text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft md:px-4",
                GRID,
              )}
            >
              <span>Medarbejder</span>
              <span>Afd.</span>
              <span>Uge h</span>
              <span className="inline-flex items-center justify-center gap-0.5">
                <WorkloadHeaderHint align="center" title="Åbne opgaver" className="inline-flex" label="Åbne">
                  Antal opgaver på personen der ikke er afsluttet.
                </WorkloadHeaderHint>
                <button
                  type="button"
                  className="text-fg-soft hover:text-fg"
                  aria-label="Sortér efter åbne opgaver"
                  onClick={() => setSort("open")}
                >
                  <PulseIconChevronDown className={cn("inline", sort === "open" ? "opacity-100" : "opacity-35")} />
                </button>
              </span>
              {SHOW_TASK_PRIORITY ?
                <WorkloadHeaderHint align="center" title="HP — høj prioritet" className="block text-center" label="HP">
                  Antal åbne opgaver med høj prioritet.
                </WorkloadHeaderHint>
              : null}
              <WorkloadHeaderHint
                align="center"
                title="Økr. — overskredet"
                className="block text-center"
                label="Økr."
              >
                Antal åbne opgaver hvor deadline er passeret.
              </WorkloadHeaderHint>
              <span className="inline-flex items-center gap-0.5">
                <WorkloadHeaderHint
                  align="start"
                  title="Index — belastning"
                  label="Index"
                  content={<LoadIndexFormulaHintContent />}
                />
                <button
                  type="button"
                  className="text-fg-soft hover:text-fg"
                  aria-label="Sortér efter belastningsindex"
                  onClick={() => setSort("load")}
                >
                  <PulseIconChevronDown className={cn("inline", sort === "load" ? "opacity-100" : "opacity-35")} />
                </button>
              </span>
              <WorkloadHeaderHint
                align="start"
                title="Belægning"
                className="hidden sm:inline"
                label="Belægning"
                content={<LoadIndexFormulaHintContent includeBarNote />}
              />
            </div>

            {filtered.map((r, i) => {
              const dep = deptList.find((d) => d.id === r.member.dept);
              return (
                <div
                  key={r.member.id}
                  className={cn(
                    "grid gap-2 border-b border-border-soft px-3 py-2 md:px-4 md:py-2.5",
                    GRID,
                    i === filtered.length - 1 && "border-0",
                    r.overdueCount > 0 && "bg-agency-bad-soft/15",
                    r.member.isMe && "bg-agency-brand-soft/10",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CrmAvatar
                      label={r.member.avatar}
                      src={r.member.image}
                      hue={r.member.hue}
                      className="size-8 text-[11px]"
                    />
                    <div className="min-w-0">
                      <Link
                        href={workloadMemberHref(r.member.id)}
                        className="block truncate font-sans text-[13px] font-semibold leading-tight text-fg hover:text-agency-brand"
                      >
                        {r.member.name}
                      </Link>
                      <div className="truncate font-sans text-[10px] text-fg-quiet">{r.member.role}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums" style={{ color: dep?.color }}>
                    {dep?.short ?? r.member.dept}
                  </span>
                  <span className="text-[11px] tabular-nums text-fg">{r.member.weeklyHours}</span>
                  <span className="text-[11px] tabular-nums text-fg">{r.openCount}</span>
                  {SHOW_TASK_PRIORITY ?
                    <span className="text-center text-[11px] tabular-nums text-fg">{r.highCount}</span>
                  : null}
                  <span
                    className={cn(
                      "text-center text-[11px] tabular-nums",
                      r.overdueCount > 0 ? "text-agency-bad" : "text-fg-muted",
                    )}
                  >
                    {r.overdueCount}
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums text-fg">{r.loadIndex}%</span>
                  <PulseUtilBar hours={r.loadIndex} budget={100} className="hidden max-w-[120px] self-center sm:block" />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <p className="font-sans text-[11px] text-fg-muted">
          {filtered.length} medarbejdere vist · klik på navn for detaljevisning.
        </p>
        <Link href={routes.team} className="font-sans text-[11px] font-medium text-agency-brand hover:underline">
          Team-hub →
        </Link>
      </div>
    </section>
  );
}

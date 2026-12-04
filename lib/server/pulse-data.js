import Client from "@/lib/db/models/client";
import Contract from "@/lib/db/models/contract";
import Department from "@/lib/db/models/department";
import NpsResponse from "@/lib/db/models/nps-response";
import { buildMrrBridge, deriveMrrByMonth, shiftMonthKey } from "@/lib/crm/pulse-kpi-utils";
import { lastMonths } from "@/lib/crm/month-series";
import PulseSnapshot from "@/lib/db/models/pulse-snapshot";
import { deptSoldMrr } from "@/lib/crm/dept-profitability";
import { summarizeUpsellsForMonth, monthKey } from "@/lib/crm/upsell-utils";
import Upsell from "@/lib/db/models/upsell";
import { mapUpsellDoc } from "@/lib/server/upsell-data";
import { apexIndeksFields } from "@/lib/crm/apex-indeks";
import { apexIndeksFieldsFromRow, loadApexIndeksForPulse } from "@/lib/server/apex-indeks-sync";
import { fetchAgencySettings } from "@/lib/server/agency-settings-data";
import { normalizeNpsDisplayScore } from "@/lib/server/client-detail-data";
import Task from "@/lib/db/models/task";
import TeamMember from "@/lib/db/models/team-member";
import TimeEntry from "@/lib/db/models/time-entry";
import { annotateClientsWithGroups, buildCustomerEntities } from "@/lib/crm/client-groups";
import { computeClientMargin } from "@/lib/crm/margin-calc";
import { mapClientForPulse } from "@/lib/crm/map-pulse-client";
import {
  buildContractRetainerSumByClientId,
  enrichClientRetainer,
  isContributingRetainerContract,
} from "@/lib/crm/retainer-utils";
import { TASK_TERMINAL_STATUSES } from "@/lib/crm/tasks-portfolio-filter";
import {
  endOfReportMonth,
  formatReportPeriodLabel,
  getDaysInMonth,
  isCurrentReportPeriod,
  normalizeReportPeriod,
  shiftReportPeriod,
  startOfReportMonth,
} from "@/lib/crm/report-period";
import { connectDb } from "@/lib/db/mongoose";
import { enrichMembersWithUserImages } from "@/lib/server/member-user-images";
import {
  buildTaskDepartmentLookup,
  effectiveTimeEntryDepartmentKey,
} from "@/lib/server/resolve-time-entry-department";
import { loadGroupNameMap } from "@/lib/server/client-group-members";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

function colorTokenToVar(token) {
  if (!token) return "var(--agency-dep-seo)";
  if (token.startsWith("#") || token.startsWith("oklch") || token.startsWith("rgb")) {
    return token;
  }
  if (token.startsWith("--")) return `var(${token})`;
  return `var(--${token})`;
}

/**
 * @param {Record<string, unknown>} doc
 */
function mapDepartment(doc) {
  const key = String(doc.key);
  const rawName = String(doc.name ?? "");
  // Canonical display names (Mongo may still say «Client Management»).
  const canonical =
    key === "clientMgmt" || /^client\s*management$/i.test(rawName) ? "Client Strategy"
    : rawName || key;
  return {
    id: key,
    name: canonical,
    color: colorTokenToVar(doc.colorToken ? String(doc.colorToken) : key),
    short: String(doc.shortLabel ?? canonical ?? key).slice(0, 4),
    capacity: typeof doc.capacityHours === "number" ? doc.capacityHours : 0,
  };
}

/**
 * @param {Record<string, unknown>} doc
 */
function mapTeamMember(doc) {
  const imageRaw = typeof doc.image === "string" ? doc.image.trim() : "";
  return {
    id: String(doc.key),
    name: String(doc.name),
    role: String(doc.roleTitle ?? ""),
    dept: String(doc.departmentKey ?? ""),
    avatar: String(doc.avatarInitials ?? doc.name?.toString().slice(0, 2).toUpperCase() ?? "?"),
    hue: typeof doc.hue === "number" ? doc.hue : 220,
    weeklyHours: typeof doc.weeklyHours === "number" ? doc.weeklyHours : 37,
    image: imageRaw || undefined,
  };
}

function roundHours(hours) {
  if (!Number.isFinite(hours)) return 0;
  return Math.round(hours * 100) / 100;
}

/** Live Apex-række hvis ClickUp-id matcher, ellers Mongo-fallback. */
function apexIndeksForClient(doc, apexByClickUp) {
  const cuId = doc.customerClickUpId != null ? String(doc.customerClickUpId).trim() : "";
  const live = cuId ? apexByClickUp.get(cuId) : undefined;
  return live ? apexIndeksFieldsFromRow(live) : apexIndeksFields(doc);
}

/**
 * @param {Record<string, unknown>[]} taskDocs
 * @param {Record<string, unknown>[]} clientDocs
 */
function buildTaskEstimateAggregates(taskDocs, clientDocs) {
  /** @type {Record<string, string>} */
  const clientIdToSlug = {};
  for (const c of clientDocs) {
    clientIdToSlug[String(c._id)] = String(c.slug ?? c._id);
  }

  /** @type {Record<string, number>} */
  const byClientSlug = {};
  /** @type {Record<string, number>} */
  const byDept = {};

  for (const t of Array.isArray(taskDocs) ? taskDocs : []) {
    const st = String(t.status ?? "");
    if (TASK_TERMINAL_STATUSES.includes(/** @type {(typeof TASK_TERMINAL_STATUSES)[number]} */ (st))) {
      continue;
    }
    const eh =
      typeof t.estimateHours === "number" && Number.isFinite(t.estimateHours) ? t.estimateHours : 0;
    if (eh <= 0) continue;

    const cid = t.clientId != null ? String(t.clientId) : "";
    const slug = cid ? clientIdToSlug[cid] : "";
    if (slug) byClientSlug[slug] = (byClientSlug[slug] ?? 0) + eh;

    const dept = typeof t.departmentKey === "string" ? t.departmentKey.trim() : "";
    if (dept) byDept[dept] = (byDept[dept] ?? 0) + eh;
  }

  for (const k of Object.keys(byClientSlug)) {
    byClientSlug[k] = roundHours(byClientSlug[k]);
  }
  for (const k of Object.keys(byDept)) {
    byDept[k] = roundHours(byDept[k]);
  }

  return { byClientSlug, byDept };
}

/**
 * @param {import('@/lib/crm/pulse-types').PulseClient[]} clients
 * @param {import('@/lib/crm/pulse-types').PulseDepartment[]} departments
 * @param {Record<string, number>} hoursByDept
 * @param {Record<string, number>} budgetByDept
 * @param {Record<string, number>} [estimatedHoursByDept]
 */
function buildDeptPerformance(clients, departments, hoursByDept, budgetByDept, estimatedHoursByDept = {}) {
  return departments.map((d) => {
    const sold = deptSoldMrr(clients, d.id);
    const revenue = sold.total;
    let budgetFromClientsSum = 0;
    for (const c of clients) {
      if (c.status !== "active") continue;
      budgetFromClientsSum += c.hoursBudget * ((c.allocation?.[d.id] ?? 0) / 100);
    }
    const hours = roundHours(hoursByDept[d.id] ?? 0);
    const budgetFromClients = budgetFromClientsSum > 0;
    const budget = Math.round(budgetFromClientsSum || d.capacity || 1);
    const util = budget > 0 ? hours / budget : 0;
    const estimatedHoursOpen = estimatedHoursByDept[d.id] ?? 0;
    return {
      dept: d.id,
      revenue: Math.round(revenue),
      soldMrrBreakdown: sold,
      hours,
      budget,
      util,
      budgetFromClients,
      ...(estimatedHoursOpen > 0 ? { estimatedHoursOpen } : {}),
    };
  });
}

/**
 * @param {import('@/lib/crm/pulse-types').PulseClient[]} clients
 */
function buildSmartAlerts(clients) {
  /** @type {import('@/lib/crm/pulse-types').PulseSmartAlert[]} */
  const alerts = [];
  let n = 0;
  for (const c of clients) {
    if (c.status !== "active") continue;
    const calc = computeClientMargin({
      retainer: c.retainer,
      hours: c.hoursThisMonth,
      hourlyRate: c.hourlyRate,
    });
    const budgetHours =
      calc.budgetHours != null && calc.budgetHours > 0 ? calc.budgetHours
      : typeof c.hoursBudget === "number" && c.hoursBudget > 0 ? c.hoursBudget
      : 0;
    if (budgetHours > 0 && c.hoursThisMonth > budgetHours * 1.05) {
      const pct = Math.round((c.hoursThisMonth / budgetHours - 1) * 100);
      alerts.push({
        id: `db-over-${n++}`,
        severity: pct > 20 ? "bad" : "warn",
        client: c.id,
        type: "overBudget",
        title: `${c.name} — ${pct}% over tidsbudget`,
        body: `${c.hoursThisMonth.toFixed(1)} / ${budgetHours.toFixed(1)} t (MRR-afledt) denne måned.`,
        age: "nu",
      });
    }
    if (calc.margin != null && calc.margin < 0.1 && calc.retainer > 0) {
      alerts.push({
        id: `db-margin-${n++}`,
        severity: calc.margin < 0 ? "bad" : "warn",
        client: c.id,
        type: "margin",
        title: `${c.name} — margin ${Math.round(calc.margin * 100)} %`,
        body: "Margin under 10 % ift. MRR og registreret tid.",
        age: "nu",
      });
    }
    if (c.health === "bad") {
      alerts.push({
        id: `db-health-bad-${n++}`,
        severity: "bad",
        client: c.id,
        type: "health",
        title: `${c.name} — kritisk sundhed`,
        body: "Kunden er markeret med kritisk sundhed i CRM.",
        age: "—",
      });
    } else if (c.health === "warn") {
      alerts.push({
        id: `db-health-warn-${n++}`,
        severity: "warn",
        client: c.id,
        type: "health",
        title: `${c.name} — advarsel`,
        body: "Kunden kræver opmærksomhed (sundhed: advarsel).",
        age: "—",
      });
    }
  }
  return alerts.slice(0, 12);
}

/**
 * @param {Record<string, unknown>[]} entries
 * @param {number} year
 * @param {number} month 1–12
 */
function buildUtilTrend(entries, year, month) {
  const daysInMonth = getDaysInMonth(year, month);
  const monthStart = startOfReportMonth(year, month);
  const monthEnd = endOfReportMonth(year, month);
  const byDay = /** @type {Record<number, { billable: number; overhead: number }>} */ ({});
  for (let d = 1; d <= daysInMonth; d++) {
    byDay[d] = { billable: 0, overhead: 0 };
  }
  for (const e of entries) {
    const workedAt = e.workedAt ? new Date(String(e.workedAt)) : null;
    if (!workedAt || workedAt < monthStart || workedAt >= monthEnd) continue;
    const day = workedAt.getDate();
    const hours = (Number(e.durationMinutes) || 0) / 60;
    if (e.billable === false) {
      byDay[day].overhead += hours;
    } else {
      byDay[day].billable += hours;
    }
  }
  return Array.from({ length: daysInMonth }, (_, i) => ({
    day: i + 1,
    billable: Math.round(byDay[i + 1].billable * 10) / 10,
    overhead: Math.round(byDay[i + 1].overhead * 10) / 10,
  }));
}

/**
 * @param {import('@/lib/crm/pulse-types').PulseClient[]} clients
 * @param {number} billableHoursMonth
 * @param {number} totalCapacityMonth
 * @param {number} overheadHours
 * @param {number} billableHoursPrev
 * @param {number} overheadHoursPrev
 * @param {number} totalCapacityPrev
 */
function buildAgencyMetrics(
  clients,
  billableHoursMonth,
  totalCapacityMonth,
  overheadHours,
  billableHoursPrev,
  overheadHoursPrev,
  totalCapacityPrev,
) {
  const active = clients.filter((c) => c.status === "active");
  const retainerMRR = active.reduce((s, c) => s + c.retainer, 0);
  const upsellMrr = active.reduce((s, c) => s + (c.upsellMonth?.amount ?? 0), 0);
  // Dec 2: live margin (retainer − timer × rate) / retainer — ikke kun stamdata-felt
  const margins = active
    .map((c) => computeClientMargin({
      retainer: c.retainer,
      hours: c.hoursThisMonth,
      hourlyRate: c.hourlyRate,
    }).margin)
    .filter((m) => typeof m === "number" && Number.isFinite(m));
  const avgMargin =
    margins.length > 0 ? margins.reduce((a, b) => a + b, 0) / margins.length : 0.25;
  const utilisation =
    totalCapacityMonth > 0 ? billableHoursMonth / totalCapacityMonth : 0;
  const utilisationPrev =
    totalCapacityPrev > 0 ? billableHoursPrev / totalCapacityPrev : 0;
  const totalHours = billableHoursMonth + overheadHours;
  const overheadPct = totalHours > 0 ? overheadHours / totalHours : 0;
  const totalHoursPrev = billableHoursPrev + overheadHoursPrev;
  const overheadPctPrev = totalHoursPrev > 0 ? overheadHoursPrev / totalHoursPrev : 0;

  return {
    retainerMRR,
    upsellMrr,
    retainerMRRPrev: Math.round(retainerMRR * 0.96),
    utilisation: Math.min(utilisation, 1.2),
    utilisationPrev: Math.min(utilisationPrev, 1.2),
    overheadPct,
    overheadPctPrev,
    billableHoursMonth: Math.round(billableHoursMonth),
    billableHoursPrev: Math.round(billableHoursPrev),
    avgMargin,
    avgMarginPrev: Math.max(0, avgMargin - 0.02),
    activeClients: active.length,
    healthyClients: active.filter((c) => c.health === "ok").length,
    warnClients: active.filter((c) => c.health === "warn").length,
    badClients: active.filter((c) => c.health === "bad").length,
  };
}

/**
 * 12-måneders serier til KPI-kortenes hover-graf, sidste punkt = den valgte måned (= kortets værdi).
 * Udnyttelse/overhead fra TimeEntry pr. måned; MRR og margin fra PulseSnapshot hvor det findes,
 * ellers MRR udledt af kundernes start/stop + MRR-stigninger + kontrakter. Måneder uden data = null.
 *
 * @param {{
 *   year: number;
 *   month: number;
 *   brandClients: import('@/lib/crm/pulse-types').PulseClient[];
 *   contractDocs: Record<string, unknown>[];
 *   clientsRaw: Record<string, unknown>[];
 *   totalCapacityMonth: number;
 *   snapScope: string;
 *   current: { retainerMRR: number; utilisation: number; overheadPct: number; avgMargin: number };
 * }} args
 * @returns {Promise<import('@/lib/crm/pulse-types').PulseKpiTrends | undefined>}
 */
async function buildKpiTrends(args) {
  const months = lastMonths(new Date(args.year, args.month - 1, 1));
  const yms = months.map((m) => m.key);
  const lastIdx = months.length - 1;

  const [hourBuckets, snapshots] = await Promise.all([
    args.clientsRaw.length ?
      TimeEntry.aggregate([
        {
          $match: {
            workedAt: { $gte: months[0].start, $lt: months[lastIdx].end },
            // aggregate() caster ikke strenge til ObjectId — brug de rå _id'er.
            clientId: { $in: args.clientsRaw.map((c) => c._id) },
          },
        },
        {
          $bucket: {
            groupBy: "$workedAt",
            boundaries: [...months.map((m) => m.start), months[lastIdx].end],
            default: "other",
            output: {
              billable: { $sum: { $cond: [{ $eq: ["$billable", false] }, 0, "$durationMinutes"] } },
              overhead: { $sum: { $cond: [{ $eq: ["$billable", false] }, "$durationMinutes", 0] } },
            },
          },
        },
      ])
    : Promise.resolve([]),
    PulseSnapshot.find({ ym: { $in: yms }, scope: args.snapScope }).select("ym mrr avgMargin").lean(),
  ]);

  /** @type {Map<number, { billable: number; overhead: number }>} */
  const minutesByStart = new Map();
  for (const b of hourBuckets) {
    if (!(b._id instanceof Date)) continue;
    minutesByStart.set(b._id.getTime(), { billable: Number(b.billable) || 0, overhead: Number(b.overhead) || 0 });
  }
  const snapByYm = new Map(snapshots.map((s) => [String(s.ym), s]));

  /** @type {Record<string, { value: number; ym: string }[]>} */
  const contractsByClientId = {};
  const slugById = new Map(args.clientsRaw.map((c) => [String(c._id), String(c.slug ?? c._id)]));
  for (const k of args.contractDocs) {
    if (!isContributingRetainerContract(k)) continue;
    const slug = slugById.get(String(k.clientId));
    const signed = k.signedAt ? new Date(String(k.signedAt)) : null;
    if (!slug || !signed || Number.isNaN(signed.getTime())) continue;
    const ym = `${signed.getFullYear()}-${String(signed.getMonth() + 1).padStart(2, "0")}`;
    (contractsByClientId[slug] ??= []).push({ value: Number(k.value) || 0, ym });
  }
  const derivedMrr = deriveMrrByMonth(args.brandClients, yms, contractsByClientId);

  const point = (/** @type {number} */ i, /** @type {number | null} */ value) => ({
    label: months[i].label,
    value,
  });

  return {
    mrr: months.map((m, i) => {
      if (i === lastIdx) return point(i, args.current.retainerMRR);
      const snap = snapByYm.get(m.key);
      return point(i, typeof snap?.mrr === "number" ? snap.mrr : derivedMrr[i]);
    }),
    utilisation: months.map((m, i) => {
      if (i === lastIdx) return point(i, args.current.utilisation);
      const mins = minutesByStart.get(m.start.getTime());
      if (!mins || mins.billable + mins.overhead <= 0 || args.totalCapacityMonth <= 0) return point(i, null);
      return point(i, Math.min(mins.billable / 60 / args.totalCapacityMonth, 1.2));
    }),
    overhead: months.map((m, i) => {
      if (i === lastIdx) return point(i, args.current.overheadPct);
      const mins = minutesByStart.get(m.start.getTime());
      const total = mins ? mins.billable + mins.overhead : 0;
      return point(i, mins && total > 0 ? mins.overhead / total : null);
    }),
    margin: months.map((m, i) => {
      if (i === lastIdx) return point(i, args.current.avgMargin);
      const snap = snapByYm.get(m.key);
      return point(i, typeof snap?.avgMargin === "number" ? snap.avgMargin : null);
    }),
  };
}

/**
 * @param {{ includeTest?: boolean; year?: number; month?: number; isAdmin?: boolean }} [opts]
 *   `isAdmin` ≠ true → sælgernavne på opsalg fjernes.
 */
export async function fetchPulseBundle(opts = {}) {
  const includeTest = Boolean(opts.includeTest);
  const { year, month } = normalizeReportPeriod(opts);
  const prev = shiftReportPeriod(year, month, -1);
  const monthStart = startOfReportMonth(year, month);
  const monthEnd = endOfReportMonth(year, month);
  const prevStart = startOfReportMonth(prev.year, prev.month);
  const rangeStart = prevStart;

  await connectDb();

  const entityFilter = buildIsTestQuery(includeTest ? "all" : "production");

  // Indeks hentes live fra Apex i parallelt med DB — ikke fra gammel Mongo-sync.
  const [departmentsRaw, clientsRaw, teamRaw, openTaskEstimatesRaw, groupNameByCvr, agencySettings, apexLive] =
    await Promise.all([
      Department.find(entityFilter).sort({ name: 1 }).lean(),
      Client.find(entityFilter).sort({ name: 1 }).lean(),
      TeamMember.find({ ...entityFilter, active: { $ne: false } }).sort({ name: 1 }).lean(),
      Task.find({
        ...entityFilter,
        status: { $nin: [...TASK_TERMINAL_STATUSES] },
        estimateHours: { $gt: 0 },
      })
        .select("clientId departmentKey estimateHours status")
        .lean(),
      loadGroupNameMap(entityFilter),
      fetchAgencySettings(),
      loadApexIndeksForPulse(),
    ]);
  const apexByClickUp = apexLive.byClickUpId;

  const clientIds = clientsRaw.map((c) => String(c._id));

  const contractDocs =
    clientsRaw.length ?
      await Contract.find({
        ...entityFilter,
        clientId: { $in: clientsRaw.map((c) => c._id) },
      })
        .select("clientId value status type signedAt")
        .lean()
    : [];
  const upsellDocs =
    clientsRaw.length ?
      await Upsell.find({ clientId: { $in: clientsRaw.map((c) => c._id) } })
        .sort({ soldAt: -1, createdAt: -1 })
        .lean()
    : [];
  /** @type {Record<string, import("@/lib/crm/upsell-utils").UpsellItem[]>} */
  const upsellsByClientId = {};
  const includeSeller = opts.isAdmin === true;
  for (const d of upsellDocs) {
    (upsellsByClientId[String(d.clientId)] ??= []).push(mapUpsellDoc(d, {}, { includeSeller }));
  }
  const periodKey = monthKey(year, month);

  const retainerSumByClientId = buildContractRetainerSumByClientId(
    /** @type {Record<string, unknown>[]} */ (contractDocs),
  );

  const entryFilter = {
    workedAt: { $gte: rangeStart, $lt: monthEnd },
    ...(clientIds.length ? { clientId: { $in: clientIds } } : { clientId: null }),
  };

  const entries = clientIds.length
    ? await TimeEntry.find(entryFilter).select("clientId departmentKey taskId durationMinutes billable workedAt").lean()
    : [];

  const taskDeptById = await buildTaskDepartmentLookup(entries, entityFilter);

  /** @type {Record<string, number>} */
  const hoursByClientId = {};
  /** @type {Record<string, number>} */
  const hoursByDept = {};
  let billableHoursMonth = 0;
  let overheadHoursMonth = 0;
  let billableHoursPrev = 0;
  let overheadHoursPrev = 0;

  for (const e of entries) {
    const hours = (Number(e.durationMinutes) || 0) / 60;
    const workedAt = e.workedAt ? new Date(String(e.workedAt)) : null;
    if (!workedAt) continue;

    const inMonth = workedAt >= monthStart && workedAt < monthEnd;
    const inPrev = workedAt >= prevStart && workedAt < monthStart;
    const cid = e.clientId ? String(e.clientId) : "";
    const dept = effectiveTimeEntryDepartmentKey(
      /** @type {Record<string, unknown>} */ (e),
      taskDeptById,
    );

    if (inMonth) {
      if (e.billable === false) overheadHoursMonth += hours;
      else billableHoursMonth += hours;
      if (cid) hoursByClientId[cid] = (hoursByClientId[cid] ?? 0) + hours;
      if (dept) hoursByDept[dept] = (hoursByDept[dept] ?? 0) + hours;
    } else if (inPrev) {
      if (e.billable === false) overheadHoursPrev += hours;
      else billableHoursPrev += hours;
    }
  }

  const departments = departmentsRaw.map(mapDepartment);
  const { byClientSlug: estimatedByClientSlug, byDept: estimatedHoursByDept } = buildTaskEstimateAggregates(
    openTaskEstimatesRaw,
    clientsRaw,
  );

  // Seneste NPS pr. kunde (nyeste svar først → første hit pr. klient vinder).
  /** @type {Record<string, number>} */
  const latestNpsByClientId = {};
  if (clientsRaw.length) {
    const npsDocs = await NpsResponse.find({ clientId: { $in: clientsRaw.map((c) => c._id) } })
      .sort({ respondedAt: -1 })
      .select("clientId score")
      .lean();
    for (const r of npsDocs) {
      const key = r.clientId ? String(r.clientId) : "";
      if (key && latestNpsByClientId[key] === undefined) {
        latestNpsByClientId[key] = normalizeNpsDisplayScore(Number(r.score));
      }
    }
  }

  const brandClients = clientsRaw.map((doc) => {
    const slug = String(doc.slug ?? doc._id);
    const base = mapClientForPulse(doc, hoursByClientId);
    const estimatedHoursOpen = estimatedByClientSlug[slug] ?? 0;
    const enriched = enrichClientRetainer(base, retainerSumByClientId[String(doc._id)] ?? 0);
    const latestNps = latestNpsByClientId[String(doc._id)];
    const upsells = (upsellsByClientId[String(doc._id)] ?? []).map((u) => ({
      ...u,
      clientId: slug,
      clientName: String(doc.name ?? ""),
    }));
    return {
      ...enriched,
      upsells,
      upsellMonth: summarizeUpsellsForMonth(upsells, periodKey),
      latestNps: latestNps ?? null,
      ...apexIndeksForClient(doc, apexByClickUp),
      // Kun registreret tid i perioden — ikke det gemte (seedede) Client.hoursThisMonth-felt.
      hoursThisMonth: roundHours(hoursByClientId[String(doc._id)] ?? 0),
      ...(estimatedHoursOpen > 0 ? { estimatedHoursOpen } : {}),
    };
  });

  // Brands med samme CVR markeres som kundegruppe (groupCvr/groupName/groupSize).
  const clients = annotateClientsWithGroups(brandClients, groupNameByCvr);

  const teamEnriched = await enrichMembersWithUserImages(teamRaw);
  const team = teamEnriched.map(mapTeamMember);
  const totalCapacityMonth = team.reduce((s, m) => s + m.weeklyHours * 4.33, 0);
  const totalCapacityPrev = totalCapacityMonth;

  const budgetByDept = Object.fromEntries(
    departments.map((d) => [d.id, d.capacity || 0]),
  );

  // Kundetal (aktive/sunde/...) tæller en kundegruppe som én kunde; MRR er den samme sum.
  const baseMetrics = buildAgencyMetrics(
    buildCustomerEntities(clients),
    billableHoursMonth,
    totalCapacityMonth,
    overheadHoursMonth,
    billableHoursPrev,
    overheadHoursPrev,
    totalCapacityPrev,
  );

  // Rigtig "forrige måned": gemt snapshot hvis det findes, ellers udledt af nye/churn/opsalg.
  const snapScope = includeTest ? "all" : "production";
  const kpiTrendsPromise = buildKpiTrends({
    year,
    month,
    brandClients,
    contractDocs: /** @type {Record<string, unknown>[]} */ (contractDocs),
    clientsRaw,
    totalCapacityMonth,
    snapScope,
    current: baseMetrics,
  }).catch(() => undefined);
  const prevSnap = await PulseSnapshot.findOne({ ym: shiftMonthKey(periodKey, -1), scope: snapScope })
    .select("mrr avgMargin")
    .lean();
  const mrrBridge = buildMrrBridge(clients, periodKey, typeof prevSnap?.mrr === "number" ? prevSnap.mrr : null);
  const agencyMetrics = {
    ...baseMetrics,
    retainerMRRPrev: Math.round(mrrBridge.start),
    avgMarginPrev: typeof prevSnap?.avgMargin === "number" ? prevSnap.avgMargin : null,
    overheadHoursMonth: Math.round(overheadHoursMonth),
  };

  // Gem/opdatér snapshot for indeværende måned, så næste måned har et rigtigt sammenligningsgrundlag.
  if (isCurrentReportPeriod(year, month)) {
    await PulseSnapshot.updateOne(
      { ym: periodKey, scope: snapScope },
      {
        $set: {
          mrr: baseMetrics.retainerMRR,
          upsellMrr: baseMetrics.upsellMrr,
          avgMargin: baseMetrics.avgMargin,
          activeClients: baseMetrics.activeClients,
        },
      },
      { upsert: true },
    )
      .exec()
      .catch(() => {});
  }

  const kpiTrends = await kpiTrendsPromise;

  return {
    source: /** @type {'database'} */ ("database"),
    period: {
      year,
      month,
      label: formatReportPeriodLabel(year, month),
      isCurrent: isCurrentReportPeriod(year, month),
    },
    agencyMetrics,
    mrrBridge,
    kpiTrends,
    clients,
    departments,
    deptPerformance: buildDeptPerformance(
      clients,
      departments,
      hoursByDept,
      budgetByDept,
      estimatedHoursByDept,
    ),
    utilTrend: buildUtilTrend(entries, year, month),
    smartAlerts: buildSmartAlerts(clients),
    team,
    agencySettings,
  };
}

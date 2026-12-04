import { monthKey, summarizeUpsellsForMonth } from "@/lib/crm/upsell-utils";
import Upsell from "@/lib/db/models/upsell";
import { mapUpsellDoc } from "@/lib/server/upsell-data";
import mongoose from "mongoose";

import { apexIndeksFields } from "@/lib/crm/apex-indeks";
import { resolveClientDomain } from "@/lib/crm/client-domain";
import {
  clientHealthScore,
  deriveClientLifecycleStatus,
  healthToneFromScore,
  latestNpsFromHistory,
} from "@/lib/crm/client-metrics";
import { computeClv } from "@/lib/crm/client-utils";
import { computeClientMargin } from "@/lib/crm/margin-calc";
import { resolveOneOffForMonth, shouldExpireOneOff } from "@/lib/crm/one-off-period";
import { mapClientForPulse } from "@/lib/crm/map-pulse-client";
import {
  enrichClientRetainer,
  sumContributingContractRetainer,
} from "@/lib/crm/retainer-utils";
import {
  endOfReportMonth,
  formatReportPeriodLabel,
  isCurrentReportPeriod,
  normalizeReportPeriod,
  startOfReportMonth,
} from "@/lib/crm/report-period";
import { lastMonths } from "@/lib/crm/month-series";
import Client from "@/lib/db/models/client";
import ClientDomain from "@/lib/db/models/client-domain";
import Contract from "@/lib/db/models/contract";
import Department from "@/lib/db/models/department";
import NpsResponse from "@/lib/db/models/nps-response";
import Task from "@/lib/db/models/task";
import TeamMember from "@/lib/db/models/team-member";
import TimeEntry from "@/lib/db/models/time-entry";
import { connectDb } from "@/lib/db/mongoose";
import {
  fetchClientActivityFeed,
  fetchLatestActivityByClientId,
} from "@/lib/server/client-activity-data";
import { resolveGroupContext } from "@/lib/server/client-group-members";
import { fetchClientNoteFeed } from "@/lib/server/client-notes-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";
import { enrichMembersWithUserImages, userImageByUserId } from "@/lib/server/member-user-images";

/** @param {unknown} contact */
export function embedContact(contact) {
  const c =
    /** @type {{
     *   name?: string;
     *   title?: string;
     *   email?: string;
     *   phone?: string;
     *   isPrimary?: boolean;
     *   linkedinUrl?: string;
     *   lastContactedAt?: Date | string;
     * } | undefined} */ (contact);
  if (!c || !String(c.name ?? "").trim()) return null;
  const last =
    c.lastContactedAt instanceof Date ? c.lastContactedAt
    : c.lastContactedAt ? new Date(String(c.lastContactedAt))
    : null;
  return {
    name: String(c.name ?? "—"),
    title: String(c.title ?? ""),
    email: String(c.email ?? ""),
    phone: String(c.phone ?? ""),
    isPrimary: Boolean(c.isPrimary),
    linkedinUrl: typeof c.linkedinUrl === "string" ? c.linkedinUrl : undefined,
    lastContactedAt: last && !Number.isNaN(last.getTime()) ? toIsoDateOnly(last) : undefined,
  };
}

/** @param {unknown} mapLike */
export function mapFromMaybeMap(mapLike) {
  if (!mapLike || typeof mapLike !== "object") return undefined;
  if (mapLike instanceof Map) return Object.fromEntries(mapLike);
  return /** @type {Record<string, unknown>} */ (mapLike);
}

/** @param {Date | string | undefined | null} d */
export function toIsoDateOnly(d) {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * @param {Record<string, unknown>[]} docs
 */
export function mapTeamMembers(docs) {
  return docs.map((doc) => {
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
  });
}

/** @param {Record<string, unknown>[]} clauses */
export function andQuery(...clauses) {
  const parts = clauses.filter((c) => c && typeof c === "object" && Object.keys(c).length > 0);
  if (!parts.length) return {};
  if (parts.length === 1) return /** @type {Record<string, unknown>} */ (parts[0]);
  return { $and: parts };
}

export function accountStatusFromContractStatus(status) {
  if (status === "active") return "active";
  if (status === "notice") return "active";
  return "paused";
}

const CONTRACT_KIND_DA = /** @type {Record<string, string>} */ ({
  retainer: "Retainer",
  project: "Projekt",
  one_off: "Engangs",
  subscription: "Abonnement",
});

/**
 * @param {string} raw
 */
export function normalizeTaskUiStatus(raw) {
  const s = String(raw ?? "todo");
  if (s === "cancelled") return "done";
  if (["todo", "doing", "review", "done", "blocked"].includes(s)) {
    return /** @type {'todo' | 'doing' | 'review' | 'done' | 'blocked'} */ (s);
  }
  return "todo";
}

/**
 * @param {import('@/lib/crm/pulse-types').PulseClient[]} clients
 */
export function buildAlertsForPortfolio(clients) {
  /** @type {import('@/lib/crm/pulse-types').PulseSmartAlert[]} */
  const alerts = [];
  let n = 0;
  for (const c of clients) {
    if (c.status !== "active") continue;
    // Dec 2: tidsbudget afledt af MRR ÷ timepris (fallback til hoursBudget)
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
        body: `${c.hoursThisMonth.toFixed(1)} / ${budgetHours.toFixed(1)} t (MRR-afledt) i perioden.`,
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
        body: "Margin under 10 % ift. MRR og registreret tid (mål: tocifret / 20 %+).",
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
 * Scale small integer NPS scores (e.g. 0–10) to match mock UI / KPI copy (0–100).
 * @param {number} score
 */
export function normalizeNpsDisplayScore(score) {
  const s = Number(score);
  if (!Number.isFinite(s)) return 0;
  return s <= 10 ? Math.round(s * 10) : Math.round(s);
}

/**
 * @param {{ clientKey: string; includeTest?: boolean; year?: number; month?: number; isAdmin?: boolean }} opts
 *   `isAdmin` ≠ true → sælgernavne på opsalg fjernes.
 */
export async function fetchClientDetailBundle(opts) {
  const includeTest = Boolean(opts.includeTest);
  const clientKey = String(opts.clientKey || "").trim();
  if (!clientKey) return { error: "Mangler kundenøgle", status: 400 };

  const { year, month } = normalizeReportPeriod(opts);

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");

  /** @type {Record<string, unknown>[]} */
  const slugOrId = [{ slug: clientKey }];
  if (mongoose.Types.ObjectId.isValid(clientKey)) {
    slugOrId.push({ _id: new mongoose.Types.ObjectId(clientKey) });
  }

  const clientDoc = await Client.findOne(
    andQuery(
      /** @type {Record<string, unknown>} */ ({ $or: slugOrId }),
      /** @type {Record<string, unknown>} */ (scope),
    ),
  ).lean();

  if (!clientDoc) return { error: "Ikke fundet", status: 404 };

  const mongoId = String(clientDoc._id);
  const slug = String(clientDoc.slug ?? mongoId);

  const monthStart = startOfReportMonth(year, month);
  const monthEnd = endOfReportMonth(year, month);

  /** @type {Record<string, number>} */
  const hoursMap = {};

  const teamQuery = andQuery(
    { active: { $ne: false } },
    /** @type {Record<string, unknown>} */ (scope),
  );

  const ownerKey = typeof clientDoc.ownerMemberKey === "string" ? clientDoc.ownerMemberKey : "";
  const ownerQuery = ownerKey
    ? andQuery({ key: ownerKey }, /** @type {Record<string, unknown>} */ (scope))
    : null;

  const clientScopeQuery = andQuery(
    { clientId: clientDoc._id },
    /** @type {Record<string, unknown>} */ (scope),
  );

  const trendMonths = lastMonths(monthStart, 12);
  const trendStart = trendMonths[0].start;
  const trendEnd = trendMonths[trendMonths.length - 1].end;

  const [
    entries,
    hoursByDeptRows,
    teamRaw,
    ownerDoc,
    contractDocs,
    tasksRaw,
    notes,
    npsRaw,
    domainRaw,
    upsellDocs,
    departmentDocs,
    hoursByMonth,
    tasksCreatedByMonth,
    npsByMonth,
    activityById,
    activityFeed,
  ] = await Promise.all([
    TimeEntry.find({
      clientId: clientDoc._id,
      workedAt: { $gte: monthStart, $lt: monthEnd },
      billable: { $ne: false },
    })
      .select("durationMinutes departmentKey")
      .lean(),
    TimeEntry.aggregate([
      {
        $match: {
          clientId: clientDoc._id,
          workedAt: { $gte: monthStart, $lt: monthEnd },
          billable: { $ne: false },
        },
      },
      {
        $group: {
          _id: { $ifNull: ["$departmentKey", ""] },
          minutes: { $sum: "$durationMinutes" },
        },
      },
    ]).exec(),
    TeamMember.find(teamQuery).sort({ name: 1 }).lean(),
    ownerQuery ? TeamMember.findOne(ownerQuery).lean() : Promise.resolve(null),
    Contract.find(clientScopeQuery).sort({ updatedAt: -1 }).limit(24).lean(),
    Task.find(clientScopeQuery).sort({ dueDate: 1 }).limit(300).lean(),
    fetchClientNoteFeed(clientDoc._id, { limit: 25, includeTest }),
    NpsResponse.find({ clientId: clientDoc._id }).sort({ respondedAt: -1 }).limit(24).lean(),
    ClientDomain.find({ clientId: clientDoc._id }).sort({ isPrimary: -1, domain: 1 }).lean(),
    Upsell.find({ clientId: clientDoc._id }).sort({ soldAt: -1, createdAt: -1 }).lean(),
    Department.find(/** @type {Record<string, unknown>} */ (scope)).select("key name shortLabel").lean(),
    TimeEntry.aggregate([
      {
        $match: {
          clientId: clientDoc._id,
          workedAt: { $gte: trendStart, $lt: trendEnd },
          billable: { $ne: false },
        },
      },
      { $group: { _id: monthBucket("$workedAt"), minutes: { $sum: "$durationMinutes" } } },
    ]).exec(),
    Task.aggregate([
      { $match: clientScopeQuery },
      { $addFields: { createdForTrend: { $ifNull: ["$clickUpCreatedAt", "$createdAt"] } } },
      { $match: { createdForTrend: { $gte: trendStart, $lt: trendEnd } } },
      { $group: { _id: monthBucket("$createdForTrend"), count: { $sum: 1 } } },
    ]).exec(),
    NpsResponse.aggregate([
      { $match: { clientId: clientDoc._id, respondedAt: { $gte: trendStart, $lt: trendEnd } } },
      { $group: { _id: monthBucket("$respondedAt"), avg: { $avg: "$score" } } },
    ]).exec(),
    fetchLatestActivityByClientId([/** @type {any} */ (clientDoc)]),
    fetchClientActivityFeed(clientDoc._id, {
      includeTest,
      limit: 120,
      commercialLog: Array.isArray(clientDoc.commercialLog) ? clientDoc.commercialLog : [],
    }),
  ]);

  let hoursThisPeriod = 0;
  for (const e of entries) {
    hoursThisPeriod += (Number(e.durationMinutes) || 0) / 60;
  }

  hoursMap[mongoId] = Math.round(hoursThisPeriod * 10) / 10;

  /** @type {Record<string, number>} */
  const hoursByDept = {};
  for (const row of Array.isArray(hoursByDeptRows) ? hoursByDeptRows : []) {
    const key = String(row._id ?? "").trim() || "andet";
    hoursByDept[key] = Math.round(((Number(row.minutes) || 0) / 60) * 10) / 10;
  }

  const periodYm = monthKey(year, month);
  if (shouldExpireOneOff(clientDoc, { year, month })) {
    await Client.updateOne(
      { _id: clientDoc._id },
      { $set: { oneOffWebAmount: null, oneOffWebMonth: null } },
    );
    clientDoc.oneOffWebAmount = null;
    clientDoc.oneOffWebMonth = null;
  }
  const oneOffResolved = resolveOneOffForMonth(clientDoc, periodYm);

  const pulseClient = mapClientForPulse(clientDoc, hoursMap);

  const teamEnriched = Array.isArray(teamRaw) ? await enrichMembersWithUserImages(teamRaw) : [];
  const team = mapTeamMembers(teamEnriched);

  let ownerPulse = null;
  if (ownerDoc) {
    const ownerImage =
      ownerDoc.userId != null ? await userImageByUserId(String(ownerDoc.userId)) : null;
    ownerPulse = mapTeamMembers([ownerImage ? { ...ownerDoc, image: ownerImage } : ownerDoc])[0];
  }

  const deptAssigneesMap = mapFromMaybeMap(clientDoc.deptAssignees);

  const staticRetainer =
    typeof clientDoc.retainerAmount === "number" ? clientDoc.retainerAmount : 0;
  const contractRetainerSum = sumContributingContractRetainer(
    /** @type {Record<string, unknown>[]} */ (Array.isArray(contractDocs) ? contractDocs : []),
  );
  const effectiveRetainer = staticRetainer + contractRetainerSum;

  const upsells = upsellDocs.map((d) =>
    mapUpsellDoc(d, { slug, name: String(clientDoc.name ?? "") }, { includeSeller: opts.isAdmin === true }),
  );

  const mappedDomains = Array.isArray(domainRaw)
    ? domainRaw.map((d) => ({
        id: typeof d.staticId === "string" ? d.staticId : String(d._id),
        clientId: slug,
        domain: String(d.domain ?? ""),
        locale: String(d.locale ?? ""),
        isPrimary: Boolean(d.isPrimary),
        cms: typeof d.cms === "string" ? d.cms : null,
      }))
    : [];

  /** @match static CLIENTS nested shape */
  const detailClient = enrichClientRetainer(
    {
      ...pulseClient,
      id: slug,
      upsells,
      upsellMonth: summarizeUpsellsForMonth(upsells, monthKey(year, month)),
    startedAt: toIsoDateOnly(clientDoc.startedAt) || "",
    renewalAt: toIsoDateOnly(clientDoc.renewalAt) || "",
    cvr: typeof clientDoc.cvr === "string" ? clientDoc.cvr : undefined,
    terminatedAt: toIsoDateOnly(clientDoc.terminatedAt) || undefined,
    serviceEndsAt: toIsoDateOnly(clientDoc.serviceEndsAt) || undefined,
    churnReason: Array.isArray(clientDoc.churnReason) ? clientDoc.churnReason.map(String) : [],
    churnNote: typeof clientDoc.churnNote === "string" ? clientDoc.churnNote : undefined,
    leadSource: typeof clientDoc.leadSource === "string" ? clientDoc.leadSource : undefined,
    googleDriveUrl: typeof clientDoc.googleDriveUrl === "string" ? clientDoc.googleDriveUrl : undefined,
    annualAdjustmentPct:
      typeof clientDoc.annualAdjustmentPct === "number" ? clientDoc.annualAdjustmentPct : undefined,
    lastContactedAt: toIsoDateOnly(clientDoc.lastContactedAt) || undefined,
    customerClickUpId:
      typeof clientDoc.customerClickUpId === "string" ? clientDoc.customerClickUpId : undefined,
    clickUpTaskName:
      typeof clientDoc.clickUpTaskName === "string" ? clientDoc.clickUpTaskName : undefined,
    marketingStartMrr:
      typeof clientDoc.marketingStartMrr === "number" ? clientDoc.marketingStartMrr : undefined,
    marketingUpsellMrr:
      typeof clientDoc.marketingUpsellMrr === "number" ? clientDoc.marketingUpsellMrr : undefined,
    agreementType: typeof clientDoc.agreementType === "string" ? clientDoc.agreementType : undefined,
    infoMd: typeof clientDoc.infoMd === "string" ? clientDoc.infoMd : "",
    deptAssignees: deptAssigneesMap ?? undefined,
    clv: computeClv({
      startedAt: toIsoDateOnly(clientDoc.startedAt) || "",
      terminatedAt: toIsoDateOnly(clientDoc.terminatedAt) || null,
      retainer: effectiveRetainer,
    }),
    domains: mappedDomains,
    primaryDomain:
      resolveClientDomain({
        domains: mappedDomains,
        clickUpTaskName:
          typeof clientDoc.clickUpTaskName === "string" ? clientDoc.clickUpTaskName : null,
      }) || undefined,
    primaryContact:
      embedContact(clientDoc.primaryContact) ?? {
        name: "Ingen primær kontakt registreret",
        title: "",
        email: "",
        phone: "",
      },
    secondaryContact: embedContact(clientDoc.secondaryContact) ?? undefined,
    /** @type {{ score: number; sentAt: string; respondedAt: string }[]} */
    npsHistory:
      Array.isArray(npsRaw)
        ? npsRaw.map((r) => {
            const responded = r.respondedAt ? new Date(String(r.respondedAt)) : null;
            const sent = r.sentAt ? new Date(String(r.sentAt)) : responded;
            return {
              score: normalizeNpsDisplayScore(Number(r.score)),
              sentAt: toIsoDateOnly(sent) || "",
              respondedAt: toIsoDateOnly(responded) || "",
              comment: typeof r.comment === "string" ? r.comment : "",
            };
          }).reverse()
        : [],
    npsInterval: String(clientDoc.npsInterval ?? "bimonthly"),
    hoursByDept,
    hourlyRate:
      typeof clientDoc.hourlyRate === "number" && Number.isFinite(clientDoc.hourlyRate) ?
        clientDoc.hourlyRate
      : undefined,
    /** Period-scoped engangs (0 uden for `oneOffWebMonth`) */
    oneOffWebAmount: oneOffResolved.amount,
    oneOffWebMonth: oneOffResolved.month ?? undefined,
    oneOffWebStored:
      typeof clientDoc.oneOffWebAmount === "number" ? clientDoc.oneOffWebAmount : 0,
    ...apexIndeksFields(clientDoc),
    },
    contractRetainerSum,
  );

  const latestNps = latestNpsFromHistory(detailClient.npsHistory);
  detailClient.latestNps = latestNps;
  const healthScore = clientHealthScore({
    indeks: detailClient.indeks,
    latestNps,
    hoursThisMonth: detailClient.hoursThisMonth,
    hoursBudget: detailClient.hoursBudget,
  });
  const healthTone = healthToneFromScore(healthScore);
  detailClient.health = healthTone ?? undefined;
  detailClient.healthCollecting = healthTone == null;
  detailClient.healthScore = healthScore;
  detailClient.status = deriveClientLifecycleStatus(detailClient);

  /** @type {Record<string, unknown> | undefined} */
  let primaryCtr;
  const cd = Array.isArray(contractDocs) ? contractDocs : [];
  primaryCtr = cd.find((c) => c.status === "active") ?? cd[0];

  const commercial =
    primaryCtr && typeof primaryCtr === "object"
      ? {
          id: primaryCtr.key ? String(primaryCtr.key) : String(primaryCtr._id),
          kind: primaryCtr.label
            ? String(primaryCtr.label)
            : CONTRACT_KIND_DA[String(primaryCtr.type)] ?? String(primaryCtr.type ?? "aftale"),
          monthlyValue: typeof primaryCtr.value === "number" ? primaryCtr.value : staticRetainer,
          currency: String(primaryCtr.currency ?? detailClient.currency),
          renewalAt: toIsoDateOnly(primaryCtr.renewalDate) || detailClient.renewalAt || "",
          accountStatus: accountStatusFromContractStatus(String(primaryCtr.status ?? "")),
          noticeDays:
            typeof primaryCtr.noticeDays === "number" && Number.isFinite(primaryCtr.noticeDays) ?
              primaryCtr.noticeDays
            : 90,
          documentUrl:
            typeof primaryCtr.documentUrl === "string" ? primaryCtr.documentUrl : undefined,
          signedBy: typeof primaryCtr.signedBy === "string" ? primaryCtr.signedBy : undefined,
          mongoId: String(primaryCtr._id),
          signedAt: toIsoDateOnly(primaryCtr.signedAt) || undefined,
          signedByName:
            typeof primaryCtr.signedByName === "string" ? primaryCtr.signedByName : undefined,
          signedByEmail:
            typeof primaryCtr.signedByEmail === "string" ? primaryCtr.signedByEmail : undefined,
          signedByTitle:
            typeof primaryCtr.signedByTitle === "string" ? primaryCtr.signedByTitle : undefined,
          signedByCompany:
            typeof primaryCtr.signedByCompany === "string" ? primaryCtr.signedByCompany : undefined,
          hasDocument:
            typeof primaryCtr.documentBodyMd === "string" && primaryCtr.documentBodyMd.trim().length > 0,
        }
      : null;

  /** @type {Record<string, string>} */
  const memberNameByKey = {};
  for (const m of Array.isArray(teamRaw) ? teamRaw : []) {
    const key = typeof m.key === "string" ? m.key.trim() : "";
    if (key) memberNameByKey[key] = typeof m.name === "string" ? m.name : key;
  }

  const taskObjectIds = (Array.isArray(tasksRaw) ? tasksRaw : [])
    .map((t) => t._id)
    .filter(Boolean);
  const taskIdStrs = taskObjectIds.map((id) => String(id));
  /** @type {Record<string, unknown>[]} */
  let taskTimeEntriesRaw = [];
  if (taskObjectIds.length) {
    taskTimeEntriesRaw = /** @type {Record<string, unknown>[]} */ (
      await TimeEntry.find({
        $or: [{ taskId: { $in: taskObjectIds } }, { taskKey: { $in: taskIdStrs } }],
      })
        .sort({ workedAt: -1 })
        .limit(2500)
        .lean()
    );
  }

  /** @type {Map<string, { id: string; at: string; dur: number; desc: string; memberKey?: string; memberName?: string }[]>} */
  const timeLogByTaskId = new Map();
  for (const e of taskTimeEntriesRaw) {
    const byOid = e.taskId != null ? String(e.taskId) : "";
    const byKey = typeof e.taskKey === "string" ? e.taskKey.trim() : "";
    const taskId = byOid || byKey;
    if (!taskId) continue;
    const worked = e.workedAt ? new Date(String(e.workedAt)) : null;
    if (!worked || Number.isNaN(worked.getTime())) continue;
    const hh = `${String(worked.getHours()).padStart(2, "0")}:${String(worked.getMinutes()).padStart(2, "0")}`;
    const day = `${String(worked.getDate()).padStart(2, "0")}.${String(worked.getMonth() + 1).padStart(2, "0")}.${worked.getFullYear()}`;
    const mk = typeof e.memberKey === "string" ? e.memberKey.trim() : "";
    const entry = {
      id: e._id != null ? String(e._id) : `${taskId}-${day}-${hh}`,
      at: `${day} kl. ${hh}`,
      dur: Number(e.durationMinutes) || 0,
      desc: typeof e.description === "string" ? e.description : "",
      ...(mk ? { memberKey: mk, memberName: memberNameByKey[mk] ?? mk } : {}),
    };
    const list = timeLogByTaskId.get(taskId);
    if (list) list.push(entry);
    else timeLogByTaskId.set(taskId, [entry]);
  }

  const tasks = tasksRaw.map((t) => {
    const id = String(t._id);
    const timeLog = timeLogByTaskId.get(id) ?? [];
    const loggedMinutes = timeLog.reduce((s, e) => s + (Number(e.dur) || 0), 0);
    return {
      id,
      title: String(t.title ?? "—"),
      status: normalizeTaskUiStatus(String(t.status)),
      priority: /** @type {'low'|'medium'|'high'} */ (String(t.priority ?? "medium")),
      dueDate: toIsoDateOnly(t.dueDate) || new Date().toISOString().slice(0, 10),
      dept: String(t.departmentKey ?? "").trim(),
      assigneeIds:
        Array.isArray(t.assigneeMemberKeys) && t.assigneeMemberKeys.length ?
          t.assigneeMemberKeys.map(String)
        : t.assigneeMemberKey ? [String(t.assigneeMemberKey)]
        : [],
      estimateHours: typeof t.estimateHours === "number" ? t.estimateHours : null,
      loggedMinutes,
      timeLog,
      isSubTask: Boolean(t.isSubTask),
      parentTaskId: t.parentTaskId ? String(t.parentTaskId) : "",
    };
  });

  const departments = (Array.isArray(departmentDocs) ? departmentDocs : []).map((d) => ({
    id: String(d.key),
    name: String(d.name ?? d.key),
    short: typeof d.shortLabel === "string" && d.shortLabel ? d.shortLabel : undefined,
  }));

  const trends = buildClientTrends({
    months: trendMonths,
    hoursByMonth,
    tasksCreatedByMonth,
    npsByMonth,
    clientDoc,
    contractDocs: Array.isArray(contractDocs) ? contractDocs : [],
    startedAt: clientDoc.startedAt,
  });

  const alerts = buildAlertsForPortfolio([pulseClient]);
  const group = await resolveGroupContext(
    clientDoc,
    /** @type {Record<string, unknown>} */ (scope),
  );

  /** @type {{ month: string; retainer: number; currency: string }[]} */
  const retainerHistory = [];
  if (detailClient.retainer > 0) {
    retainerHistory.push({
      month: formatReportPeriodLabel(year, month),
      retainer: detailClient.retainer,
      currency: detailClient.currency,
    });
  }

  return {
    source: /** @type {'database'} */ ("database"),
    period: {
      year,
      month,
      label: formatReportPeriodLabel(year, month),
      isCurrent: isCurrentReportPeriod(year, month),
    },
    client: detailClient,
    owner: ownerPulse,
    team,
    contract: commercial,
    commercialLog: (Array.isArray(clientDoc.commercialLog) ? clientDoc.commercialLog : [])
      .slice()
      .reverse()
      .map((e) => ({
        at: toIsoDateOnly(e.at) || "",
        by: typeof e.by === "string" ? e.by : "",
        note: typeof e.note === "string" ? e.note : "",
        changes: e.changes && typeof e.changes === "object" ? e.changes : {},
      })),
    notes,
    tasks,
    departments,
    trends,
    latestActivity: activityById.get(mongoId) ?? null,
    activityFeed: Array.isArray(activityFeed) ? activityFeed : [],
    alerts,
    retainerHistory,
    group,
    kpiTimerLabel: "Tid brugt",
  };
}

const SERVER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Mongo-udtryk "YYYY-MM" i serverens tidszone (matcher `monthKey()` i month-series). */
function monthBucket(dateExpr) {
  return { $dateToString: { format: "%Y-%m", date: dateExpr, timezone: SERVER_TZ } };
}

/**
 * 12-mdr. KPI-serier til hover-grafer på kundeview.
 * MRR rekonstrueres bagud: fast retainer ud fra `commercialLog` (fra/til) + signerede kontrakter pr. måned.
 * @param {{
 *   months: ReturnType<typeof lastMonths>;
 *   hoursByMonth: Array<{ _id: string; minutes: number }>;
 *   tasksCreatedByMonth: Array<{ _id: string; count: number }>;
 *   npsByMonth: Array<{ _id: string; avg: number }>;
 *   clientDoc: Record<string, any>;
 *   contractDocs: Record<string, any>[];
 *   startedAt?: unknown;
 * }} input
 */
function buildClientTrends({ months, hoursByMonth, tasksCreatedByMonth, npsByMonth, clientDoc, contractDocs, startedAt }) {
  const hours = new Map(hoursByMonth.map((r) => [r._id, (Number(r.minutes) || 0) / 60]));
  const created = new Map(tasksCreatedByMonth.map((r) => [r._id, Number(r.count) || 0]));
  const nps = new Map(npsByMonth.map((r) => [r._id, Number(r.avg)]));

  const log = (Array.isArray(clientDoc.commercialLog) ? clientDoc.commercialLog : [])
    .filter((e) => e?.changes?.retainerAmount && e.at)
    .map((e) => ({ at: new Date(e.at), from: e.changes.retainerAmount.from }))
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const currentBase = typeof clientDoc.retainerAmount === "number" ? clientDoc.retainerAmount : 0;
  const started = startedAt ? new Date(String(startedAt)) : null;

  const mrr = months.map((m) => {
    if (started && !Number.isNaN(started.getTime()) && started >= m.end) return { label: m.label, value: null };
    let base = currentBase;
    for (const e of log) {
      if (e.at >= m.end) base = typeof e.from === "number" ? e.from : 0;
    }
    const signedBefore = contractDocs.filter((c) => {
      const signed = c.signedAt ? new Date(String(c.signedAt)) : null;
      return !signed || signed < m.end;
    });
    return { label: m.label, value: Math.round(base + sumContributingContractRetainer(signedBefore)) };
  });

  const hoursSeries = months.map((m) => ({
    label: m.label,
    value: Math.round((hours.get(m.key) ?? 0) * 10) / 10,
  }));

  // Margin historik: kalibrér timekost ud fra nuværende margin + seneste md's MRR/timer,
  // og estimér margin pr. måned som (MRR − timer×timekost) / MRR. Sidste punkt = lagret margin.
  const rawMargin = typeof clientDoc.monthlyProfitMargin === "number" ? clientDoc.monthlyProfitMargin : null;
  const currentMargin =
    rawMargin == null || !Number.isFinite(rawMargin) ? null
    : rawMargin > 1 ? rawMargin / 100
    : rawMargin;
  const lastIdx = months.length - 1;
  const lastMrr = mrr[lastIdx]?.value;
  const lastHours = hoursSeries[lastIdx]?.value ?? 0;
  let impliedHourlyCost = /** @type {number | null} */ (null);
  if (
    currentMargin != null &&
    typeof lastMrr === "number" &&
    lastMrr > 0 &&
    lastHours > 0
  ) {
    impliedHourlyCost = (lastMrr * (1 - currentMargin)) / lastHours;
  }

  const margin = months.map((m, i) => {
    if (i === lastIdx && currentMargin != null) {
      return { label: m.label, value: Math.round(currentMargin * 1000) / 1000 };
    }
    const rev = mrr[i]?.value;
    const h = hoursSeries[i]?.value ?? 0;
    if (typeof rev !== "number" || rev <= 0) return { label: m.label, value: null };
    if (impliedHourlyCost == null) {
      return { label: m.label, value: currentMargin != null ? Math.round(currentMargin * 1000) / 1000 : null };
    }
    const ratio = (rev - h * impliedHourlyCost) / rev;
    return { label: m.label, value: Math.round(ratio * 1000) / 1000 };
  });

  return {
    hours: hoursSeries,
    tasksCreated: months.map((m) => ({ label: m.label, value: created.get(m.key) ?? 0 })),
    nps: months.map((m) => {
      const v = nps.get(m.key);
      return { label: m.label, value: typeof v === "number" && Number.isFinite(v) ? normalizeNpsDisplayScore(v) : null };
    }),
    mrr,
    margin,
  };
}

/** @param {unknown} occurred */
export function formatNoteAt(occurred) {
  if (!occurred) return "—";
  const d = occurred instanceof Date ? occurred : new Date(String(occurred));
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

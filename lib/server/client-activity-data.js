import mongoose from "mongoose";

import { taskHref, routes } from "@/config/routes";
import { formatActivityDuration } from "@/lib/crm/client-activity";
import { resolveClientDomain } from "@/lib/crm/client-domain";
import { TASK_STATUS_SECTION_LABELS } from "@/lib/crm/task-utils";
import Client from "@/lib/db/models/client";
import ClientDomain from "@/lib/db/models/client-domain";
import Contact from "@/lib/db/models/contact";
import Contract from "@/lib/db/models/contract";
import Note from "@/lib/db/models/note";
import NpsResponse from "@/lib/db/models/nps-response";
import Task from "@/lib/db/models/task";
import TaskComment from "@/lib/db/models/task-comment";
import TeamMember from "@/lib/db/models/team-member";
import TimeEntry from "@/lib/db/models/time-entry";
import Upsell from "@/lib/db/models/upsell";
import { connectDb } from "@/lib/db/mongoose";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

/** Opdateringer inden for dette vindue regnes som "samme hændelse" (fx import, oprettelse). */
const SAME_EVENT_MS = 2 * 60 * 1000;

const CONTRACT_STATUS_DA = /** @type {Record<string, string>} */ ({
  draft: "kladde",
  pending_signature: "sendt til underskrift",
  active: "aktiv",
  paused: "sat på pause",
  notice: "opsagt",
  ended: "udløbet",
});

/** @param {unknown} d */
function toDate(d) {
  if (!d) return null;
  const date = d instanceof Date ? d : new Date(String(d));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** @param {unknown} a @param {unknown} b */
function sameEvent(a, b) {
  const da = toDate(a);
  const db = toDate(b);
  return Boolean(da && db && Math.abs(da.getTime() - db.getTime()) < SAME_EVENT_MS);
}

/** @param {unknown} s @param {number} [max] */
function excerpt(s, max = 60) {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Seneste dokument pr. kunde i én aggregation (`$sort` + `$group`/`$first`).
 * @param {import('mongoose').Model<any>} model
 * @param {import('mongoose').Types.ObjectId[]} clientIds
 * @param {string} dateField
 * @param {Record<string, 1>} fields
 * @param {Record<string, unknown>[]} [prefix] ekstra stages før sortering (fx beregnet dato)
 */
function latestPerClient(model, clientIds, dateField, fields, prefix = []) {
  /** @type {Record<string, unknown>} */
  const group = { _id: "$clientId", at: { $first: `$${dateField}` } };
  for (const f of Object.keys(fields)) group[f] = { $first: `$${f}` };
  return model
    .aggregate([
      { $match: { clientId: { $in: clientIds } } },
      ...prefix,
      { $match: { [dateField]: { $ne: null } } },
      { $sort: { [dateField]: -1 } },
      { $group: group },
    ])
    .exec();
}

/**
 * ClickUp-import sætter `updatedAt` til importtidspunktet — brug i så fald opgavens egne datoer.
 * @type {Record<string, unknown>[]}
 */
const TASK_ACTIVITY_STAGES = [
  {
    $addFields: {
      importTouch: {
        $and: [
          { $ifNull: ["$clickUpImportedAt", false] },
          { $lt: [{ $abs: { $subtract: ["$updatedAt", "$clickUpImportedAt"] } }, SAME_EVENT_MS] },
        ],
      },
    },
  },
  {
    $addFields: {
      activityAt: {
        $cond: ["$importTouch", { $max: ["$completedAt", "$clickUpCreatedAt"] }, "$updatedAt"],
      },
    },
  },
];

/**
 * @param {Record<string, unknown>} row
 * @returns {import('@/lib/crm/client-activity').ClientActivity | null}
 */
function taskActivity(row) {
  const at = toDate(row.at);
  if (!at) return null;
  const title = excerpt(row.title, 56);
  const done = row.status === "done" || row.status === "cancelled";
  let verb = "Opgave opdateret";
  if (done && sameEvent(row.completedAt, at)) verb = "Opgave afsluttet";
  else if (sameEvent(row.createdAt, at) || sameEvent(row.clickUpCreatedAt, at)) verb = "Opgave oprettet";
  return { at: at.toISOString(), kind: "task", label: `${verb}: ${title}` };
}

/**
 * Seneste aktivitet af enhver art pr. kunde: opgaver, kommentarer, tid, noter, kontrakter,
 * opsalg, NPS-svar, kontakter og ændringer i aftalebeløb. Én aggregation pr. collection, parallelt.
 *
 * @param {Array<{ _id: import('mongoose').Types.ObjectId; commercialLog?: Array<{ at?: Date; note?: string }> }>} clientDocs
 * @returns {Promise<Map<string, import('@/lib/crm/client-activity').ClientActivity>>} nøgle = Mongo `_id` som string
 */
export async function fetchLatestActivityByClientId(clientDocs) {
  const ids = clientDocs.map((c) => c._id);
  /** @type {Map<string, import('@/lib/crm/client-activity').ClientActivity>} */
  const best = new Map();
  if (!ids.length) return best;

  /** @param {unknown} clientId @param {import('@/lib/crm/client-activity').ClientActivity | null} activity */
  const offer = (clientId, activity) => {
    if (!activity) return;
    const key = String(clientId);
    const prev = best.get(key);
    if (!prev || activity.at > prev.at) best.set(key, activity);
  };

  const [tasks, comments, entries, notes, contracts, upsells, nps, contacts] = await Promise.all([
    latestPerClient(
      Task,
      ids,
      "activityAt",
      { title: 1, status: 1, createdAt: 1, completedAt: 1, clickUpCreatedAt: 1 },
      TASK_ACTIVITY_STAGES,
    ),
    latestPerClient(TaskComment, ids, "createdAt", { taskId: 1, bodyText: 1 }),
    latestPerClient(TimeEntry, ids, "createdAt", { durationMinutes: 1, description: 1, taskId: 1 }),
    latestPerClient(Note, ids, "occurredAt", { type: 1, body: 1 }),
    latestPerClient(Contract, ids, "updatedAt", { status: 1, signedAt: 1, label: 1 }),
    latestPerClient(Upsell, ids, "createdAt", { description: 1 }),
    latestPerClient(NpsResponse, ids, "respondedAt", { score: 1 }),
    latestPerClient(Contact, ids, "updatedAt", { name: 1, createdAt: 1 }),
  ]);

  const taskIds = [
    ...new Set(
      [...comments, ...entries].map((r) => (r.taskId ? String(r.taskId) : "")).filter(Boolean),
    ),
  ];
  const taskTitleById = new Map(
    taskIds.length ?
      (await Task.find({ _id: { $in: taskIds } }).select("title").lean()).map((t) => [String(t._id), String(t.title ?? "")])
    : [],
  );

  for (const r of tasks) offer(r._id, taskActivity(r));
  for (const r of comments) {
    const at = toDate(r.at);
    const title = taskTitleById.get(String(r.taskId ?? ""));
    if (at) {
      offer(r._id, {
        at: at.toISOString(),
        kind: "comment",
        label: title ? `Kommentar på ${excerpt(title, 48)}` : `Kommentar: ${excerpt(r.bodyText, 48)}`,
      });
    }
  }
  for (const r of entries) {
    const at = toDate(r.at);
    if (!at) continue;
    const hours = (Number(r.durationMinutes) || 0) / 60;
    const title = taskTitleById.get(String(r.taskId ?? "")) || excerpt(r.description, 40);
    const amount = hours.toLocaleString("da-DK", { maximumFractionDigits: 1 });
    offer(r._id, { at: at.toISOString(), kind: "time", label: `${amount} t registreret${title ? ` på ${title}` : ""}` });
  }
  for (const r of notes) {
    const at = toDate(r.at);
    if (at) offer(r._id, { at: at.toISOString(), kind: "note", label: excerpt(r.body, 60) });
  }
  for (const r of contracts) {
    const at = toDate(r.at);
    if (!at) continue;
    const label =
      sameEvent(r.signedAt, at) ? "Kontrakt underskrevet"
      : `Kontrakt ${CONTRACT_STATUS_DA[String(r.status)] ?? "opdateret"}`;
    offer(r._id, { at: at.toISOString(), kind: "contract", label: r.label ? `${label} (${r.label})` : label });
  }
  for (const r of upsells) {
    const at = toDate(r.at);
    if (at) offer(r._id, { at: at.toISOString(), kind: "upsell", label: `Opsalg registreret: ${excerpt(r.description, 48)}` });
  }
  for (const r of nps) {
    const at = toDate(r.at);
    if (at) offer(r._id, { at: at.toISOString(), kind: "nps", label: `NPS-svar: ${Number(r.score)}/10` });
  }
  for (const r of contacts) {
    const at = toDate(r.at);
    if (!at) continue;
    const verb = sameEvent(r.createdAt, at) ? "Kontakt oprettet" : "Kontakt opdateret";
    offer(r._id, { at: at.toISOString(), kind: "contact", label: `${verb}: ${excerpt(r.name, 40)}` });
  }
  for (const c of clientDocs) {
    const log = Array.isArray(c.commercialLog) ? c.commercialLog : [];
    const last = log[log.length - 1];
    const at = toDate(last?.at);
    if (at) {
      offer(c._id, {
        at: at.toISOString(),
        kind: "commercial",
        label: last?.note ? `Aftalebeløb ændret: ${excerpt(last.note, 48)}` : "Aftalebeløb ændret",
      });
    }
  }

  return best;
}

/**
 * Supplerende felter til kundelisten (`/clients`): seneste aktivitet + primært domæne (favicon).
 * @param {{ includeTest?: boolean }} opts
 * @returns {Promise<{ bySlug: Record<string, { activity: import('@/lib/crm/client-activity').ClientActivity | null; primaryDomain: string }> }>}
 */
export async function fetchClientDirectoryMeta(opts = {}) {
  await connectDb();
  const scope = buildIsTestQuery(opts.includeTest ? "all" : "production");
  const clientDocs = await Client.find(scope).select("_id slug clickUpTaskName commercialLog").lean();
  const ids = clientDocs.map((c) => c._id);

  const [activityById, domainRows] = await Promise.all([
    fetchLatestActivityByClientId(/** @type {any[]} */ (clientDocs)),
    ClientDomain.aggregate([
      { $match: { clientId: { $in: ids } } },
      { $sort: { isPrimary: -1, domain: 1 } },
      { $group: { _id: "$clientId", domain: { $first: "$domain" }, isPrimary: { $first: "$isPrimary" } } },
    ]).exec(),
  ]);
  const domainById = new Map(domainRows.map((r) => [String(r._id), r]));

  /** @type {Record<string, { activity: import('@/lib/crm/client-activity').ClientActivity | null; primaryDomain: string }>} */
  const bySlug = {};
  for (const c of clientDocs) {
    const id = String(c._id);
    const dom = domainById.get(id);
    bySlug[String(c.slug ?? id)] = {
      activity: activityById.get(id) ?? null,
      primaryDomain: resolveClientDomain({
        domains: dom ? [{ domain: String(dom.domain ?? ""), isPrimary: Boolean(dom.isPrimary) }] : [],
        clickUpTaskName: typeof c.clickUpTaskName === "string" ? c.clickUpTaskName : null,
      }),
    };
  }
  return { bySlug };
}

/** @param {unknown} status */
function taskStatusDa(status) {
  const s = String(status ?? "");
  return TASK_STATUS_SECTION_LABELS[/** @type {keyof typeof TASK_STATUS_SECTION_LABELS} */ (s)] ?? s;
}

/** @param {Date | null} d */
function dateOnlyDa(d) {
  if (!d) return "";
  return d.toLocaleDateString("da-DK", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/**
 * Fuldt teknisk aktivitetslog for én kunde: opgaver, tid, kommentarer, noter,
 * kontrakter, opsalg, NPS, kontakter og aftaleændringer.
 *
 * @param {import('mongoose').Types.ObjectId | string} clientId
 * @param {{
 *   limit?: number;
 *   includeTest?: boolean;
 *   commercialLog?: Array<{ at?: Date | string; by?: string; note?: string; changes?: Record<string, unknown> }>;
 *   now?: Date;
 * }} [opts]
 * @returns {Promise<import('@/lib/crm/client-activity').ClientActivityEvent[]>}
 */
export async function fetchClientActivityFeed(clientId, opts = {}) {
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 300);
  const now = opts.now instanceof Date ? opts.now : new Date();

  await connectDb();

  /** @type {import('mongoose').Types.ObjectId | null} */
  let resolvedId = null;
  if (clientId instanceof mongoose.Types.ObjectId) {
    resolvedId = clientId;
  } else if (typeof clientId === "string" && mongoose.Types.ObjectId.isValid(clientId)) {
    resolvedId = new mongoose.Types.ObjectId(clientId);
  } else if (clientId && typeof clientId === "object" && "_bsontype" in /** @type {object} */ (clientId)) {
    resolvedId = /** @type {import('mongoose').Types.ObjectId} */ (clientId);
  }
  if (!resolvedId) return [];

  const scope = buildIsTestQuery(opts.includeTest ? "all" : "production");
  /** @type {Record<string, unknown>} */
  const clientMatch = { clientId: resolvedId };

  const [tasks, comments, entries, notes, contracts, upsells, nps, contacts] = await Promise.all([
    Task.find(clientMatch)
      .select(
        "title status priority dueDate estimateHours completedAt createdAt clickUpCreatedAt assigneeMemberKey assigneeMemberKeys createdByMemberKey closureSummary isSubTask parentTaskId",
      )
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean(),
    TaskComment.find({ ...clientMatch, ...scope })
      .select("taskId authorMemberKey bodyText createdAt")
      .sort({ createdAt: -1 })
      .limit(120)
      .lean(),
    TimeEntry.find(clientMatch)
      .select("taskId memberKey durationMinutes description workedAt createdAt billable source")
      .sort({ workedAt: -1 })
      .limit(120)
      .lean(),
    Note.find(clientMatch)
      .select("type body authorMemberKey authorName occurredAt taskId source")
      .sort({ occurredAt: -1 })
      .limit(80)
      .lean(),
    Contract.find(clientMatch)
      .select("status signedAt label updatedAt createdAt")
      .sort({ updatedAt: -1 })
      .limit(40)
      .lean(),
    Upsell.find(clientMatch)
      .select("description amount currency createdAt soldAt soldBy type")
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    NpsResponse.find(clientMatch)
      .select("score respondedAt comment")
      .sort({ respondedAt: -1 })
      .limit(40)
      .lean(),
    Contact.find(clientMatch)
      .select("name email title createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .limit(40)
      .lean(),
  ]);

  const taskIds = new Set();
  const memberKeys = new Set();
  for (const t of tasks) {
    if (t.assigneeMemberKey) memberKeys.add(String(t.assigneeMemberKey));
    if (Array.isArray(t.assigneeMemberKeys)) {
      for (const k of t.assigneeMemberKeys) if (k) memberKeys.add(String(k));
    }
    if (t.createdByMemberKey) memberKeys.add(String(t.createdByMemberKey));
  }
  for (const c of comments) {
    if (c.taskId) taskIds.add(String(c.taskId));
    if (c.authorMemberKey) memberKeys.add(String(c.authorMemberKey));
  }
  for (const e of entries) {
    if (e.taskId) taskIds.add(String(e.taskId));
    if (e.memberKey) memberKeys.add(String(e.memberKey));
  }
  for (const n of notes) {
    if (n.taskId) taskIds.add(String(n.taskId));
    if (n.authorMemberKey) memberKeys.add(String(n.authorMemberKey));
  }

  const missingTaskIds = [...taskIds].filter((id) => !tasks.some((t) => String(t._id) === id));
  const [extraTasks, memberDocs] = await Promise.all([
    missingTaskIds.length ?
      Task.find({ _id: { $in: missingTaskIds } }).select("title isSubTask parentTaskId").lean()
    : Promise.resolve([]),
    memberKeys.size ?
      TeamMember.find({ key: { $in: [...memberKeys] } }).select("key name").lean()
    : Promise.resolve([]),
  ]);

  const taskById = new Map([
    ...tasks.map((t) => [String(t._id), t]),
    ...extraTasks.map((t) => [String(t._id), t]),
  ]);
  const memberName = new Map(memberDocs.map((m) => [String(m.key), String(m.name ?? m.key)]));

  /** @param {unknown} key */
  const who = (key) => {
    const k = String(key ?? "").trim();
    if (!k) return "";
    return memberName.get(k) || k;
  };

  /** @param {Record<string, unknown>} t */
  function taskLink(t) {
    return taskHref({
      id: String(t._id),
      isSubTask: Boolean(t.isSubTask),
      parentTaskId: t.parentTaskId ? String(t.parentTaskId) : "",
    });
  }

  /** @type {import('@/lib/crm/client-activity').ClientActivityEvent[]} */
  const events = [];

  for (const t of tasks) {
    const title = excerpt(t.title, 72) || "Opgave";
    const created = toDate(t.clickUpCreatedAt) || toDate(t.createdAt);
    const completed = toDate(t.completedAt);
    const due = toDate(t.dueDate);

    const creator = who(t.createdByMemberKey);
    const assignees = [
      ...new Set(
        [
          ...(Array.isArray(t.assigneeMemberKeys) ? t.assigneeMemberKeys.map(String) : []),
          ...(t.assigneeMemberKey ? [String(t.assigneeMemberKey)] : []),
        ].filter(Boolean),
      ),
    ].map(who).filter(Boolean);
    const assigneeLabel = assignees.join(", ");

    if (created) {
      events.push({
        id: `task-c-${String(t._id)}`,
        at: created.toISOString(),
        kind: "task_created",
        title: `Opgave oprettet: ${title}`,
        detail: [creator ? `Oprettet af ${creator}` : null, assigneeLabel ? `Tildelt ${assigneeLabel}` : null]
          .filter(Boolean)
          .join(" · ") || undefined,
        actorName: creator || undefined,
        actorKey: t.createdByMemberKey ? String(t.createdByMemberKey) : undefined,
        targetName: assigneeLabel || undefined,
        href: taskLink(t),
        meta: [
          ...(creator ? [{ label: "Oprettet af", value: creator }] : []),
          ...(assigneeLabel ? [{ label: "Ansvarlig", value: assigneeLabel }] : []),
          { label: "Status", value: taskStatusDa(t.status) },
          ...(typeof t.estimateHours === "number" ?
            [{ label: "Estimat", value: `${Number(t.estimateHours).toLocaleString("da-DK")} t` }]
          : []),
          ...(due ? [{ label: "Deadline", value: dateOnlyDa(due) }] : []),
          ...(t.priority ? [{ label: "Prioritet", value: String(t.priority) }] : []),
        ],
      });
    }

    if (completed && (t.status === "done" || t.status === "cancelled")) {
      const doneKind = t.status === "cancelled" ? "task_cancelled" : "task_done";
      events.push({
        id: `task-d-${String(t._id)}`,
        at: completed.toISOString(),
        kind: doneKind,
        title:
          doneKind === "task_cancelled" ? `Opgave afbrudt: ${title}` : `Opgave afsluttet: ${title}`,
        detail:
          typeof t.closureSummary === "string" && t.closureSummary.trim() ?
            excerpt(t.closureSummary, 160)
          : assigneeLabel ? `Ansvarlig: ${assigneeLabel}`
          : undefined,
        actorName: assigneeLabel || undefined,
        href: taskLink(t),
        meta: [
          ...(assigneeLabel ? [{ label: "Ansvarlig", value: assigneeLabel }] : []),
          { label: "Status", value: taskStatusDa(t.status) },
          ...(due ? [{ label: "Deadline", value: dateOnlyDa(due) }] : []),
        ],
      });
    }

    const isOpen = t.status !== "done" && t.status !== "cancelled";
    if (isOpen && due && due.getTime() < now.getTime()) {
      events.push({
        id: `task-o-${String(t._id)}`,
        at: due.toISOString(),
        kind: "task_overdue",
        title: `Deadline overskredet: ${title}`,
        detail: assigneeLabel ? `Ansvarlig: ${assigneeLabel} · status ${taskStatusDa(t.status)}` : `Status: ${taskStatusDa(t.status)}`,
        targetName: assigneeLabel || undefined,
        href: taskLink(t),
        meta: [
          { label: "Deadline", value: dateOnlyDa(due) },
          { label: "Status", value: taskStatusDa(t.status) },
          ...(assigneeLabel ? [{ label: "Ansvarlig", value: assigneeLabel }] : []),
          {
            label: "Forsinkelse",
            value: `${Math.max(1, Math.round((now.getTime() - due.getTime()) / 86400000))} dage`,
          },
        ],
      });
    }

  }

  for (const c of comments) {
    const at = toDate(c.createdAt);
    if (!at) continue;
    const task = c.taskId ? taskById.get(String(c.taskId)) : null;
    const taskTitle = task ? excerpt(task.title, 56) : "";
    const author = who(c.authorMemberKey);
    events.push({
      id: `comment-${String(c._id)}`,
      at: at.toISOString(),
      kind: "comment",
      title: taskTitle ? `Kommentar på ${taskTitle}` : "Opgavekommentar",
      detail: excerpt(c.bodyText, 200) || undefined,
      actorName: author || undefined,
      actorKey: c.authorMemberKey ? String(c.authorMemberKey) : undefined,
      href: task ? taskLink(task) : undefined,
      meta: [
        ...(author ? [{ label: "Skrevet af", value: author }] : []),
        ...(taskTitle ? [{ label: "Opgave", value: taskTitle }] : []),
      ],
    });
  }

  for (const e of entries) {
    const at = toDate(e.workedAt) || toDate(e.createdAt);
    if (!at) continue;
    const mins = Number(e.durationMinutes) || 0;
    const task = e.taskId ? taskById.get(String(e.taskId)) : null;
    const taskTitle = task ? excerpt(task.title, 56) : excerpt(e.description, 40);
    const member = who(e.memberKey);
    const dur = formatActivityDuration(mins);
    events.push({
      id: `time-${String(e._id)}`,
      at: at.toISOString(),
      kind: "time",
      title: taskTitle ? `${dur} registreret på ${taskTitle}` : `${dur} registreret`,
      detail: typeof e.description === "string" && e.description.trim() ? excerpt(e.description, 160) : undefined,
      actorName: member || undefined,
      actorKey: e.memberKey ? String(e.memberKey) : undefined,
      href: `${routes.time}/${encodeURIComponent(String(e._id))}`,
      meta: [
        { label: "Varighed", value: dur },
        { label: "Fakturerbar", value: e.billable === false ? "Nej" : "Ja" },
        { label: "Kilde", value: e.source === "timer" ? "Stopur" : "Manuel" },
        ...(member ? [{ label: "Medarbejder", value: member }] : []),
        ...(taskTitle ? [{ label: "Opgave", value: taskTitle }] : []),
        { label: "Udført", value: dateOnlyDa(toDate(e.workedAt)) || "—" },
      ],
    });
  }

  for (const n of notes) {
    const at = toDate(n.occurredAt);
    if (!at) continue;
    const type = String(n.type ?? "note");
    const kind =
      type === "call" || type === "meeting" || type === "alert" ? type
      : "note";
    const author = who(n.authorMemberKey) || (typeof n.authorName === "string" ? n.authorName.trim() : "");
    const task = n.taskId ? taskById.get(String(n.taskId)) : null;
    events.push({
      id: `note-${String(n._id)}`,
      at: at.toISOString(),
      kind,
      title: excerpt(n.body, 90) || (ACTIVITY_KIND_LABELS_SAFE[kind] ?? kind),
      detail: String(n.body ?? "").trim().length > 90 ? excerpt(n.body, 220) : undefined,
      actorName: author || undefined,
      actorKey: n.authorMemberKey ? String(n.authorMemberKey) : undefined,
      href: task ? taskLink(task) : undefined,
      meta: [
        ...(author ? [{ label: "Af", value: author }] : []),
        ...(n.source ? [{ label: "Kilde", value: String(n.source) }] : []),
        ...(task ? [{ label: "Opgave", value: excerpt(task.title, 48) }] : []),
      ],
    });
  }

  for (const r of contracts) {
    const at = toDate(r.updatedAt) || toDate(r.createdAt);
    if (!at) continue;
    const label =
      sameEvent(r.signedAt, at) ? "Kontrakt underskrevet"
      : sameEvent(r.createdAt, at) ? "Kontrakt oprettet"
      : `Kontrakt ${CONTRACT_STATUS_DA[String(r.status)] ?? "opdateret"}`;
    events.push({
      id: `contract-${String(r._id)}-${at.getTime()}`,
      at: at.toISOString(),
      kind: "contract",
      title: r.label ? `${label}: ${excerpt(r.label, 48)}` : label,
      href: `${routes.contracts}/${encodeURIComponent(String(r._id))}`,
      meta: [
        { label: "Status", value: CONTRACT_STATUS_DA[String(r.status)] ?? String(r.status) },
        ...(toDate(r.signedAt) ? [{ label: "Underskrevet", value: dateOnlyDa(toDate(r.signedAt)) }] : []),
      ],
    });
  }

  for (const u of upsells) {
    const at = toDate(u.soldAt) || toDate(u.createdAt);
    if (!at) continue;
    const currency = typeof u.currency === "string" && u.currency.trim() ? u.currency.trim() : "DKK";
    events.push({
      id: `upsell-${String(u._id)}`,
      at: at.toISOString(),
      kind: "upsell",
      title: `Opsalg: ${excerpt(u.description, 72) || "Registreret"}`,
      actorName: typeof u.soldBy === "string" && u.soldBy.trim() ? u.soldBy.trim() : undefined,
      meta: [
        ...(typeof u.amount === "number" ?
          [{ label: "Beløb", value: `${Number(u.amount).toLocaleString("da-DK")} ${currency}` }]
        : []),
        ...(u.type ? [{ label: "Type", value: String(u.type) }] : []),
        ...(typeof u.soldBy === "string" && u.soldBy.trim() ? [{ label: "Solgt af", value: u.soldBy.trim() }] : []),
      ],
    });
  }

  for (const r of nps) {
    const at = toDate(r.respondedAt);
    if (!at) continue;
    events.push({
      id: `nps-${String(r._id)}`,
      at: at.toISOString(),
      kind: "nps",
      title: `NPS-svar: ${Number(r.score)}/10`,
      detail: typeof r.comment === "string" && r.comment.trim() ? excerpt(r.comment, 160) : undefined,
      href: routes.nps,
      meta: [{ label: "Score", value: `${Number(r.score)}/10` }],
    });
  }

  for (const c of contacts) {
    const updated = toDate(c.updatedAt);
    const created = toDate(c.createdAt);
    if (!updated && !created) continue;
    const isCreate = created && (!updated || sameEvent(created, updated));
    const at = /** @type {Date} */ (isCreate ? created : updated);
    events.push({
      id: `contact-${String(c._id)}-${at.getTime()}`,
      at: at.toISOString(),
      kind: "contact",
      title: `${isCreate ? "Kontakt oprettet" : "Kontakt opdateret"}: ${excerpt(c.name, 48)}`,
      detail: [c.title, c.email].filter(Boolean).map(String).join(" · ") || undefined,
      meta: [
        ...(c.title ? [{ label: "Titel", value: String(c.title) }] : []),
        ...(c.email ? [{ label: "E-mail", value: String(c.email) }] : []),
      ],
    });
  }

  const commercialLog = Array.isArray(opts.commercialLog) ? opts.commercialLog : [];
  for (let i = 0; i < commercialLog.length; i += 1) {
    const row = commercialLog[i];
    const at = toDate(row?.at);
    if (!at) continue;
    const changes = row?.changes && typeof row.changes === "object" ? row.changes : {};
    const changeBits = Object.entries(changes).map(([k, v]) => {
      if (!v || typeof v !== "object") return null;
      const from = "from" in v ? v.from : null;
      const to = "to" in v ? v.to : null;
      return `${k}: ${from ?? "—"} → ${to ?? "—"}`;
    }).filter(Boolean);
    events.push({
      id: `commercial-${at.getTime()}-${i}`,
      at: at.toISOString(),
      kind: "commercial",
      title: row?.note ? `Aftaleændring: ${excerpt(row.note, 72)}` : "Aftalebeløb ændret",
      detail: changeBits.length ? changeBits.join(" · ") : undefined,
      actorName: typeof row?.by === "string" && row.by.trim() ? row.by.trim() : undefined,
      meta: [
        ...(typeof row?.by === "string" && row.by.trim() ? [{ label: "Af", value: row.by.trim() }] : []),
        ...changeBits.slice(0, 4).map((bit) => ({ label: "Ændring", value: String(bit) })),
      ],
    });
  }

  return events.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit);
}

/** Local label map so we don't create a circular import issue at module init for notes. */
const ACTIVITY_KIND_LABELS_SAFE = /** @type {Record<string, string>} */ ({
  note: "Note",
  call: "Opkald",
  meeting: "Møde",
  alert: "Advarsel",
});


import mongoose from "mongoose";

import { resolveClientDomain } from "@/lib/crm/client-domain";
import Client from "@/lib/db/models/client";
import ClientDomain from "@/lib/db/models/client-domain";
import Task from "@/lib/db/models/task";
import { connectDb } from "@/lib/db/mongoose";
import { buildTaskWireRow, enrichTaskWireRowsWithParents } from "@/lib/server/tasks-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

/** @param {Record<string, unknown>[]} clauses */
function andQuery(...clauses) {
  const parts = clauses.filter((c) => c && typeof c === "object" && Object.keys(c).length > 0);
  if (!parts.length) return {};
  if (parts.length === 1) return /** @type {Record<string, unknown>} */ (parts[0]);
  return { $and: parts };
}

/**
 * All workspace tasks for calendar (not limited to report month).
 * @param {{ includeTest?: boolean; calendarUserId?: string }} opts
 */
export async function fetchAllTasksForCalendar(opts = {}) {
  const includeTest = Boolean(opts.includeTest);
  const calendarUserId =
    typeof opts.calendarUserId === "string" ? opts.calendarUserId.trim() : "";
  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");

  const tasksRaw = await Task.find(/** @type {Record<string, unknown>} */ (scope))
    .sort({ dueDate: 1, title: 1 })
    .lean();

  const taskDocs = Array.isArray(tasksRaw) ? tasksRaw : [];
  const ids = [...new Set(taskDocs.map((t) => String(t.clientId)))];
  if (!ids.length) return [];

  const clientDocs = await Client.find({
    _id: { $in: ids },
    ...scope,
  })
    .select("slug name logoInitials hue")
    .lean();

  /** @type {Record<string, Record<string, unknown>>} */
  const clientById = {};
  for (const c of Array.isArray(clientDocs) ? clientDocs : []) {
    clientById[String(c._id)] = /** @type {Record<string, unknown>} */ (c);
  }

  const oids = Object.keys(clientById)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (oids.length) {
    const domainRaw = await ClientDomain.find({ clientId: { $in: oids } })
      .sort({ isPrimary: -1, domain: 1 })
      .lean();
    /** @type {Map<string, Array<{ domain: string; isPrimary: boolean }>>} */
    const domainsByClient = new Map();
    for (const d of Array.isArray(domainRaw) ? domainRaw : []) {
      const id = String(d.clientId);
      const entry = { domain: String(d.domain ?? ""), isPrimary: Boolean(d.isPrimary) };
      const list = domainsByClient.get(id);
      if (list) list.push(entry);
      else domainsByClient.set(id, [entry]);
    }
    for (const [id, client] of Object.entries(clientById)) {
      const domains = domainsByClient.get(id) ?? [];
      client.domains = domains;
      client.primaryDomain =
        resolveClientDomain({
          domains,
          clickUpTaskName:
            typeof client.clickUpTaskName === "string" ? client.clickUpTaskName : null,
        }) || undefined;
    }
  }

  /** @type {ReturnType<typeof buildTaskWireRow>[]} */
  const built = [];
  for (const td of taskDocs) {
    const cd = clientById[String(td.clientId)];
    if (!cd) continue;
    built.push(
      buildTaskWireRow(td, cd, {
        calendarUserId: calendarUserId || undefined,
      }),
    );
  }

  return enrichTaskWireRowsWithParents(built, scope);
}

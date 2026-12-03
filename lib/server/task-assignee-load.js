/**
 * Simpel belastnings-check for en ansvarlig omkring en deadline (ikke AI).
 * Bruges som heads-up ved oprettelse/redigering — blokerer aldrig oprettelse.
 */

import mongoose from "mongoose";

import { TASK_TERMINAL_STATUSES } from "@/lib/crm/tasks-portfolio-filter";
import Task from "@/lib/db/models/task";
import TeamMember from "@/lib/db/models/team-member";
import { connectDb } from "@/lib/db/mongoose";
import { andQuery } from "@/lib/server/client-detail-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

const WINDOW_DAYS = 3;
/** Antal åbne opgaver i vinduet der udløser advarsel. */
const WARN_OPEN_COUNT = 4;
/** Estimerede timer i vinduet der udløser advarsel. */
const WARN_ESTIMATE_HOURS = 16;

/**
 * @param {string} iso YYYY-MM-DD
 * @param {number} deltaDays
 */
function shiftIsoDate(iso, deltaDays) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * @param {{
 *   memberKey: string;
 *   dueDate: string;
 *   includeTest?: boolean;
 *   excludeTaskId?: string;
 * }} input
 */
export async function checkAssigneeLoad(input) {
  const memberKey = String(input.memberKey ?? "").trim();
  const dueDate = String(input.dueDate ?? "").trim().slice(0, 10);
  if (!memberKey || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { error: "Angiv ansvarlig og gyldig deadline", status: 400 };
  }

  await connectDb();
  const scope = buildIsTestQuery(input.includeTest ? "all" : "production");

  const member = await TeamMember.findOne(
    /** @type {Record<string, unknown>} */ (andQuery(scope, { key: memberKey, active: { $ne: false } })),
  )
    .select("key name")
    .lean();
  if (!member) return { error: "Medarbejder ikke fundet", status: 404 };

  const fromIso = shiftIsoDate(dueDate, -WINDOW_DAYS);
  const toIso = shiftIsoDate(dueDate, WINDOW_DAYS);
  if (!fromIso || !toIso) return { error: "Ugyldig deadline", status: 400 };

  const from = new Date(`${fromIso}T00:00:00`);
  const to = new Date(`${toIso}T23:59:59.999`);

  /** @type {Record<string, unknown>} */
  const match = andQuery(scope, {
    status: { $nin: [...TASK_TERMINAL_STATUSES] },
    dueDate: { $gte: from, $lte: to },
    $or: [{ assigneeMemberKey: memberKey }, { assigneeMemberKeys: memberKey }],
  });

  const exclude = String(input.excludeTaskId ?? "").trim();
  if (exclude && mongoose.Types.ObjectId.isValid(exclude)) {
    match._id = { $ne: new mongoose.Types.ObjectId(exclude) };
  }

  const tasks = await Task.find(match)
    .select("title dueDate estimateHours priority status")
    .sort({ dueDate: 1 })
    .limit(40)
    .lean();

  const openCount = tasks.length;
  let estimateHours = 0;
  for (const t of tasks) {
    if (typeof t.estimateHours === "number" && Number.isFinite(t.estimateHours)) {
      estimateHours += t.estimateHours;
    }
  }

  const overloaded = openCount >= WARN_OPEN_COUNT || estimateHours >= WARN_ESTIMATE_HOURS;
  const name = typeof member.name === "string" && member.name.trim() ? member.name.trim() : memberKey;

  /** @type {string | null} */
  let warning = null;
  if (overloaded) {
    const bits = [];
    if (openCount >= WARN_OPEN_COUNT) bits.push(`${openCount} åbne opgaver`);
    if (estimateHours >= WARN_ESTIMATE_HOURS) {
      bits.push(`${estimateHours.toLocaleString("da-DK", { maximumFractionDigits: 1 })} t estimeret`);
    }
    warning =
      `${name} har allerede ${bits.join(" og ")} med deadline ±${WINDOW_DAYS} dage omkring ${dueDate}. ` +
      `Overvej at rykke deadline, sænke prioritet eller sende en notits om at denne opgave bør prioriteres.`;
  }

  return {
    ok: true,
    memberKey,
    memberName: name,
    dueDate,
    windowDays: WINDOW_DAYS,
    openCount,
    estimateHours,
    overloaded,
    warning,
    sampleTitles: tasks.slice(0, 5).map((t) => String(t.title ?? "")),
  };
}

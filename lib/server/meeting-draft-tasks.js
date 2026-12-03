/**
 * Suggest CRM tasks from a meeting draft via Claude (Brand Core model),
 * then create only the tasks the user confirmed.
 */

import mongoose from "mongoose";

import { fetchAgencySettings } from "@/lib/server/agency-settings-data";
import { getMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { createTaskMongo } from "@/lib/server/tasks-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";
import Client from "@/lib/db/models/client";
import Department from "@/lib/db/models/department";
import TeamMember from "@/lib/db/models/team-member";
import { connectDb } from "@/lib/db/mongoose";
import { callClaudeJson, resolveTovModel } from "@/lib/tov/anthropic";

const PRIOS = /** @type {const} */ (["high", "medium", "low"]);

const SUGGEST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tasks"],
  properties: {
    tasks: {
      type: "array",
      description: "Højst 12 opgaver",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "title",
          "description",
          "assigneeMemberKey",
          "departmentKey",
          "priority",
          "dueInDays",
          "rationale",
          "canBundleWith",
        ],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          assigneeMemberKey: {
            type: ["string", "null"],
            description: "Team-member key from roster, or null",
          },
          departmentKey: {
            type: ["string", "null"],
            description: "Department key from roster, or null",
          },
          priority: { type: "string", enum: ["high", "medium", "low"] },
          dueInDays: {
            type: "integer",
            description: "Days until due date, integer from 0 to 90",
          },
          rationale: { type: "string" },
          canBundleWith: {
            type: "array",
            items: { type: "integer" },
            description: "0-based indices of other tasks in this array that could be one task",
          },
        },
      },
    },
  },
};

/** @param {unknown} id */
function asObjectId(id) {
  const s = String(id ?? "").trim();
  if (!s || !mongoose.Types.ObjectId.isValid(s)) return null;
  return new mongoose.Types.ObjectId(s);
}

/**
 * @param {boolean} includeTest
 */
async function loadRoster(includeTest) {
  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const [members, departments] = await Promise.all([
    TeamMember.find({ ...scope, active: { $ne: false } })
      .select("key name roleTitle departmentKey")
      .sort({ name: 1 })
      .lean(),
    Department.find(scope).select("key name").sort({ name: 1 }).lean(),
  ]);
  return {
    members: members.map((m) => ({
      key: String(m.key ?? ""),
      name: String(m.name ?? ""),
      roleTitle: typeof m.roleTitle === "string" ? m.roleTitle : "",
      departmentKey: typeof m.departmentKey === "string" ? m.departmentKey : "",
    })),
    departments: departments.map((d) => ({
      key: String(d.key ?? ""),
      name: String(d.name ?? d.key ?? ""),
    })),
  };
}

/**
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 * @param {unknown} [rawBody]
 */
export async function suggestTasksFromMeetingDraft(session, includeTest, draftId, rawBody) {
  const draftResult = await getMeetingDraft(session, includeTest, draftId);
  if (draftResult.error) return draftResult;

  const draft = draftResult.draft;
  const body = rawBody && typeof rawBody === "object" ? /** @type {Record<string, unknown>} */ (rawBody) : {};
  const noteText = String(body.body ?? draft.body ?? "").trim();
  if (!noteText) return { error: "Kladde-body er tom", status: 400 };
  if (noteText.length < 40) {
    return { error: "Noten er for kort til at udlede action points", status: 400 };
  }

  const clientId = String(body.clientId ?? draft.clientId ?? draft.suggestedClientId ?? "").trim();
  if (!clientId) {
    return { error: "Vælg en kunde før du foreslår opgaver", status: 400 };
  }

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const clientOid = asObjectId(clientId);
  const client =
    clientOid ?
      await Client.findOne({ _id: clientOid, ...scope }).select("name slug").lean()
    : await Client.findOne({ slug: clientId, ...scope }).select("name slug").lean();
  if (!client) return { error: "Kunde ikke fundet", status: 404 };

  const roster = await loadRoster(includeTest);
  const memberKeys = new Set(roster.members.map((m) => m.key).filter(Boolean));
  const deptKeys = new Set(roster.departments.map((d) => d.key).filter(Boolean));

  const settings = await fetchAgencySettings();
  const model = resolveTovModel(settings.brandCoreModel).id;

  const rosterBlock = roster.members
    .map(
      (m) =>
        `- key=${m.key} | ${m.name}${m.roleTitle ? ` (${m.roleTitle})` : ""}${m.departmentKey ? ` | afd=${m.departmentKey}` : ""}`,
    )
    .join("\n");
  const deptBlock = roster.departments.map((d) => `- ${d.key}: ${d.name}`).join("\n");

  const system = [
    "Du er Searchminds CRM-assistent. Ud fra mødenoter udleder du konkrete action points som CRM-opgaver.",
    "Skriv på dansk. Kun reelle opgaver med en tydelig handling. Spring småsnak, status og allerede færdige ting over.",
    "Returnér højst 12 opgaver (prioritér de vigtigste hvis der er flere).",
    "Match ansvarlige til teamlisten via assigneeMemberKey (brug kun nøgler fra listen; ellers null).",
    "departmentKey skal være fra afdelingslisten eller null.",
    "canBundleWith: indekser (0-baseret) på andre opgaver i samme svar der naturligt kunne være én samlet opgave.",
    "Titler korte og handlingsorienterede. description: 1–4 sætninger med kontekst fra mødet.",
  ].join(" ");

  const userText = [
    `Kunde: ${client.name} (${client.slug})`,
    `Mødetitel: ${draft.title}`,
    draft.meetingDate ? `Mødedato: ${draft.meetingDate}` : "",
    "",
    "Team:",
    rosterBlock || "(ingen)",
    "",
    "Afdelinger:",
    deptBlock || "(ingen)",
    "",
    "Mødenote:",
    noteText.slice(0, 20_000),
  ]
    .filter(Boolean)
    .join("\n");

  let result;
  try {
    result = await callClaudeJson({
      model,
      system,
      content: [{ type: "text", text: userText }],
      schema: SUGGEST_SCHEMA,
      maxTokens: 4000,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Claude-fejl";
    return { error: message, status: 502 };
  }

  const rawTasks = (Array.isArray(result.json?.tasks) ? result.json.tasks : []).slice(0, 12);
  /** @type {Array<Record<string, unknown>>} */
  const suggestions = [];
  for (let i = 0; i < rawTasks.length; i++) {
    const t = rawTasks[i];
    if (!t || typeof t !== "object") continue;
    const title = String(/** @type {Record<string, unknown>} */ (t).title ?? "").trim();
    if (!title) continue;
    const assigneeRaw = /** @type {Record<string, unknown>} */ (t).assigneeMemberKey;
    const assigneeMemberKey =
      typeof assigneeRaw === "string" && memberKeys.has(assigneeRaw.trim()) ? assigneeRaw.trim() : null;
    const deptRaw = /** @type {Record<string, unknown>} */ (t).departmentKey;
    const departmentKey =
      typeof deptRaw === "string" && deptKeys.has(deptRaw.trim()) ? deptRaw.trim() : null;
    const priorityRaw = String(/** @type {Record<string, unknown>} */ (t).priority ?? "medium");
    const priority = PRIOS.includes(/** @type {any} */ (priorityRaw)) ? priorityRaw : "medium";
    const dueInDaysRaw = Number(/** @type {Record<string, unknown>} */ (t).dueInDays);
    const dueInDays = Number.isFinite(dueInDaysRaw) ? Math.max(0, Math.min(90, Math.round(dueInDaysRaw))) : 7;
    const canBundleWith = Array.isArray(/** @type {Record<string, unknown>} */ (t).canBundleWith) ?
      /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (t).canBundleWith)
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < rawTasks.length && n !== i)
    : [];

    suggestions.push({
      id: `s${i + 1}`,
      title: title.slice(0, 200),
      description: String(/** @type {Record<string, unknown>} */ (t).description ?? "")
        .trim()
        .slice(0, 4000),
      assigneeMemberKey,
      departmentKey,
      priority,
      dueInDays,
      rationale: String(/** @type {Record<string, unknown>} */ (t).rationale ?? "")
        .trim()
        .slice(0, 500),
      canBundleWith,
      selected: true,
    });
  }

  return {
    ok: true,
    draftId: draft.id,
    clientId: String(client._id),
    clientName: String(client.name ?? ""),
    model: result.model,
    usage: result.usage,
    suggestions,
    team: roster.members,
    departments: roster.departments,
  };
}

/**
 * Create confirmed tasks for a draft's client.
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 * @param {unknown} rawBody
 */
export async function createTasksFromMeetingDraft(session, includeTest, draftId, rawBody) {
  const draftResult = await getMeetingDraft(session, includeTest, draftId);
  if (draftResult.error) return draftResult;

  const draft = draftResult.draft;
  const body = rawBody && typeof rawBody === "object" ? /** @type {Record<string, unknown>} */ (rawBody) : {};
  const clientId = String(body.clientId ?? draft.clientId ?? draft.suggestedClientId ?? "").trim();
  if (!clientId) return { error: "Vælg en kunde før du opretter opgaver", status: 400 };

  const tasksIn = Array.isArray(body.tasks) ? body.tasks : [];
  if (!tasksIn.length) return { error: "Ingen opgaver valgt", status: 400 };
  if (tasksIn.length > 20) return { error: "Højst 20 opgaver ad gangen", status: 400 };

  /** @type {Array<{ id: string; title: string; error?: string }>} */
  const created = [];
  /** @type {Array<{ title: string; error: string }>} */
  const failed = [];

  for (const raw of tasksIn) {
    if (!raw || typeof raw !== "object") continue;
    const t = /** @type {Record<string, unknown>} */ (raw);
    const title = String(t.title ?? "").trim();
    if (!title) {
      failed.push({ title: "(uden titel)", error: "Titel mangler" });
      continue;
    }

    const dueInDays = Number(t.dueInDays);
    /** @type {string | undefined} */
    let dueDate;
    if (typeof t.dueDate === "string" && t.dueDate.trim()) {
      dueDate = t.dueDate.trim().slice(0, 10);
    } else if (Number.isFinite(dueInDays) && dueInDays >= 0) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + Math.round(dueInDays));
      dueDate = d.toISOString().slice(0, 10);
    }

    const description = String(t.description ?? "").trim();
    const hint = `Fra mødekladde: ${String(draft.title ?? "").slice(0, 120)}`;

    const result = await createTaskMongo(
      {
        title,
        description,
        hint,
        clientId,
        assigneeMemberKey:
          typeof t.assigneeMemberKey === "string" && t.assigneeMemberKey.trim() ?
            t.assigneeMemberKey.trim()
          : undefined,
        departmentKey:
          typeof t.departmentKey === "string" && t.departmentKey.trim() ? t.departmentKey.trim() : undefined,
        priority: typeof t.priority === "string" ? t.priority : "medium",
        dueDate,
        status: "todo",
      },
      includeTest,
      session,
    );

    if (result.error) {
      failed.push({ title, error: result.error });
      continue;
    }
    const wire = result.wire && typeof result.wire === "object" ? result.wire : null;
    const taskId = wire && "id" in wire ? String(/** @type {{ id: string }} */ (wire).id) : "";
    created.push({ id: taskId, title });
  }

  if (!created.length && failed.length) {
    return { error: failed[0]?.error ?? "Kunne ikke oprette opgaver", status: 400, failed };
  }

  return {
    ok: true,
    draftId: draft.id,
    created,
    failed,
  };
}

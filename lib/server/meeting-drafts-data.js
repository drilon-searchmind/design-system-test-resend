import mongoose from "mongoose";

import {
  MEETING_DRAFT_BODY_MAX,
  MEETING_DRAFT_DISCARD_RETENTION_DAYS_DEFAULT,
  MEETING_DRAFT_SOURCE_DEFAULT,
  MEETING_DRAFT_TITLE_MAX,
  applyRedaction,
  sanitizeMatchConfidence,
  stripForbiddenDraftWriteFields,
} from "@/lib/crm/meeting-drafts";
import Client from "@/lib/db/models/client";
import MeetingDraft from "@/lib/db/models/meeting-draft";
import MeetingDraftAudit from "@/lib/db/models/meeting-draft-audit";
import Note from "@/lib/db/models/note";
import TeamMember from "@/lib/db/models/team-member";
import { connectDb } from "@/lib/db/mongoose";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

/** @param {Record<string, unknown>[]} clauses */
function andQuery(...clauses) {
  const parts = clauses.filter((c) => c && typeof c === "object" && Object.keys(c).length > 0);
  if (!parts.length) return {};
  if (parts.length === 1) return /** @type {Record<string, unknown>} */ (parts[0]);
  return { $and: parts };
}

/** @param {unknown} id */
function asObjectId(id) {
  const s = String(id ?? "").trim();
  if (!s || !mongoose.Types.ObjectId.isValid(s)) return null;
  return new mongoose.Types.ObjectId(s);
}

/** @param {import('next-auth').Session | null | undefined} session */
function sessionUserId(session) {
  const uid = typeof session?.user?.id === "string" ? session.user.id.trim() : "";
  return asObjectId(uid);
}

/**
 * @param {Record<string, unknown>} doc
 * @param {Map<string, { id: string; slug: string; name: string }> | null} [clientMap]
 */
function mapDraft(doc, clientMap = null) {
  const clientId = doc.clientId ? String(doc.clientId) : null;
  const suggestedClientId = doc.suggestedClientId ? String(doc.suggestedClientId) : null;
  const client = clientId && clientMap ? clientMap.get(clientId) : null;
  const suggested = suggestedClientId && clientMap ? clientMap.get(suggestedClientId) : null;
  return {
    id: String(doc._id),
    authorUserId: String(doc.authorUserId),
    source: String(doc.source ?? MEETING_DRAFT_SOURCE_DEFAULT),
    externalId: String(doc.externalId ?? ""),
    clientId,
    clientSlug: client?.slug ?? null,
    clientName: client?.name ?? null,
    suggestedClientId,
    suggestedClientSlug: suggested?.slug ?? null,
    suggestedClientName: suggested?.name ?? null,
    matchConfidence: doc.matchConfidence ? String(doc.matchConfidence) : null,
    matchReason: typeof doc.matchReason === "string" ? doc.matchReason : "",
    title: String(doc.title ?? ""),
    meetingDate: doc.meetingDate instanceof Date ? doc.meetingDate.toISOString() : doc.meetingDate ? String(doc.meetingDate) : null,
    body: String(doc.body ?? ""),
    status: String(doc.status ?? "draft"),
    publishedNoteId: doc.publishedNoteId ? String(doc.publishedNoteId) : null,
    publishedAt: doc.publishedAt instanceof Date ? doc.publishedAt.toISOString() : null,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : null,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : null,
    isTest: Boolean(doc.isTest),
  };
}

/**
 * @param {Array<Record<string, unknown>>} docs
 */
async function attachClients(docs) {
  const ids = new Set();
  for (const d of docs) {
    if (d.clientId) ids.add(String(d.clientId));
    if (d.suggestedClientId) ids.add(String(d.suggestedClientId));
  }
  if (!ids.size) return new Map();
  const rows = await Client.find({ _id: { $in: [...ids] } })
    .select("slug name")
    .lean();
  return new Map(rows.map((c) => [String(c._id), { id: String(c._id), slug: String(c.slug ?? ""), name: String(c.name ?? "") }]));
}

/**
 * @param {{
 *   draftId: import('mongoose').Types.ObjectId;
 *   actorUserId: import('mongoose').Types.ObjectId;
 *   event: string;
 *   fromClientId?: import('mongoose').Types.ObjectId | null;
 *   toClientId?: import('mongoose').Types.ObjectId | null;
 *   suggestedClientId?: import('mongoose').Types.ObjectId | null;
 *   matchConfidence?: string | null;
 *   meta?: Record<string, unknown>;
 * }} input
 */
async function writeAudit(input) {
  await MeetingDraftAudit.create({
    draftId: input.draftId,
    actorUserId: input.actorUserId,
    event: input.event,
    fromClientId: input.fromClientId ?? null,
    toClientId: input.toClientId ?? null,
    suggestedClientId: input.suggestedClientId ?? null,
    matchConfidence: input.matchConfidence ?? null,
    meta: input.meta,
  });
}

/**
 * Resolve client by slug or ObjectId with test filter.
 * @param {string} key
 * @param {boolean} includeTest
 */
async function findClientRef(key, includeTest) {
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  /** @type {Record<string, unknown>[]} */
  const or = [{ slug: key }];
  const oid = asObjectId(key);
  if (oid) or.push({ _id: oid });
  return Client.findOne(andQuery({ $or: or }, /** @type {Record<string, unknown>} */ (scope)))
    .select("_id slug name isTest")
    .lean();
}

/**
 * Upsert draft. Always status draft. Never overwrites existing draft/published.
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {unknown} rawBody
 */
export async function upsertMeetingDraft(session, includeTest, rawBody) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };

  const body = stripForbiddenDraftWriteFields(
    rawBody && typeof rawBody === "object" ? /** @type {Record<string, unknown>} */ (rawBody) : {},
  );

  const externalId = String(body.externalId ?? body.external_id ?? "").trim();
  if (!externalId) return { error: "externalId er påkrævet", status: 400 };

  const title = String(body.title ?? "").trim();
  if (!title) return { error: "title er påkrævet", status: 400 };
  if (title.length > MEETING_DRAFT_TITLE_MAX) {
    return { error: `title må højst være ${MEETING_DRAFT_TITLE_MAX} tegn`, status: 400 };
  }

  const text = String(body.body ?? "").trim();
  if (!text) return { error: "body er påkrævet", status: 400 };
  if (text.length > MEETING_DRAFT_BODY_MAX) {
    return { error: `body må højst være ${MEETING_DRAFT_BODY_MAX} tegn`, status: 400 };
  }

  await connectDb();

  const existing = await MeetingDraft.findOne({ authorUserId: authorId, externalId }).lean();
  if (existing) {
    // Idempotent: never overwrite edited or published drafts.
    const clientMap = await attachClients([/** @type {Record<string, unknown>} */ (existing)]);
    return {
      ok: true,
      created: false,
      draft: mapDraft(/** @type {Record<string, unknown>} */ (existing), clientMap),
    };
  }

  let suggestedClientId = null;
  let clientId = null;
  let isTest = false;

  const suggestedKey = String(body.suggestedClientId ?? body.suggested_client_id ?? "").trim();
  if (suggestedKey) {
    const c = await findClientRef(suggestedKey, includeTest);
    if (!c) return { error: "Foreslået kunde blev ikke fundet", status: 404 };
    suggestedClientId = c._id;
    isTest = Boolean(c.isTest);
  }

  const clientKey = String(body.clientId ?? body.client_id ?? "").trim();
  if (clientKey) {
    const c = await findClientRef(clientKey, includeTest);
    if (!c) return { error: "Kunde blev ikke fundet", status: 404 };
    clientId = c._id;
    isTest = Boolean(c.isTest) || isTest;
  }

  let meetingDate = null;
  if (body.meetingDate || body.meeting_date) {
    const d = new Date(String(body.meetingDate ?? body.meeting_date));
    if (!Number.isNaN(d.getTime())) meetingDate = d;
  }

  const matchConfidence = sanitizeMatchConfidence(body.matchConfidence ?? body.match_confidence);
  const matchReason = String(body.matchReason ?? body.match_reason ?? "").trim().slice(0, 2000);

  const doc = await MeetingDraft.create({
    authorUserId: authorId,
    source: String(body.source ?? MEETING_DRAFT_SOURCE_DEFAULT).trim() || MEETING_DRAFT_SOURCE_DEFAULT,
    externalId,
    clientId,
    suggestedClientId,
    matchConfidence,
    matchReason,
    title,
    meetingDate,
    body: text,
    status: "draft",
    isTest,
  });

  await writeAudit({
    draftId: doc._id,
    actorUserId: authorId,
    event: "created",
    toClientId: clientId,
    suggestedClientId,
    matchConfidence,
    meta: { source: doc.source },
  });

  const lean = doc.toObject();
  const clientMap = await attachClients([lean]);
  return { ok: true, created: true, draft: mapDraft(lean, clientMap) };
}

/**
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {{ status?: string; clientId?: string; limit?: number }} [opts]
 */
export async function listMeetingDrafts(session, includeTest, opts = {}) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  /** @type {Record<string, unknown>} */
  const match = { authorUserId: authorId, ...scope };

  const status = String(opts.status ?? "draft").trim();
  if (status && status !== "all") match.status = status;

  const clientKey = String(opts.clientId ?? "").trim();
  if (clientKey) {
    const client = await findClientRef(clientKey, includeTest);
    if (!client) return { error: "Kunde ikke fundet", status: 404 };
    match.$or = [{ clientId: client._id }, { suggestedClientId: client._id }];
  }

  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 300);
  const docs = await MeetingDraft.find(match).sort({ updatedAt: -1 }).limit(limit).lean();
  const clientMap = await attachClients(/** @type {Record<string, unknown>[]} */ (docs));
  return {
    ok: true,
    drafts: docs.map((d) => mapDraft(/** @type {Record<string, unknown>} */ (d), clientMap)),
  };
}

/**
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {{ clientId?: string }} [opts]
 */
export async function countPendingMeetingDrafts(session, includeTest, opts = {}) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  /** @type {Record<string, unknown>} */
  const match = { authorUserId: authorId, status: "draft", ...scope };

  const clientKey = String(opts.clientId ?? "").trim();
  if (clientKey) {
    const client = await findClientRef(clientKey, includeTest);
    if (!client) return { ok: true, count: 0, clientId: null, clientName: null };
    match.$or = [{ clientId: client._id }, { suggestedClientId: client._id }];
    const count = await MeetingDraft.countDocuments(match);
    return {
      ok: true,
      count,
      clientId: String(client._id),
      clientSlug: String(client.slug ?? ""),
      clientName: String(client.name ?? ""),
    };
  }

  const count = await MeetingDraft.countDocuments(match);
  return { ok: true, count };
}

/**
 * Author-only. Returns 404 for others (incl. admins).
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 */
export async function getMeetingDraft(session, includeTest, draftId) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };
  const oid = asObjectId(draftId);
  if (!oid) return { error: "Ugyldigt id", status: 400 };

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const doc = await MeetingDraft.findOne(
    andQuery({ _id: oid, authorUserId: authorId }, /** @type {Record<string, unknown>} */ (scope)),
  ).lean();
  if (!doc) return { error: "Ikke fundet", status: 404 };

  const clientMap = await attachClients([/** @type {Record<string, unknown>} */ (doc)]);
  return { ok: true, draft: mapDraft(/** @type {Record<string, unknown>} */ (doc), clientMap) };
}

/**
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 * @param {unknown} rawBody
 */
export async function updateMeetingDraft(session, includeTest, draftId, rawBody) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };
  const oid = asObjectId(draftId);
  if (!oid) return { error: "Ugyldigt id", status: 400 };

  const body = stripForbiddenDraftWriteFields(
    rawBody && typeof rawBody === "object" ? /** @type {Record<string, unknown>} */ (rawBody) : {},
  );

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const doc = await MeetingDraft.findOne(
    andQuery({ _id: oid, authorUserId: authorId }, /** @type {Record<string, unknown>} */ (scope)),
  );
  if (!doc) return { error: "Ikke fundet", status: 404 };
  if (doc.status !== "draft") return { error: "Kun kladder kan redigeres", status: 409 };

  const fromClientId = doc.clientId ?? null;
  let edited = false;
  let customerChanged = false;
  let redacted = false;

  if (body.title !== undefined) {
    const title = String(body.title ?? "").trim();
    if (!title) return { error: "title må ikke være tom", status: 400 };
    if (title.length > MEETING_DRAFT_TITLE_MAX) {
      return { error: `title må højst være ${MEETING_DRAFT_TITLE_MAX} tegn`, status: 400 };
    }
    if (title !== doc.title) {
      doc.title = title;
      edited = true;
    }
  }

  if (body.body !== undefined) {
    const text = String(body.body ?? "");
    if (!text.trim()) return { error: "body må ikke være tom", status: 400 };
    if (text.length > MEETING_DRAFT_BODY_MAX) {
      return { error: `body må højst være ${MEETING_DRAFT_BODY_MAX} tegn`, status: 400 };
    }
    if (text !== doc.body) {
      doc.body = text;
      edited = true;
    }
  }

  if (body.redact && typeof body.redact === "object") {
    const range = /** @type {{ start?: unknown; end?: unknown }} */ (body.redact);
    const next = applyRedaction(doc.body, {
      start: Number(range.start),
      end: Number(range.end),
    });
    if (next !== doc.body) {
      doc.body = next;
      redacted = true;
      edited = true;
    }
  }

  if (body.clientId !== undefined || body.client_id !== undefined) {
    const key = String(body.clientId ?? body.client_id ?? "").trim();
    if (!key) {
      if (doc.clientId) {
        doc.clientId = undefined;
        customerChanged = true;
      }
    } else {
      const c = await findClientRef(key, includeTest);
      if (!c) return { error: "Kunde blev ikke fundet", status: 404 };
      if (!doc.clientId || String(doc.clientId) !== String(c._id)) {
        doc.clientId = c._id;
        doc.isTest = Boolean(c.isTest) || Boolean(doc.isTest);
        customerChanged = true;
      }
    }
  }

  if (body.meetingDate !== undefined || body.meeting_date !== undefined) {
    const raw = body.meetingDate ?? body.meeting_date;
    if (raw === null || raw === "") {
      doc.meetingDate = undefined;
      edited = true;
    } else {
      const d = new Date(String(raw));
      if (Number.isNaN(d.getTime())) return { error: "Ugyldig meetingDate", status: 400 };
      doc.meetingDate = d;
      edited = true;
    }
  }

  // status in payload is ignored (already stripped)
  doc.status = "draft";

  if (!edited && !customerChanged && !redacted) {
    const lean = doc.toObject();
    const clientMap = await attachClients([lean]);
    return { ok: true, draft: mapDraft(lean, clientMap) };
  }

  await doc.save();

  if (redacted) {
    await writeAudit({
      draftId: doc._id,
      actorUserId: authorId,
      event: "redacted",
      fromClientId,
      toClientId: doc.clientId ?? null,
      suggestedClientId: doc.suggestedClientId ?? null,
      matchConfidence: doc.matchConfidence ?? null,
    });
  }
  if (customerChanged) {
    await writeAudit({
      draftId: doc._id,
      actorUserId: authorId,
      event: "customer_changed",
      fromClientId,
      toClientId: doc.clientId ?? null,
      suggestedClientId: doc.suggestedClientId ?? null,
      matchConfidence: doc.matchConfidence ?? null,
    });
  } else if (edited && !redacted) {
    await writeAudit({
      draftId: doc._id,
      actorUserId: authorId,
      event: "edited",
      fromClientId,
      toClientId: doc.clientId ?? null,
      suggestedClientId: doc.suggestedClientId ?? null,
      matchConfidence: doc.matchConfidence ?? null,
    });
  }

  const lean = doc.toObject();
  const clientMap = await attachClients([lean]);
  return { ok: true, draft: mapDraft(lean, clientMap) };
}

/**
 * Publish: requires client_id; creates meeting note; sets published.
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 * @param {unknown} [rawBody]
 */
export async function publishMeetingDraft(session, includeTest, draftId, rawBody) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };
  const oid = asObjectId(draftId);
  if (!oid) return { error: "Ugyldigt id", status: 400 };

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const doc = await MeetingDraft.findOne(
    andQuery({ _id: oid, authorUserId: authorId }, /** @type {Record<string, unknown>} */ (scope)),
  );
  if (!doc) return { error: "Ikke fundet", status: 404 };
  if (doc.status !== "draft") return { error: "Kladde er allerede behandlet", status: 409 };

  const body =
    rawBody && typeof rawBody === "object" ? /** @type {Record<string, unknown>} */ (rawBody) : {};
  const clientKey = String(body.clientId ?? body.client_id ?? doc.clientId ?? "").trim();
  if (!clientKey) return { error: "Vælg en kunde før udgivelse", status: 400 };

  const client = await findClientRef(clientKey, includeTest);
  if (!client) return { error: "Kunde blev ikke fundet", status: 404 };

  if (typeof body.body === "string" && body.body.trim()) {
    if (body.body.length > MEETING_DRAFT_BODY_MAX) {
      return { error: `body må højst være ${MEETING_DRAFT_BODY_MAX} tegn`, status: 400 };
    }
    doc.body = String(body.body);
  }
  if (typeof body.title === "string" && body.title.trim()) {
    doc.title = String(body.title).trim().slice(0, MEETING_DRAFT_TITLE_MAX);
  }

  const member = await TeamMember.findOne({ userId: authorId }).select("_id key name").lean();
  const noteBody = String(doc.body ?? "").trim();
  if (!noteBody) return { error: "Kladde-body er tom", status: 400 };

  const occurredAt =
    doc.meetingDate instanceof Date && !Number.isNaN(doc.meetingDate.getTime()) ?
      doc.meetingDate
    : new Date();

  const note = await Note.create({
    clientId: client._id,
    clientSlug: String(client.slug ?? ""),
    authorMemberKey: member?.key ? String(member.key) : undefined,
    authorId: member?._id,
    authorUserId: authorId,
    authorName:
      String(member?.name ?? session?.user?.name ?? session?.user?.email ?? "").trim() || undefined,
    type: "meeting",
    source: "claude_meetings",
    body: noteBody,
    occurredAt,
  });

  const fromClientId = doc.clientId ?? null;
  doc.clientId = client._id;
  doc.status = "published";
  doc.publishedNoteId = note._id;
  doc.publishedAt = new Date();
  doc.publishedBy = authorId;
  doc.isTest = Boolean(client.isTest);
  await doc.save();

  await writeAudit({
    draftId: doc._id,
    actorUserId: authorId,
    event: "published",
    fromClientId,
    toClientId: client._id,
    suggestedClientId: doc.suggestedClientId ?? null,
    matchConfidence: doc.matchConfidence ?? null,
    meta: { publishedNoteId: String(note._id) },
  });

  const lean = doc.toObject();
  const clientMap = await attachClients([lean]);
  return {
    ok: true,
    draft: mapDraft(lean, clientMap),
    noteId: String(note._id),
  };
}

/**
 * @param {import('next-auth').Session} session
 * @param {boolean} includeTest
 * @param {string} draftId
 */
export async function discardMeetingDraft(session, includeTest, draftId) {
  const authorId = sessionUserId(session);
  if (!authorId) return { error: "Unauthorized", status: 401 };
  const oid = asObjectId(draftId);
  if (!oid) return { error: "Ugyldigt id", status: 400 };

  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const doc = await MeetingDraft.findOne(
    andQuery({ _id: oid, authorUserId: authorId }, /** @type {Record<string, unknown>} */ (scope)),
  );
  if (!doc) return { error: "Ikke fundet", status: 404 };
  if (doc.status === "published") return { error: "Udgivne kladder kan ikke kasseres", status: 409 };
  if (doc.status === "discarded") return { ok: true, draft: mapDraft(doc.toObject()) };

  doc.status = "discarded";
  doc.discardedAt = new Date();
  await doc.save();

  await writeAudit({
    draftId: doc._id,
    actorUserId: authorId,
    event: "discarded",
    fromClientId: doc.clientId ?? null,
    toClientId: doc.clientId ?? null,
    suggestedClientId: doc.suggestedClientId ?? null,
    matchConfidence: doc.matchConfidence ?? null,
  });

  return { ok: true, draft: mapDraft(doc.toObject()) };
}

/**
 * Hard-delete discarded drafts older than retention.
 * @param {{ retentionDays?: number }} [opts]
 */
export async function purgeDiscardedMeetingDrafts(opts = {}) {
  await connectDb();
  const days = Math.max(
    1,
    Number(opts.retentionDays) ||
      Number(process.env.MEETING_DRAFT_DISCARD_RETENTION_DAYS) ||
      MEETING_DRAFT_DISCARD_RETENTION_DAYS_DEFAULT,
  );
  const cutoff = new Date(Date.now() - days * 86400000);
  const result = await MeetingDraft.deleteMany({
    status: "discarded",
    discardedAt: { $lte: cutoff },
  });
  return { ok: true, deleted: result.deletedCount ?? 0, retentionDays: days };
}

/**
 * Lightweight client picker for draft UI.
 * @param {boolean} includeTest
 * @param {string} [q]
 */
export async function searchClientsForMeetingDraft(includeTest, q = "") {
  await connectDb();
  const scope = buildIsTestQuery(includeTest ? "all" : "production");
  const ql = String(q ?? "").trim();
  /** @type {Record<string, unknown>} */
  const match = { ...scope };
  if (ql) {
    match.$or = [
      { name: { $regex: ql.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      { slug: { $regex: ql.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      ...(mongoose.Types.ObjectId.isValid(ql) ? [{ _id: new mongoose.Types.ObjectId(ql) }] : []),
    ];
  }
  const rows = await Client.find(match).select("slug name").sort({ name: 1 }).limit(40).lean();
  return {
    ok: true,
    clients: rows.map((c) => ({
      id: String(c._id),
      slug: String(c.slug ?? ""),
      name: String(c.name ?? ""),
    })),
  };
}

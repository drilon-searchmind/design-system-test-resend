/**
 * Meeting drafts (Kladder) from Claude Meetings — shared constants and pure helpers.
 * Server guarantees live in `lib/server/meeting-drafts-data.js`.
 */

export const MEETING_DRAFT_SOURCE_DEFAULT = "claude_meetings";

export const MEETING_DRAFT_STATUSES = /** @type {const} */ (["draft", "published", "discarded"]);

export const MEETING_DRAFT_CONFIDENCE = /** @type {const} */ (["high", "medium", "low"]);

/** @type {Record<(typeof MEETING_DRAFT_CONFIDENCE)[number], string>} */
export const MEETING_DRAFT_CONFIDENCE_LABELS = {
  high: "Høj",
  medium: "Middel",
  low: "Lav",
};

/** @type {Record<(typeof MEETING_DRAFT_STATUSES)[number], string>} */
export const MEETING_DRAFT_STATUS_LABELS = {
  draft: "Kladde",
  published: "Udgivet",
  discarded: "Kasseret",
};

export const MEETING_DRAFT_AUDIT_EVENTS = /** @type {const} */ ([
  "created",
  "edited",
  "customer_changed",
  "redacted",
  "published",
  "discarded",
]);

/** Default days before hard-deleting discarded drafts. */
export const MEETING_DRAFT_DISCARD_RETENTION_DAYS_DEFAULT = 30;

export const MEETING_DRAFT_BODY_MAX = 50_000;
export const MEETING_DRAFT_TITLE_MAX = 300;
export const REDACTION_PLACEHOLDER = "[fjernet]";

/**
 * @param {unknown} raw
 * @returns {'high'|'medium'|'low'|null}
 */
export function sanitizeMatchConfidence(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "high" || s === "medium" || s === "low") return s;
  return null;
}

/**
 * POST/PATCH must never set published via payload. Strip forbidden fields.
 * @param {Record<string, unknown>} body
 */
export function stripForbiddenDraftWriteFields(body) {
  if (!body || typeof body !== "object") return {};
  const next = { ...body };
  delete next.status;
  delete next.publishedNoteId;
  delete next.published_note_id;
  delete next.publishedAt;
  delete next.published_at;
  delete next.publishedBy;
  delete next.published_by;
  delete next.authorUserId;
  delete next.author_user_id;
  return next;
}

/**
 * @param {string} body
 * @param {{ start: number; end: number }} range 0-based indices into body string
 */
export function applyRedaction(body, range) {
  const text = String(body ?? "");
  const start = Math.max(0, Math.min(text.length, Number(range.start) || 0));
  const end = Math.max(start, Math.min(text.length, Number(range.end) || 0));
  if (end <= start) return text;
  return `${text.slice(0, start)}${REDACTION_PLACEHOLDER}${text.slice(end)}`;
}

/**
 * Does this draft belong to the given client (chosen or suggested)?
 * @param {{ clientId?: string | null; suggestedClientId?: string | null }} draft
 * @param {string} clientId
 */
export function draftMatchesClient(draft, clientId) {
  const id = String(clientId ?? "").trim();
  if (!id) return false;
  return String(draft.clientId ?? "") === id || String(draft.suggestedClientId ?? "") === id;
}

/**
 * Pending = status draft only.
 * @param {{ status?: string }} draft
 */
export function isPendingDraft(draft) {
  return String(draft.status ?? "") === "draft";
}

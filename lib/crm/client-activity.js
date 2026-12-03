/**
 * "Seneste aktivitet" pr. kunde — formattering + demo-afledning fra static-data.
 * Database-varianten beregnes i `lib/server/client-activity-data.js`.
 */

/**
 * @typedef {{ at: string; kind: string; label: string }} ClientActivity
 * `at` = ISO-tidspunkt, `kind` = task | comment | time | note | contract | upsell | nps | contact | commercial,
 * `label` = hvad der skete (vises ved hover).
 */

/**
 * Én post i kundens fulde aktivitetslog (Overblik).
 * @typedef {{
 *   id: string;
 *   at: string;
 *   kind: string;
 *   title: string;
 *   detail?: string;
 *   actorName?: string;
 *   actorKey?: string;
 *   targetName?: string;
 *   href?: string;
 *   meta?: Array<{ label: string; value: string }>;
 * }} ClientActivityEvent
 */

export const ACTIVITY_KIND_LABELS = /** @type {Record<string, string>} */ ({
  task: "Opgave",
  task_created: "Opgave oprettet",
  task_done: "Opgave afsluttet",
  task_cancelled: "Opgave afbrudt",
  task_overdue: "Deadline overskredet",
  task_updated: "Opgave opdateret",
  comment: "Opgavekommentar",
  time: "Tidsregistrering",
  note: "Note",
  call: "Opkald",
  meeting: "Møde",
  alert: "Advarsel",
  contract: "Kontrakt",
  upsell: "Opsalg",
  nps: "NPS-svar",
  contact: "Kontakt",
  commercial: "Aftalebeløb",
});

/** Tone/dot-farve til tidslinje. */
export const ACTIVITY_KIND_TONE = /** @type {Record<string, string>} */ ({
  task: "task",
  task_created: "task",
  task_done: "ok",
  task_cancelled: "muted",
  task_overdue: "warn",
  task_updated: "task",
  comment: "comment",
  time: "time",
  note: "note",
  call: "call",
  meeting: "meeting",
  alert: "warn",
  contract: "contract",
  upsell: "ok",
  nps: "nps",
  contact: "contact",
  commercial: "commercial",
});

/** Filter-grupper i aktivitetsstrømmen. */
export const ACTIVITY_FEED_FILTERS = [
  { id: "all", label: "Alt" },
  { id: "tasks", label: "Opgaver", kinds: ["task", "task_created", "task_done", "task_cancelled", "task_overdue", "task_updated"] },
  { id: "time", label: "Tid", kinds: ["time"] },
  { id: "comments", label: "Kommentarer", kinds: ["comment"] },
  { id: "contact", label: "Kontakt", kinds: ["note", "call", "meeting", "alert", "contact"] },
  { id: "commercial", label: "Aftale", kinds: ["contract", "upsell", "nps", "commercial"] },
];

/** @param {number | null | undefined} minutes */
export function formatActivityDuration(minutes) {
  const m = Math.round(Number(minutes) || 0);
  if (m <= 0) return "0 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  const hours = h.toLocaleString("da-DK");
  if (rem === 0) return `${hours} t`;
  return `${hours} t ${rem} min`;
}

/**
 * Relativ dansk tid: "lige nu", "12 min siden", "3 timer siden", "i går", "5 dage siden", "2 mdr. siden".
 * @param {string | Date | null | undefined} at
 * @param {Date} [now]
 */
export function formatRelativeDa(at, now = new Date()) {
  if (!at) return "—";
  const d = at instanceof Date ? at : new Date(String(at));
  if (Number.isNaN(d.getTime())) return "—";
  const diffMin = Math.round((now.getTime() - d.getTime()) / 60000);
  if (diffMin < 1) return "lige nu";
  if (diffMin < 60) return `${diffMin} min siden`;
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return hours === 1 ? "1 time siden" : `${hours} timer siden`;
  const days = Math.round(hours / 24);
  if (days === 1) return "i går";
  if (days < 31) return `${days} dage siden`;
  const months = Math.round(days / 30.4);
  if (months < 12) return months === 1 ? "1 md. siden" : `${months} mdr. siden`;
  const years = Math.round(months / 12);
  return years === 1 ? "1 år siden" : `${years} år siden`;
}

/** @param {string | Date | null | undefined} at */
export function formatDateTimeDa(at) {
  if (!at) return "";
  const d = at instanceof Date ? at : new Date(String(at));
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("da-DK", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Hover-tekst: "Opgave · Opgave afsluttet: Q2-rapport · 12.05.2026 14:20".
 * @param {ClientActivity | null | undefined} activity
 */
export function activityTooltip(activity) {
  if (!activity) return "Ingen registreret aktivitet";
  const kind = ACTIVITY_KIND_LABELS[activity.kind] ?? activity.kind;
  return [kind, activity.label, formatDateTimeDa(activity.at)].filter(Boolean).join(" · ");
}

/** Parse demo-labels som "5 min siden", "2 timer siden", "1 dag siden" til minutter. */
const DEMO_LABEL_RE = /(\d+)\s*(min|time|timer|dag|dage)/i;

/** @param {string | undefined} label */
function demoLabelToMinutes(label) {
  const m = DEMO_LABEL_RE.exec(String(label ?? ""));
  if (!m) return 60 * 24 * 7;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === "min") return n;
  if (unit.startsWith("time")) return n * 60;
  return n * 60 * 24;
}

/** @param {string} s */
function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** @param {string} s @param {number} max */
function excerpt(s, max = 60) {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Demo: tidspunkt fra kundens `lastActivity`-label, "hvad" udledt deterministisk fra kundens
 * opgaver, noter og opsalg i static-data.
 * @param {{ id: string; lastActivity?: string; upsells?: Array<{ description?: string }> }} client
 * @param {{ tasks: Array<{ clientId: string; title: string; status: string }>; notes: Array<{ type?: string; body?: string }> }} sources
 * @param {Date} [now]
 * @returns {ClientActivity}
 */
export function demoClientActivity(client, sources, now = new Date()) {
  const at = new Date(now.getTime() - demoLabelToMinutes(client.lastActivity) * 60000).toISOString();
  const tasks = sources.tasks.filter((t) => t.clientId === client.id);
  const openTask = tasks.find((t) => t.status !== "done") ?? tasks[0];
  const note = sources.notes[0];
  const upsell = client.upsells?.[0];
  /** @type {ClientActivity[]} */
  const candidates = [];
  if (openTask) candidates.push({ at, kind: "task", label: `Opgave opdateret: ${openTask.title}` });
  if (openTask) candidates.push({ at, kind: "time", label: `Tid registreret på ${openTask.title}` });
  if (note) candidates.push({ at, kind: "note", label: excerpt(note.body ?? "") });
  if (upsell) candidates.push({ at, kind: "upsell", label: `Opsalg: ${excerpt(upsell.description ?? "", 48)}` });
  if (!candidates.length) return { at, kind: "contact", label: "Kontakt med kunden" };
  return candidates[hashString(client.id) % candidates.length];
}

/**
 * Deterministiske 12-mdr. KPI-serier til demo-kundeview.
 * @param {{
 *   id: string;
 *   retainer?: number;
 *   hoursThisMonth?: number;
 *   utilisationHistory?: number[];
 *   npsHistory?: Array<{ score: number }>;
 *   startedAt?: string;
 * }} client
 * @param {Array<{ month: string; retainer: number }>} retainerHistory
 * @param {Array<{ label: string }>} months fra `lastMonths()`
 */
export function demoClientTrends(client, retainerHistory, months) {
  const seed = hashString(client.id);
  const util = Array.isArray(client.utilisationHistory) ? client.utilisationHistory : [];
  const hours = months.map((m, i) => {
    const fromHistory = util[util.length - months.length + i];
    const v =
      i === months.length - 1 ? (client.hoursThisMonth ?? 0)
      : typeof fromHistory === "number" ? fromHistory
      : 0;
    return { label: m.label, value: Math.round(v * 10) / 10 };
  });

  const scores = (client.npsHistory ?? []).map((r) => r.score);
  const nps = months.map((m, i) => {
    // Kvartalsvis NPS: ét svar hver 3. måned, sidste svar i indeværende måned.
    const fromEnd = months.length - 1 - i;
    if (fromEnd % 3 !== 0) return { label: m.label, value: null };
    const score = scores[scores.length - 1 - fromEnd / 3];
    return { label: m.label, value: typeof score === "number" ? score : null };
  });

  const tasksCreated = months.map((m, i) => ({
    label: m.label,
    value: 2 + ((seed >> (i % 16)) % 6),
  }));

  const retainerByMonth = retainerHistory.map((r) => r.retainer);
  const firstKnown = retainerByMonth[0] ?? client.retainer ?? 0;
  const mrr = months.map((m, i) => {
    const fromEnd = months.length - 1 - i;
    const v = retainerByMonth[retainerByMonth.length - 1 - fromEnd];
    return { label: m.label, value: typeof v === "number" ? v : firstKnown };
  });

  return { hours, nps, tasksCreated, mrr };
}

/**
 * Demo-feed: syntetiser tekniske hændelser fra opgaver + noter.
 * @param {{
 *   tasks: Array<{
 *     id: string;
 *     title: string;
 *     status: string;
 *     dueDate?: string;
 *     assigneeId?: string;
 *     estimateHours?: number | null;
 *   }>;
 *   notes: Array<{ id: string; who?: string; at: string; type?: string; body?: string }>;
 *   team?: Array<{ id: string; name: string }>;
 * }} sources
 * @param {Date} [now]
 * @returns {ClientActivityEvent[]}
 */
export function demoClientActivityFeed(sources, now = new Date()) {
  const nameById = new Map((sources.team ?? []).map((t) => [t.id, t.name]));
  /** @type {ClientActivityEvent[]} */
  const events = [];

  for (const t of sources.tasks) {
    const assignee = t.assigneeId ? nameById.get(t.assigneeId) : undefined;
    const createdAt = new Date(now.getTime() - (14 + (hashString(t.id) % 40)) * 86400000).toISOString();
    events.push({
      id: `demo-task-c-${t.id}`,
      at: createdAt,
      kind: "task_created",
      title: `Opgave oprettet: ${t.title}`,
      detail: assignee ? `Tildelt ${assignee}` : undefined,
      targetName: assignee,
      href: `/tasks/${encodeURIComponent(t.id)}`,
      meta: [
        ...(assignee ? [{ label: "Ansvarlig", value: assignee }] : []),
        ...(typeof t.estimateHours === "number" ? [{ label: "Estimat", value: `${t.estimateHours} t` }] : []),
        { label: "Status", value: t.status },
      ],
    });

    if (t.status === "done") {
      const doneAt = new Date(now.getTime() - (hashString(t.id) % 10) * 86400000).toISOString();
      events.push({
        id: `demo-task-d-${t.id}`,
        at: doneAt,
        kind: "task_done",
        title: `Opgave afsluttet: ${t.title}`,
        actorName: assignee,
        href: `/tasks/${encodeURIComponent(t.id)}`,
        meta: assignee ? [{ label: "Afsluttet af", value: assignee }] : [],
      });
    } else if (t.dueDate && t.dueDate < now.toISOString().slice(0, 10)) {
      events.push({
        id: `demo-task-o-${t.id}`,
        at: `${t.dueDate}T12:00:00.000Z`,
        kind: "task_overdue",
        title: `Deadline overskredet: ${t.title}`,
        detail: assignee ? `Ansvarlig: ${assignee}` : undefined,
        targetName: assignee,
        href: `/tasks/${encodeURIComponent(t.id)}`,
        meta: [
          { label: "Deadline", value: t.dueDate },
          ...(assignee ? [{ label: "Ansvarlig", value: assignee }] : []),
        ],
      });
    }

    if (t.status === "doing" || t.status === "review" || t.status === "done") {
      const mins = 30 + (hashString(`${t.id}-time`) % 150);
      events.push({
        id: `demo-time-${t.id}`,
        at: new Date(now.getTime() - (hashString(`${t.id}-t`) % 20) * 3600000).toISOString(),
        kind: "time",
        title: `${formatActivityDuration(mins)} registreret på ${t.title}`,
        actorName: assignee,
        href: `/tasks/${encodeURIComponent(t.id)}`,
        meta: [
          { label: "Varighed", value: formatActivityDuration(mins) },
          { label: "Fakturerbar", value: "Ja" },
          ...(assignee ? [{ label: "Medarbejder", value: assignee }] : []),
        ],
      });
    }
  }

  for (const n of sources.notes) {
    const [date = "", time = "00:00"] = String(n.at ?? "").split(" ");
    const iso = date ? `${date}T${time.length === 5 ? `${time}:00` : time}.000Z` : now.toISOString();
    const type = String(n.type ?? "note");
    const kind =
      type === "call" || type === "meeting" || type === "alert" || type === "comment" ? type
      : type === "comment" ? "comment"
      : "note";
    events.push({
      id: `demo-note-${n.id}`,
      at: iso,
      kind,
      title: excerpt(n.body ?? "", 80) || ACTIVITY_KIND_LABELS[kind] || kind,
      detail: n.body && String(n.body).length > 80 ? String(n.body) : undefined,
      actorName: n.who ? nameById.get(n.who) || n.who : undefined,
      meta: n.who ? [{ label: "Af", value: nameById.get(n.who) || n.who }] : [],
    });
  }

  return events.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 80);
}

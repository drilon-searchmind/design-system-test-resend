/**
 * ClickUp-lignende filtermotor: felt + operator + værdi.
 * Regler i samme OR-segment AND'es; `join: 'or'` starter et nyt segment.
 * Genbrugelig på tværs af lister (kunder, opgaver, kontrakter, …).
 */

import { contractNeedsRenewalSoon } from "@/lib/crm/contract-utils";
import { ALL_KNOWN_DEPARTMENTS } from "@/lib/crm/dept-keys";
import { resolveAssigneeToMemberKey } from "@/lib/crm/member-discipline-map";
import { SHOW_TASK_PRIORITY } from "@/lib/crm/task-priority-ui";

/** @typedef {'is' | 'is_not' | 'is_any_of' | 'is_none_of' | 'contains' | 'not_contains' | 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'between' | 'is_empty' | 'is_not_empty'} FilterOp */

/**
 * @typedef {{
 *   id: string;
 *   label: string;
 *   type: 'enum' | 'multi_enum' | 'text' | 'number' | 'boolean';
 *   options?: { value: string; label: string }[];
 *   displayScale?: number;
 * }} FilterFieldDef
 */

/**
 * @typedef {{
 *   id: string;
 *   field: string;
 *   op: FilterOp;
 *   value?: string | number | boolean | string[] | null;
 *   valueTo?: number | null;
 *   join?: 'and' | 'or';
 * }} FilterRule
 * `join: 'or'` starter et nyt OR-segment ift. forrige regler (AND inden for segment).
 */

/** @param {FilterFieldDef} field */
export function opsForField(field) {
  if (field.type === "enum" || field.type === "multi_enum") {
    return [
      { id: "is", label: "er" },
      { id: "is_not", label: "er ikke" },
      { id: "is_any_of", label: "er en af" },
      { id: "is_none_of", label: "er ingen af" },
      { id: "is_empty", label: "er tom" },
      { id: "is_not_empty", label: "er ikke tom" },
    ];
  }
  if (field.type === "text") {
    return [
      { id: "contains", label: "indeholder" },
      { id: "not_contains", label: "indeholder ikke" },
      { id: "is", label: "er" },
      { id: "is_not", label: "er ikke" },
      { id: "is_empty", label: "er tom" },
      { id: "is_not_empty", label: "er ikke tom" },
    ];
  }
  if (field.type === "number") {
    return [
      { id: "eq", label: "=" },
      { id: "gt", label: ">" },
      { id: "gte", label: "≥" },
      { id: "lt", label: "<" },
      { id: "lte", label: "≤" },
      { id: "between", label: "mellem" },
      { id: "is_empty", label: "er tom" },
      { id: "is_not_empty", label: "er ikke tom" },
    ];
  }
  if (field.type === "boolean") {
    return [
      { id: "is", label: "er" },
      { id: "is_not", label: "er ikke" },
    ];
  }
  return [{ id: "is", label: "er" }];
}

/** @param {unknown} v */
function asStr(v) {
  if (v == null) return "";
  return String(v).trim();
}

/** @param {unknown} v */
function asNum(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v.replace(",", ".").replace("%", "").trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** @param {unknown} v */
function asList(v) {
  if (Array.isArray(v)) return v.map(String);
  if (v == null || v === "") return [];
  return [String(v)];
}

/**
 * @param {unknown} raw
 * @param {FilterRule} rule
 * @param {FilterFieldDef | undefined} field
 */
function matchRule(raw, rule, field) {
  const op = rule.op;
  const empty =
    raw == null ||
    raw === "" ||
    (Array.isArray(raw) && raw.length === 0);

  if (op === "is_empty") return empty;
  if (op === "is_not_empty") return !empty;

  if (field?.type === "number") {
    let n = asNum(raw);
    if (n == null) return false;
    // stored margin is 0–1; UI often uses percent
    if (field.displayScale === 100 && Math.abs(n) <= 1.5) n = n * 100;
    const target = asNum(rule.value);
    const targetTo = asNum(rule.valueTo);
    if (op === "between") {
      if (target == null || targetTo == null) return true;
      return n >= Math.min(target, targetTo) && n <= Math.max(target, targetTo);
    }
    if (target == null) return true;
    if (op === "eq") return n === target;
    if (op === "gt") return n > target;
    if (op === "gte") return n >= target;
    if (op === "lt") return n < target;
    if (op === "lte") return n <= target;
    return true;
  }

  if (field?.type === "boolean") {
    const b = Boolean(raw);
    const want = rule.value === true || rule.value === "true" || rule.value === 1 || rule.value === "1";
    if (op === "is") return b === want;
    if (op === "is_not") return b !== want;
    return true;
  }

  const list = asList(rule.value).map((x) => x.toLowerCase());
  const one = asStr(rule.value).toLowerCase();

  // Multi-value row fields (fx flere assignees): match hvis nogen værdi rammer
  if (Array.isArray(raw) && (field?.type === "enum" || field?.type === "multi_enum")) {
    const values = raw.map((x) => String(x).toLowerCase());
    if (op === "is") return one ? values.includes(one) : false;
    if (op === "is_not") return one ? !values.includes(one) : true;
    if (op === "is_any_of") return list.length ? list.some((v) => values.includes(v)) : true;
    if (op === "is_none_of") return list.length ? !list.some((v) => values.includes(v)) : true;
    if (op === "contains") return one ? values.some((v) => v.includes(one)) : true;
    if (op === "not_contains") return one ? !values.some((v) => v.includes(one)) : true;
    return true;
  }

  const s = asStr(raw).toLowerCase();

  if (op === "is") return s === one;
  if (op === "is_not") return s !== one;
  if (op === "contains") return one ? s.includes(one) : true;
  if (op === "not_contains") return one ? !s.includes(one) : true;
  if (op === "is_any_of") return list.length ? list.includes(s) : true;
  if (op === "is_none_of") return list.length ? !list.includes(s) : true;
  return true;
}

/**
 * Split active rules into OR-segments (AND within each).
 * @param {FilterRule[]} rules
 * @returns {FilterRule[][]}
 */
export function partitionFilterRules(rules) {
  const active = (rules ?? []).filter((r) => r && r.field && r.op);
  /** @type {FilterRule[][]} */
  const groups = [];
  /** @type {FilterRule[]} */
  let current = [];
  for (const rule of active) {
    if (rule.join === "or" && current.length) {
      groups.push(current);
      current = [rule];
    } else {
      current.push(rule);
    }
  }
  if (current.length) groups.push(current);
  return groups;
}

/**
 * @param {T[]} rows
 * @param {FilterRule[]} rules
 * @param {Record<string, (row: T) => unknown>} accessors
 * @param {FilterFieldDef[]} fields
 * @template T
 */
export function applyFilterRules(rows, rules, accessors, fields) {
  const groups = partitionFilterRules(rules);
  if (!groups.length) return rows;
  const byId = new Map(fields.map((f) => [f.id, f]));

  /** @param {T} row @param {FilterRule} rule */
  const matches = (row, rule) => {
    const get = accessors[rule.field];
    if (!get) return true;
    return matchRule(get(row), rule, byId.get(rule.field));
  };

  return rows.filter((row) => groups.some((group) => group.every((rule) => matches(row, rule))));
}

/** @returns {FilterRule} */
export function createEmptyRule(fieldId = "", join = "and") {
  return {
    id: `r_${Math.random().toString(36).slice(2, 10)}`,
    field: fieldId,
    op: "is",
    value: "",
    valueTo: null,
    join: join === "or" ? "or" : "and",
  };
}

/**
 * Clone rules with fresh ids (for presets / defaults).
 * @param {FilterRule[]} rules
 */
export function cloneFilterRules(rules) {
  return (rules ?? []).map((r, i) => ({
    ...r,
    id: createEmptyRule().id,
    join: i === 0 ? "and" : r.join === "or" ? "or" : "and",
  }));
}

/** Feltdefinitioner til kundelisten (Alle kunder / Pulse). */
/**
 * Ejer + serviceansvarlige (deptAssignees) som member-keys — til filteret
 * "Medarbejder / serviceansvarlig".
 * @param {Record<string, any>} client
 * @param {Array<{ id?: string; key?: string; name: string }>} [team]
 * @returns {string[]}
 */
export function collectServiceOwnerKeys(client, team = []) {
  /** @type {Set<string>} */
  const keys = new Set();
  const members = team.map((t) => ({
    key: String(t.key ?? t.id ?? ""),
    name: String(t.name ?? ""),
  })).filter((m) => m.key);

  /** @param {Record<string, any>} row */
  const collect = (row) => {
    if (row.owner) keys.add(String(row.owner));
    for (const raw of Object.values(row.deptAssignees ?? {})) {
      const s = String(raw ?? "").trim();
      if (!s) continue;
      keys.add(s);
      const resolved = resolveAssigneeToMemberKey(s, members);
      if (resolved) keys.add(resolved);
    }
  };
  collect(client);
  if (Array.isArray(client.brands)) {
    for (const b of client.brands) collect(b);
  }
  return [...keys];
}

export function clientDirectoryFilterFields(team = []) {
  const memberOpts = team.map((t) => ({ value: String(t.id), label: String(t.name) }));
  return [
    {
      id: "status",
      label: "Status",
      type: "enum",
      options: [
        { value: "active", label: "Aktiv" },
        { value: "paused", label: "Pause" },
        { value: "inactive", label: "Inaktiv / tabt" },
      ],
    },
    {
      id: "owner",
      label: "Ejer",
      type: "enum",
      options: memberOpts,
    },
    {
      id: "serviceOwner",
      label: "Medarbejder / serviceansvarlig",
      type: "enum",
      options: memberOpts,
    },
    {
      id: "service",
      label: "Service",
      type: "multi_enum",
      options: ALL_KNOWN_DEPARTMENTS.map((d) => ({ value: d.id, label: d.name })),
    },
    {
      id: "health",
      label: "Sundhed",
      type: "enum",
      options: [
        { value: "ok", label: "OK" },
        { value: "warn", label: "Advarsel" },
        { value: "bad", label: "Kritisk" },
      ],
    },
    {
      id: "industry",
      label: "Branche",
      type: "text",
    },
    {
      id: "retainer",
      label: "Retainer (kr)",
      type: "number",
    },
    {
      id: "margin",
      label: "Margin (%)",
      type: "number",
      displayScale: 100,
    },
    {
      id: "nps",
      label: "Seneste NPS",
      type: "number",
    },
    {
      id: "indeks",
      label: "Indeks",
      type: "number",
    },
    {
      id: "overBudget",
      label: "Over timebudget",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
  ];
}

/** @type {Record<string, (row: any) => unknown>} */
export const CLIENT_DIRECTORY_ACCESSORS = {
  status: (c) => c.status,
  owner: (c) => c.owner,
  serviceOwner: (c) => collectServiceOwnerKeys(c),
  service: (c) => {
    const own = Array.isArray(c.servicesActive) ? c.servicesActive.map(String) : [];
    if (!Array.isArray(c.brands)) return own;
    return [...new Set([...own, ...c.brands.flatMap((b) => (b.servicesActive ?? []).map(String))])];
  },
  health: (c) => c.health,
  industry: (c) => c.industry ?? "",
  retainer: (c) => c.retainer,
  margin: (c) => c.monthlyProfitMargin,
  nps: (c) => c.latestNps,
  indeks: (c) => c.indeks,
  overBudget: (c) =>
    typeof c.hoursBudget === "number" && c.hoursBudget > 0 && c.hoursThisMonth > c.hoursBudget,
};

/**
 * Accessors med team, så serviceansvarlige kan matches på member-key selv når
 * ClickUp har gemt display-navne i `deptAssignees`.
 * @param {Array<{ id?: string; key?: string; name: string }>} [team]
 */
export function clientDirectoryAccessors(team = []) {
  return {
    ...CLIENT_DIRECTORY_ACCESSORS,
    serviceOwner: (c) => collectServiceOwnerKeys(c, team),
  };
}

/** Hurtig-preset: skjul stoppede (inaktive) kunder. */
export const PRESET_ACTIVE_ONLY = {
  id: "preset-active-only",
  name: "Skjul stoppede",
  rules: [{ id: "p1", field: "status", op: "is_not", value: "inactive" }],
};

export const PRESET_ACTIVE_AND_PAUSED = {
  id: "preset-active-paused",
  name: "Aktive + pause",
  rules: [{ id: "p1", field: "status", op: "is_any_of", value: ["active", "paused"] }],
};

export const PRESET_NEEDS_ATTENTION = {
  id: "preset-needs-attention",
  name: "Kræver handling",
  rules: [
    { id: "p1", field: "status", op: "is_not", value: "inactive" },
    { id: "p2", field: "health", op: "is_any_of", value: ["warn", "bad"] },
  ],
};

export const PRESET_OVER_TIMEBUDGET = {
  id: "preset-over-budget",
  name: "Over timebudget",
  rules: [{ id: "p1", field: "overBudget", op: "is", value: "true" }],
};

export const PRESET_LOST_CLIENTS = {
  id: "preset-lost",
  name: "Tabte / stoppede",
  rules: [{ id: "p1", field: "status", op: "is", value: "inactive" }],
};

/** Built-in presets til kundelisten. */
export const CLIENT_DIRECTORY_BUILTIN_PRESETS = [
  PRESET_ACTIVE_ONLY,
  PRESET_ACTIVE_AND_PAUSED,
  PRESET_LOST_CLIENTS,
  PRESET_NEEDS_ATTENTION,
  PRESET_OVER_TIMEBUDGET,
];

/**
 * Feltdefinitioner til opgavelisten.
 * @param {{ id: string; name: string }[]} [clients]
 * @param {{ id: string; name: string }[]} [team]
 */
export function taskDirectoryFilterFields(clients = [], team = []) {
  return [
    {
      id: "status",
      label: "Status",
      type: "enum",
      options: [
        { value: "todo", label: "Todo" },
        { value: "doing", label: "I gang" },
        { value: "review", label: "Review" },
        { value: "done", label: "Færdig" },
        { value: "blocked", label: "Blokeret" },
        { value: "cancelled", label: "Annulleret" },
      ],
    },
    ...(SHOW_TASK_PRIORITY ?
      [
        {
          id: "priority",
          label: "Prioritet",
          type: "enum",
          options: [
            { value: "high", label: "Høj" },
            { value: "medium", label: "Medium" },
            { value: "low", label: "Lav" },
          ],
        },
      ]
    : []),
    {
      id: "assignee",
      label: "Ansvarlig",
      type: "enum",
      options: [
        { value: "__unassigned__", label: "Ikke tildelt" },
        ...team.map((t) => ({ value: String(t.id), label: String(t.name) })),
      ],
    },
    {
      id: "client",
      label: "Kunde",
      type: "enum",
      options: clients.map((c) => ({ value: String(c.id), label: String(c.name) })),
    },
    {
      id: "title",
      label: "Titel",
      type: "text",
    },
    {
      id: "overdue",
      label: "Overskredet",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
    {
      id: "billable",
      label: "Fakturerbar",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
  ];
}

/**
 * @param {string} [refIso]
 * @returns {Record<string, (row: any) => unknown>}
 */
export function taskDirectoryAccessors(refIso) {
  return {
    status: (t) => t.status,
    priority: (t) => t.priority,
    assignee: (t) => {
      const ids =
        Array.isArray(t.assigneeIds) && t.assigneeIds.length ?
          t.assigneeIds.map(String)
        : t.assigneeId?.trim() ?
          [String(t.assigneeId).trim()]
        : [];
      return ids.length ? ids : ["__unassigned__"];
    },
    client: (t) => t.clientId || t.clientName || "",
    title: (t) => t.title ?? "",
    overdue: (t) => {
      if (!t.dueDate || String(t.dueDate).trim() === "") return false;
      const done = t.status === "done" || t.status === "cancelled";
      const ref = refIso || new Date().toISOString().slice(0, 10);
      return !done && t.dueDate < ref;
    },
    billable: (t) => Boolean(t.billable),
  };
}

export const PRESET_TASKS_OPEN = {
  id: "preset-tasks-open",
  name: "Åbne opgaver",
  rules: [
    {
      id: "p1",
      field: "status",
      op: "is_any_of",
      value: ["todo", "doing", "review", "blocked"],
    },
  ],
};

export const PRESET_TASKS_HIGH_PRIO = {
  id: "preset-tasks-high",
  name: "Høj prioritet",
  rules: [{ id: "p1", field: "priority", op: "is", value: "high" }],
};

export const PRESET_TASKS_OVERDUE = {
  id: "preset-tasks-overdue",
  name: "Overskredet",
  rules: [{ id: "p1", field: "overdue", op: "is", value: "true" }],
};

export const PRESET_TASKS_DONE = {
  id: "preset-tasks-done",
  name: "Lukkede / historik",
  rules: [
    {
      id: "p1",
      field: "status",
      op: "is_any_of",
      value: ["done", "cancelled"],
    },
  ],
};

export const TASK_DIRECTORY_BUILTIN_PRESETS = [
  PRESET_TASKS_OPEN,
  ...(SHOW_TASK_PRIORITY ? [PRESET_TASKS_HIGH_PRIO] : []),
  PRESET_TASKS_OVERDUE,
  PRESET_TASKS_DONE,
];

/** Kontrakter */
export function contractDirectoryFilterFields(team = []) {
  return [
    {
      id: "accountStatus",
      label: "Status",
      type: "enum",
      options: [
        { value: "active", label: "Aktiv" },
        { value: "pending_signature", label: "Afventer signatur" },
        { value: "paused", label: "Pause" },
        { value: "ended", label: "Afsluttet" },
      ],
    },
    {
      id: "health",
      label: "Sundhed",
      type: "enum",
      options: [
        { value: "ok", label: "OK" },
        { value: "warn", label: "Advarsel" },
        { value: "bad", label: "Kritisk" },
      ],
    },
    {
      id: "owner",
      label: "Ejer",
      type: "enum",
      options: team.map((t) => ({ value: String(t.id), label: String(t.name) })),
    },
    { id: "clientName", label: "Kunde", type: "text" },
    { id: "kind", label: "Type", type: "text" },
    { id: "monthlyValue", label: "MRR (kr)", type: "number" },
    {
      id: "renewalSoon",
      label: "Fornyelse snart",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
  ];
}

/** @param {string} [renewalReferenceIso] */
export function contractDirectoryAccessors(renewalReferenceIso) {
  return {
    accountStatus: (c) => c.accountStatus,
    health: (c) => c.health,
    owner: (c) => c.ownerId,
    clientName: (c) => c.clientName ?? c.groupName ?? "",
    kind: (c) => c.kind ?? "",
    monthlyValue: (c) => c.monthlyValue,
    renewalSoon: (c) => contractNeedsRenewalSoon(c, 90, renewalReferenceIso),
  };
}

export const PRESET_CONTRACTS_ACTIVE = {
  id: "preset-contracts-active",
  name: "Aktive",
  rules: [{ id: "p1", field: "accountStatus", op: "is", value: "active" }],
};

export const PRESET_CONTRACTS_RENEWAL = {
  id: "preset-contracts-renewal",
  name: "Fornyelse snart",
  rules: [{ id: "p1", field: "renewalSoon", op: "is", value: "true" }],
};

export const CONTRACT_DIRECTORY_BUILTIN_PRESETS = [
  PRESET_CONTRACTS_ACTIVE,
  PRESET_CONTRACTS_RENEWAL,
];

/** NPS-kundeliste */
export function npsDirectoryFilterFields() {
  return [
    {
      id: "status",
      label: "Status",
      type: "enum",
      options: [
        { value: "active", label: "Aktiv" },
        { value: "paused", label: "Pause" },
        { value: "inactive", label: "Inaktiv" },
      ],
    },
    {
      id: "health",
      label: "Sundhed",
      type: "enum",
      options: [
        { value: "ok", label: "OK" },
        { value: "warn", label: "Advarsel" },
        { value: "bad", label: "Kritisk" },
      ],
    },
    { id: "nps", label: "Seneste NPS", type: "number" },
    {
      id: "sendEnabled",
      label: "NPS-send aktiv",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
    { id: "name", label: "Kunde", type: "text" },
  ];
}

export const NPS_DIRECTORY_ACCESSORS = {
  status: (c) => c.status,
  health: (c) => c.health,
  nps: (c) => c.latestNps ?? c.npsScore ?? null,
  sendEnabled: (c) => c.npsSendEnabled !== false,
  name: (c) => c.name ?? "",
};

export const PRESET_NPS_LOW = {
  id: "preset-nps-low",
  name: "NPS under 50",
  rules: [
    { id: "p1", field: "status", op: "is_not", value: "inactive" },
    { id: "p2", field: "nps", op: "lt", value: 50 },
  ],
};

export const NPS_DIRECTORY_BUILTIN_PRESETS = [PRESET_ACTIVE_ONLY, PRESET_NPS_LOW];

/** Knowledge Base */
export function kbDirectoryFilterFields(sections = [], authors = []) {
  return [
    {
      id: "section",
      label: "Sektion",
      type: "enum",
      options: sections.map((s) => ({ value: String(s.id), label: String(s.label ?? s.name) })),
    },
    {
      id: "author",
      label: "Forfatter",
      type: "enum",
      options: authors.map((a) => ({ value: String(a.id), label: String(a.name) })),
    },
    {
      id: "publication",
      label: "Publicering",
      type: "enum",
      options: [
        { value: "published", label: "Publiceret" },
        { value: "draft", label: "Kladde" },
      ],
    },
    { id: "title", label: "Titel", type: "text" },
  ];
}

export const KB_DIRECTORY_ACCESSORS = {
  section: (a) => a.sectionId ?? a.section ?? "",
  author: (a) => a.authorId ?? "",
  publication: (a) => (a.published === false || a.status === "draft" ? "draft" : "published"),
  title: (a) => a.title ?? "",
};

export const PRESET_KB_PUBLISHED = {
  id: "preset-kb-published",
  name: "Publiceret",
  rules: [{ id: "p1", field: "publication", op: "is", value: "published" }],
};

export const KB_DIRECTORY_BUILTIN_PRESETS = [PRESET_KB_PUBLISHED];

/** Team-roster */
export function teamDirectoryFilterFields(departments = []) {
  return [
    {
      id: "dept",
      label: "Afdeling",
      type: "enum",
      options: departments.map((d) => ({
        value: String(d.id ?? d.key),
        label: String(d.name ?? d.short ?? d.id),
      })),
    },
    {
      id: "active",
      label: "Aktiv",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
    { id: "name", label: "Navn", type: "text" },
    { id: "loadIndex", label: "Belægningsindex", type: "number" },
  ];
}

export const TEAM_DIRECTORY_ACCESSORS = {
  dept: (m) => {
    const keys = Array.isArray(m.disciplineKeys) ? m.disciplineKeys.filter(Boolean) : [];
    if (keys.length) return keys;
    return m.dept ? [String(m.dept)] : [];
  },
  active: (m) => m.active !== false && m.status !== "inactive",
  name: (m) => m.name ?? "",
  loadIndex: (m) => m.loadIndex ?? m.utilisation ?? null,
};

export const PRESET_TEAM_ACTIVE = {
  id: "preset-team-active",
  name: "Aktive",
  rules: [{ id: "p1", field: "active", op: "is", value: "true" }],
};

export const TEAM_DIRECTORY_BUILTIN_PRESETS = [PRESET_TEAM_ACTIVE];

/** Time entries */
export function timeDirectoryFilterFields(team = []) {
  return [
    {
      id: "billable",
      label: "Fakturerbar",
      type: "boolean",
      options: [
        { value: "true", label: "Ja" },
        { value: "false", label: "Nej" },
      ],
    },
    {
      id: "member",
      label: "Medarbejder",
      type: "enum",
      options: team.map((t) => ({ value: String(t.id ?? t.key), label: String(t.name) })),
    },
    { id: "client", label: "Kunde", type: "text" },
    { id: "desc", label: "Beskrivelse", type: "text" },
    { id: "duration", label: "Minutter", type: "number" },
  ];
}

export const TIME_DIRECTORY_ACCESSORS = {
  billable: (e) => {
    const slug = typeof e.clientSlug === "string" ? e.clientSlug.trim() : "";
    return e.billable !== false && slug.length > 0;
  },
  member: (e) => e.memberKey ?? e.memberId ?? "",
  client: (e) => e.clientName ?? e.clientSlug ?? "",
  desc: (e) => e.desc ?? e.taskTitle ?? "",
  duration: (e) => e.durationMinutes ?? 0,
};

export const PRESET_TIME_BILLABLE = {
  id: "preset-time-billable",
  name: "Fakturerbare",
  rules: [{ id: "p1", field: "billable", op: "is", value: "true" }],
};

export const TIME_DIRECTORY_BUILTIN_PRESETS = [PRESET_TIME_BILLABLE];

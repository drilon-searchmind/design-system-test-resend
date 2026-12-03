/**
 * Minimal Anthropic Messages API client (no SDK) for the Brand Core (internal: TOV) feature.
 * Uses structured output (`output_config.format = json_schema`) so the reply is always valid JSON.
 */

/**
 * Brand Core models (agency-locked; admins pick under Indstillinger).
 * `id` is the stored key, `apiId` the Anthropic model id, `effort` goes to `output_config.effort`.
 */
export const TOV_MODELS = [
  { id: "claude-opus-5-5-high", apiId: "claude-opus-5-5", label: "Claude Opus 5.5 (high)", effort: "high" },
  { id: "claude-opus-5-5", apiId: "claude-opus-5-5", label: "Claude Opus 5.5 (medium)", effort: "medium" },
  { id: "claude-sonnet-5-5", apiId: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (medium)", effort: "medium" },
];

export const DEFAULT_TOV_MODEL = "claude-opus-5-5-high";

/** @param {unknown} id */
export function resolveTovModel(id) {
  return TOV_MODELS.find((m) => m.id === id) ?? TOV_MODELS.find((m) => m.id === DEFAULT_TOV_MODEL) ?? TOV_MODELS[0];
}

/** Keywords Anthropic rejects on `output_config.format.json_schema` (→ HTTP 400). */
const UNSUPPORTED_CONSTRAINT_KEYS = [
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "maxItems",
  "uniqueItems",
  "patternProperties",
  "not",
];

/**
 * Strip JSON Schema keywords Claude structured outputs do not accept.
 * Moved constraints are appended to `description` so the model still sees the intent.
 * @param {unknown} schema
 * @returns {any}
 */
export function sanitizeClaudeJsonSchema(schema) {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) return schema.map(sanitizeClaudeJsonSchema);

  /** @type {Record<string, any>} */
  const src = /** @type {Record<string, any>} */ (schema);
  /** @type {Record<string, any>} */
  const out = {};
  /** @type {string[]} */
  const notes = [];

  for (const [key, value] of Object.entries(src)) {
    if (UNSUPPORTED_CONSTRAINT_KEYS.includes(key)) {
      notes.push(`${key}: ${JSON.stringify(value)}`);
      continue;
    }
    if (key === "minItems") {
      if (value === 0 || value === 1) out.minItems = value;
      else notes.push(`minItems: ${JSON.stringify(value)}`);
      continue;
    }
    if (key === "oneOf") {
      out.anyOf = sanitizeClaudeJsonSchema(value);
      continue;
    }
    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      /** @type {Record<string, any>} */
      const props = {};
      for (const [propKey, propSchema] of Object.entries(value)) {
        props[propKey] = sanitizeClaudeJsonSchema(propSchema);
      }
      out.properties = props;
      continue;
    }
    if (key === "items" || key === "additionalProperties") {
      out[key] = sanitizeClaudeJsonSchema(value);
      continue;
    }
    if (key === "anyOf" || key === "allOf" || key === "$defs" || key === "definitions") {
      out[key] = sanitizeClaudeJsonSchema(value);
      continue;
    }
    out[key] = value;
  }

  if (notes.length) {
    const hint = notes.join("; ");
    out.description = out.description ? `${out.description} (${hint})` : hint;
  }

  if (out.type === "object" || out.properties) {
    if (out.additionalProperties !== false) out.additionalProperties = false;
  }

  return out;
}

/**
 * @param {{
 *   model: string;
 *   system: string;
 *   content: Array<Record<string, any>>;
 *   schema: Record<string, any>;
 *   maxTokens?: number;
 * }} args
 * @returns {Promise<{ json: any; usage: { input: number; output: number }; model: string }>}
 */
export async function callClaudeJson({ model, system, content, schema, maxTokens = 16000 }) {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error("CLAUDE_API_KEY er ikke sat i miljøet");
  const spec = resolveTovModel(model);
  const safeSchema = sanitizeClaudeJsonSchema(schema);

  /** @param {boolean} strict */
  async function send(strict) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: spec.apiId,
        max_tokens: maxTokens,
        // Large schemas exceed the grammar limit of structured outputs: describe the schema in the prompt instead
        // (the reply is validated/normalised against the schema afterwards).
        system:
          strict ? system : (
            `${system}\n\nReturn ONLY one valid JSON object (no markdown fences, no commentary) that conforms exactly to this JSON Schema:\n${JSON.stringify(safeSchema)}`
          ),
        messages: [{ role: "user", content }],
        output_config: strict ?
          { effort: spec.effort, format: { type: "json_schema", schema: safeSchema } }
        : { effort: spec.effort },
      }),
    });
    const data = await res.json().catch(() => null);
    return { res, data };
  }

  let { res, data } = await send(true);
  if (!res.ok && /grammar is too large|too complex/i.test(data?.error?.message ?? "")) {
    ({ res, data } = await send(false));
  }
  if (!res.ok) {
    const msg = data?.error?.message ?? `Anthropic API fejl (${res.status})`;
    throw new Error(msg);
  }
  if (data?.stop_reason === "max_tokens") {
    throw new Error("Svaret blev afbrudt (max tokens). Prøv igen med mindre materiale.");
  }
  const text = (data?.content ?? [])
    .filter((b) => b?.type === "text")
    .map((b) => b.text)
    .join("");
  let json;
  try {
    json = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new Error("Modellen returnerede ugyldig JSON");
  }
  return {
    json,
    model: spec.id,
    usage: { input: data?.usage?.input_tokens ?? 0, output: data?.usage?.output_tokens ?? 0 },
  };
}

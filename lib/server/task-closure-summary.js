/**
 * Kort AI-resume når en opgave lukkes — gemmes på opgaven og vises i historik/kundekort.
 */

import { callClaudeJson, DEFAULT_TOV_MODEL } from "@/lib/tov/anthropic";

const CLOSURE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary"],
  properties: {
    summary: {
      type: "string",
      description: "2–4 sætninger på dansk om leverancer og resultat ved lukning",
    },
  },
};

/**
 * @param {{
 *   title: string;
 *   description?: string;
 *   hint?: string;
 *   clientName?: string;
 *   status: string;
 * }} task
 * @returns {Promise<string | null>}
 */
export async function generateTaskClosureSummary(task) {
  if (!process.env.CLAUDE_API_KEY) return null;
  const title = String(task.title ?? "").trim();
  if (!title) return null;

  const desc = String(task.description ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
  const hint = String(task.hint ?? "").trim().slice(0, 400);
  const clientName = String(task.clientName ?? "").trim();

  try {
    const result = await callClaudeJson({
      model: DEFAULT_TOV_MODEL,
      system:
        "Du skriver korte danske resumeer af afsluttede CRM-opgaver. Fokusér på leverancer og resultat. Ingen bullet lists. Maks 4 sætninger.",
      content: [
        {
          type: "text",
          text: [
            `Status: ${task.status}`,
            clientName ? `Kunde: ${clientName}` : "",
            `Titel: ${title}`,
            hint ? `Hint: ${hint}` : "",
            desc ? `Beskrivelse: ${desc}` : "",
            "Skriv et kort resume af hvad opgaven er lukket med.",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
      schema: CLOSURE_SCHEMA,
      maxTokens: 600,
    });
    const summary = String(result.json?.summary ?? "").trim();
    return summary ? summary.slice(0, 1200) : null;
  } catch {
    return null;
  }
}

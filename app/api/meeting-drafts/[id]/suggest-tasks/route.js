import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { suggestTasksFromMeetingDraft } from "@/lib/server/meeting-draft-tasks";
import { requireSession } from "@/lib/server/require-session";

export const maxDuration = 60;

/**
 * Claude: suggest CRM tasks from meeting draft action points (does not create).
 * @param {import('next/server').NextRequest} req
 * @param {{ params: Promise<{ id: string }> }} ctx
 */
export async function POST(req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { id } = await ctx.params;
  const includeTest = readIncludeTest(req);
  try {
    const body = await req.json().catch(() => ({}));
    const result = await suggestTasksFromMeetingDraft(authResult.session, includeTest, id, body);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke foreslå opgaver";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

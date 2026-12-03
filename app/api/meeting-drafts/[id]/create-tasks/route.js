import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { createTasksFromMeetingDraft } from "@/lib/server/meeting-draft-tasks";
import { requireSession } from "@/lib/server/require-session";

/**
 * Create user-confirmed tasks from meeting draft suggestions.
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
    const result = await createTasksFromMeetingDraft(authResult.session, includeTest, id, body);
    if (result.error && !result.created?.length) {
      return NextResponse.json(
        { error: result.error, failed: result.failed },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke oprette opgaver";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

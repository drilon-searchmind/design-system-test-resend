import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { discardMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * Discard a draft (soft). Hard-deleted later by retention cron.
 * @param {import('next/server').NextRequest} req
 * @param {{ params: Promise<{ id: string }> }} ctx
 */
export async function POST(req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { id } = await ctx.params;
  const includeTest = readIncludeTest(req);
  try {
    const result = await discardMeetingDraft(authResult.session, includeTest, id);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json({ draft: result.draft });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke kassere kladde";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { publishMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * Publish draft as a meeting note on the chosen client.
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
    const result = await publishMeetingDraft(authResult.session, includeTest, id, body);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json({ draft: result.draft, noteId: result.noteId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke udgive kladde";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

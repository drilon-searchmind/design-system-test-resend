import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { getMeetingDraft, updateMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * @param {import('next/server').NextRequest} req
 * @param {{ params: Promise<{ id: string }> }} ctx
 */
export async function GET(req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { id } = await ctx.params;
  const includeTest = readIncludeTest(req);
  try {
    const result = await getMeetingDraft(authResult.session, includeTest, id);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 404 });
    }
    return NextResponse.json({ draft: result.draft });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke hente kladde";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Edit draft body / client. Status publish fields in body are ignored.
 * @param {import('next/server').NextRequest} req
 * @param {{ params: Promise<{ id: string }> }} ctx
 */
export async function PATCH(req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { id } = await ctx.params;
  const includeTest = readIncludeTest(req);
  try {
    const body = await req.json().catch(() => ({}));
    const result = await updateMeetingDraft(authResult.session, includeTest, id, body);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json({ draft: result.draft });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke opdatere kladde";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

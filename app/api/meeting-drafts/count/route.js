import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { countPendingMeetingDrafts } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * Own pending draft count (optional clientId filter).
 * @param {import('next/server').NextRequest} req
 */
export async function GET(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const includeTest = readIncludeTest(req);
  const clientId = req.nextUrl.searchParams.get("clientId") ?? undefined;
  try {
    const result = await countPendingMeetingDrafts(authResult.session, includeTest, { clientId });
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke hente antal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

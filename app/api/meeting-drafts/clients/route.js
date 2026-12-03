import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { searchClientsForMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * Client picker for draft publish.
 * @param {import('next/server').NextRequest} req
 */
export async function GET(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const includeTest = readIncludeTest(req);
  const q = req.nextUrl.searchParams.get("q") ?? "";
  try {
    const result = await searchClientsForMeetingDraft(includeTest, q);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke søge kunder";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

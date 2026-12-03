import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { listMeetingDrafts, upsertMeetingDraft } from "@/lib/server/meeting-drafts-data";
import { requireSession } from "@/lib/server/require-session";

/**
 * List own meeting drafts.
 * @param {import('next/server').NextRequest} req
 */
export async function GET(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const includeTest = readIncludeTest(req);
  const sp = req.nextUrl.searchParams;
  try {
    const result = await listMeetingDrafts(authResult.session, includeTest, {
      status: sp.get("status") ?? "draft",
      clientId: sp.get("clientId") ?? undefined,
      limit: Number(sp.get("limit") || 100),
    });
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json({ drafts: result.drafts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke hente kladder";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Upsert draft (always status draft). Idempotent on (author, externalId).
 * @param {import('next/server').NextRequest} req
 */
export async function POST(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const includeTest = readIncludeTest(req);
  try {
    const body = await req.json().catch(() => ({}));
    const result = await upsertMeetingDraft(authResult.session, includeTest, body);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(
      { draft: result.draft, created: result.created },
      { status: result.created ? 201 : 200 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke oprette kladde";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

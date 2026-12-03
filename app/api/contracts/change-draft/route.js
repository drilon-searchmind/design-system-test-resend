import { NextResponse } from "next/server";

import { createContractChangeDraft } from "@/lib/server/contract-change-draft";
import { readIncludeTest } from "@/lib/server/include-test";
import { requireSession } from "@/lib/server/require-session";

/**
 * Create a real DB draft for «Kontraktændring».
 * @param {import('next/server').NextRequest} req
 */
export async function POST(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const includeTest = readIncludeTest(req);

  try {
    const body = await req.json().catch(() => ({}));
    const result = await createContractChangeDraft({
      clientId: typeof body?.clientId === "string" ? body.clientId : undefined,
      clientSlug: typeof body?.clientSlug === "string" ? body.clientSlug : undefined,
      label: typeof body?.label === "string" ? body.label : undefined,
      includeTest,
    });
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke oprette udkast";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

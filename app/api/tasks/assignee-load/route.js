import { NextResponse } from "next/server";

import { readIncludeTest } from "@/lib/server/include-test";
import { checkAssigneeLoad } from "@/lib/server/task-assignee-load";
import { requireSession } from "@/lib/server/require-session";

/**
 * Heads-up: er en ansvarlig allerede belastet omkring en deadline?
 * GET ?memberKey=&dueDate=YYYY-MM-DD&excludeTaskId=
 */
export async function GET(req) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const url = req.nextUrl;
  const memberKey = url.searchParams.get("memberKey") ?? "";
  const dueDate = url.searchParams.get("dueDate") ?? "";
  const excludeTaskId = url.searchParams.get("excludeTaskId") ?? "";

  try {
    const result = await checkAssigneeLoad({
      memberKey,
      dueDate,
      excludeTaskId: excludeTaskId || undefined,
      includeTest: readIncludeTest(req),
    });
    if ("error" in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Kunne ikke tjekke belastning" },
      { status: 500 },
    );
  }
}

import { NextResponse } from "next/server";

import { deleteFilterPreset } from "@/lib/server/filter-presets-data";
import { requireSession } from "@/lib/server/require-session";

export const dynamic = "force-dynamic";

/** DELETE — slet brugerens server-preset */
export async function DELETE(_req, ctx) {
  const auth = await requireSession();
  if ("response" in auth) return auth.response;
  const email = auth.session.user?.email;
  if (!email) return NextResponse.json({ error: "Mangler email", status: 401 }, { status: 401 });

  const id = String((await ctx.params)?.id ?? "").trim();
  try {
    const result = await deleteFilterPreset(email, id);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Kunne ikke slette" },
      { status: 500 },
    );
  }
}

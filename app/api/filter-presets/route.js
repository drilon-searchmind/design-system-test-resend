import { NextResponse } from "next/server";

import {
  createFilterPreset,
  listFilterPresetsForUser,
} from "@/lib/server/filter-presets-data";
import { requireSession } from "@/lib/server/require-session";

export const dynamic = "force-dynamic";

/** GET ?scope=clients-directory */
export async function GET(req) {
  const auth = await requireSession();
  if ("response" in auth) return auth.response;
  const email = auth.session.user?.email;
  if (!email) return NextResponse.json({ error: "Mangler email", status: 401 }, { status: 401 });

  const scope = new URL(req.url).searchParams.get("scope") ?? "";
  try {
    const presets = await listFilterPresetsForUser(email, scope);
    return NextResponse.json({ presets });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Kunne ikke hente presets" },
      { status: 500 },
    );
  }
}

/** POST { scope, name, rules, quickFilter? } */
export async function POST(req) {
  const auth = await requireSession();
  if ("response" in auth) return auth.response;
  const email = auth.session.user?.email;
  if (!email) return NextResponse.json({ error: "Mangler email", status: 401 }, { status: 401 });

  try {
    const body = await req.json().catch(() => ({}));
    const result = await createFilterPreset(email, body);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Kunne ikke gemme preset" },
      { status: 500 },
    );
  }
}

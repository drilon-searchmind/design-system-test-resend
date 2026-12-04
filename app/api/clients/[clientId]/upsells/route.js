import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/require-session";

/**
 * Frie opsalg/nedsalg er slået fra — MRR og salg skal bindes til underskrevet kontrakt
 * («Kontraktændring» / ny kontrakt). Historik oprettes automatisk ved underskrift.
 * @param {import('next/server').NextRequest} _req
 * @param {{ params: Promise<{ clientId: string }> }} _ctx
 */
export async function POST(_req, _ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  return NextResponse.json(
    {
      error:
        "Opsalg og nedsalg oprettes kun via kontrakt. Brug «Kontraktændring» eller send en ny kontrakt.",
    },
    { status: 405 },
  );
}
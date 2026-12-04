import { NextResponse } from "next/server";

import { getOrFetchClientFavicon } from "@/lib/server/client-favicon-cache";
import { requireSession } from "@/lib/server/require-session";

/**
 * Cached customer favicon. Fetches from Google once, then serves from Mongo.
 *
 * @param {import('next/server').NextRequest} _req
 * @param {{ params: Promise<{ clientId: string }> }} ctx
 */
export async function GET(_req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { clientId } = await ctx.params;
  try {
    const favicon = await getOrFetchClientFavicon(clientId);
    if (!favicon) {
      return new NextResponse(null, {
        status: 404,
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    return new NextResponse(new Uint8Array(favicon.data), {
      status: 200,
      headers: {
        "Content-Type": favicon.contentType,
        "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
        "X-Client-Logo-Domain": favicon.domain,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kunne ikke hente logo";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

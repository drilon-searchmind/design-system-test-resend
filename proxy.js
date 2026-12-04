import { NextResponse } from "next/server";

import { auth, hasGoogleOAuth, nextAuthAuth } from "@/auth";
import {
  isLoginPath,
  isPublicApiPath,
  isPublicPagePath,
} from "@/lib/auth/public-paths";
import { sanitizeLoginCallbackUrl } from "@/lib/auth/callback-url";
import { routes } from "@/config/routes";

/**
 * @param {import('next/server').NextRequest} request
 * @param {import('next-auth').Session | null | undefined} session
 */
function enforceAuth(request, session) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isLoggedIn = Boolean(session?.user);

  if (isApi) {
    if (isPublicApiPath(pathname)) {
      return NextResponse.next();
    }
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (isPublicPagePath(pathname)) {
    if (isLoginPath(pathname) && isLoggedIn) {
      const rawCb = request.nextUrl.searchParams.get("callbackUrl");
      const dest = sanitizeLoginCallbackUrl(
        typeof rawCb === "string" ? rawCb : undefined,
      );
      return NextResponse.redirect(new URL(dest, request.url));
    }
    return NextResponse.next();
  }

  if (!isLoggedIn) {
    const loginUrl = new URL(routes.login, request.url);
    loginUrl.searchParams.set(
      "callbackUrl",
      sanitizeLoginCallbackUrl(`${pathname}${search || ""}`),
    );
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

/**
 * Next.js 16 proxy (formerly middleware).
 * Default-deny: only public pages/APIs pass without a session.
 *
 * When Google SSO is configured we wrap with Auth.js so `req.auth` is populated.
 * Otherwise we fall back to the local/dev `auth()` helper.
 */
export const proxy =
  hasGoogleOAuth && typeof nextAuthAuth === "function" ?
    nextAuthAuth((req) => enforceAuth(req, req.auth))
  : async (request) => {
      const session = await auth();
      return enforceAuth(request, session);
    };

export const config = {
  matcher: [
    /*
     * Match all paths except static assets / image optimizer.
     * API is included so unauthenticated CRM API calls get 401.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

import { cookies } from "next/headers";

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import mongoose from "mongoose";

import { isGoogleWorkspaceSsoAllowed, normalizeEmail } from "@/lib/auth/workspace-sso";
import { accessTierFromUserDoc, syncGoogleOAuthUser } from "@/lib/auth/sync-oauth-user";
import { ACCESS_TIERS } from "@/lib/constants/access-tiers";
import User from "@/lib/db/models/user";
import { connectDb } from "@/lib/db/mongoose";
import { env } from "@/lib/env";
import { getMcpAuth } from "@/lib/mcp/auth-context";

/** When set, demo dev-session auth returns null (Log ud). */
const DEMO_SIGNED_OUT_COOKIE = "apex-demo-signed-out";

const DEV_SESSION = {
  user: {
    id: "dev-user",
    email: "dev@searchmind.dk",
    name: "Dev User",
    image: null,
    accessTier: ACCESS_TIERS.INTERNAL_FULL,
    isAdmin: false,
  },
  expires: "2099-01-01T00:00:00.000Z",
};

export const hasGoogleOAuth = Boolean(
  env.SSO_GOOGLE_CLIENT_ID && env.SSO_GOOGLE_CLIENT_SECRET,
);

const authSecret =
  env.AUTH_SECRET ??
  (hasGoogleOAuth ? undefined : "dev-auth-secret-not-for-production");

async function isDemoSignedOut() {
  const store = await cookies();
  return store.get(DEMO_SIGNED_OUT_COOKIE)?.value === "1";
}

async function getDevSessionPayload() {
  if (await isDemoSignedOut()) return null;

  try {
    await connectDb();
    const user = await User.findOne({ email: normalizeEmail(DEV_SESSION.user.email) })
      .select("_id name email image accessTier isAdmin")
      .lean();
    if (user?._id) {
      return {
        user: {
          id: String(user._id),
          email: String(user.email ?? DEV_SESSION.user.email),
          name: String(user.name ?? DEV_SESSION.user.name),
          image: user.image ? String(user.image) : null,
          accessTier: accessTierFromUserDoc(user),
          isAdmin: user.isAdmin === true,
        },
        expires: DEV_SESSION.expires,
      };
    }
  } catch {
    /* fall through to static dev session */
  }

  return DEV_SESSION;
}

async function markSignedOut() {
  const store = await cookies();
  store.set(DEMO_SIGNED_OUT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
}

async function clearSignedOut() {
  const store = await cookies();
  store.delete(DEMO_SIGNED_OUT_COOKIE);
}

const jsonResponse = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });

function authRouteAction(pathname) {
  const segments = pathname.split("/").filter(Boolean);
  return segments[segments.length - 1] ?? "";
}

function isSignInOrCallbackPath(pathname) {
  return pathname.includes("/signin") || pathname.includes("/callback");
}

const nextAuth = hasGoogleOAuth
  ? NextAuth({
      secret: authSecret,
      trustHost: true,
      providers: [
        Google({
          clientId: env.SSO_GOOGLE_CLIENT_ID,
          clientSecret: env.SSO_GOOGLE_CLIENT_SECRET,
        }),
      ],
      callbacks: {
        async signIn({ user, account }) {
          if (account?.provider === "google") {
            const email = normalizeEmail(user.email);
            if (!isGoogleWorkspaceSsoAllowed(email)) {
              return "/login?error=forbidden_workspace";
            }
            await connectDb();
            const provisioned = await User.findOne({ email }).select("_id").lean();
            if (!provisioned) {
              return "/login?error=not_provisioned";
            }
          }
          await clearSignedOut();
          return true;
        },
        async jwt({ token, user, account }) {
          if (account?.provider === "google" && user?.email && account.providerAccountId) {
            const mongoUserId = await syncGoogleOAuthUser({
              email: user.email,
              name: user.name,
              image: user.image,
              googleSubject: account.providerAccountId,
            });
            if (mongoUserId) {
              token.userId = mongoUserId;
              await connectDb();
              const dbUser = await User.findById(mongoUserId).select("accessTier isAdmin").lean();
              if (dbUser) {
                token.accessTier = accessTierFromUserDoc(dbUser);
                token.isAdmin = dbUser.isAdmin === true;
              }
            }
          }
          if (user && !token.accessTier) {
            token.accessTier = ACCESS_TIERS.INTERNAL_FULL;
          }
          if (user && token.isAdmin == null) {
            token.isAdmin = false;
          }
          return token;
        },
        async session({ session, token }) {
          if (session.user) {
            let mongoUserId =
              typeof token.userId === "string" && mongoose.Types.ObjectId.isValid(token.userId) ?
                token.userId
              : null;

            if (!mongoUserId && session.user.email) {
              await connectDb();
              const byEmail = await User.findOne({ email: normalizeEmail(session.user.email) })
                .select("_id name email image accessTier isAdmin")
                .lean();
              if (byEmail?._id) {
                mongoUserId = String(byEmail._id);
                if (byEmail.name) session.user.name = String(byEmail.name);
                if (byEmail.email) session.user.email = String(byEmail.email);
                session.user.image = byEmail.image ? String(byEmail.image) : null;
                session.user.accessTier = accessTierFromUserDoc(byEmail);
                session.user.isAdmin = byEmail.isAdmin === true;
              }
            }

            session.user.id = mongoUserId ?? (typeof token.sub === "string" ? token.sub : session.user.id);
            session.user.accessTier =
              /** @type {string} */ (token.accessTier) ?? ACCESS_TIERS.INTERNAL_FULL;
            session.user.isAdmin = token.isAdmin === true;

            if (mongoUserId) {
              await connectDb();
              const dbUser = await User.findById(mongoUserId).select("name email image accessTier isAdmin").lean();
              if (dbUser) {
                if (dbUser.name) session.user.name = String(dbUser.name);
                if (dbUser.email) session.user.email = String(dbUser.email);
                session.user.image = dbUser.image ? String(dbUser.image) : null;
                session.user.accessTier = accessTierFromUserDoc(dbUser);
                session.user.isAdmin = dbUser.isAdmin === true;
              }
            }
          }
          return session;
        },
      },
      pages: {
        signIn: "/login",
        error: "/login",
      },
    })
  : null;

const nextHandlers = nextAuth?.handlers;

export const handlers = {
  GET: async (request) => {
    const pathname = new URL(request.url).pathname;
    const action = authRouteAction(pathname);

    if (!hasGoogleOAuth) {
      if (action === "signout") {
        await markSignedOut();
        return jsonResponse({ url: "/" });
      }
      return jsonResponse(await getDevSessionPayload());
    }

    return nextHandlers.GET(request);
  },
  POST: async (request) => {
    const pathname = new URL(request.url).pathname;
    const action = authRouteAction(pathname);

    if (!hasGoogleOAuth) {
      if (action === "signout") {
        await markSignedOut();
        return jsonResponse({ url: "/" });
      }
      if (isSignInOrCallbackPath(pathname)) {
        await clearSignedOut();
        return jsonResponse({ url: "/pulse" });
      }
      return jsonResponse({});
    }

    return nextHandlers.POST(request);
  },
};

/** Fake local session only in non-production when Google SSO is not configured. */
const allowDevSession =
  !hasGoogleOAuth && process.env.NODE_ENV !== "production";

/**
 * NextAuth's `auth` (middleware-capable) when Google SSO is configured.
 * Prefer `auth()` for session reads in RSC / route handlers.
 */
export const nextAuthAuth = nextAuth?.auth ?? null;

export async function auth(...args) {
  const mcp = getMcpAuth();
  if (mcp) return mcp.session;
  if (!hasGoogleOAuth) {
    if (!allowDevSession) return null;
    return getDevSessionPayload();
  }
  return nextAuth.auth(...args);
}

export async function signIn(...args) {
  if (!hasGoogleOAuth) {
    await clearSignedOut();
    return;
  }
  return nextAuth.signIn(...args);
}

export async function signOut(...args) {
  await markSignedOut();
  if (!hasGoogleOAuth) {
    return;
  }
  return nextAuth.signOut(...args);
}

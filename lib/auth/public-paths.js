import { routes } from "@/config/routes";

/**
 * Exact page paths that do not require a session.
 * CRM/workspace routes are never listed here.
 */
const PUBLIC_PAGE_EXACT = new Set([
  routes.home,
  routes.login,
  routes.signUp,
  routes.privacy,
  routes.terms,
  routes.featureStatus,
]);

/**
 * Tokenized customer flows (signing / NPS) — not CRM, but must stay reachable without SSO.
 */
const PUBLIC_PAGE_PREFIXES = ["/contracts/s/", "/nps/s/"];

/**
 * @param {string} pathname
 */
export function isPublicPagePath(pathname) {
  const path = pathname.split("?")[0] || "/";
  if (PUBLIC_PAGE_EXACT.has(path)) return true;
  return PUBLIC_PAGE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/**
 * API routes that authenticate themselves (OAuth, tokens, webhooks, health).
 * Everything else under `/api` requires a session at the proxy layer.
 *
 * @param {string} pathname
 */
export function isPublicApiPath(pathname) {
  const path = pathname.split("?")[0] || "/";
  if (path.startsWith("/api/auth")) return true;
  if (path === "/api/health") return true;
  if (path.startsWith("/api/webhooks/")) return true;
  if (path === "/api/cron") return true;
  if (path.startsWith("/api/contracts/sign/")) return true;
  if (path.startsWith("/api/nps/respond/")) return true;
  if (path === "/api/mcp" || path.startsWith("/api/mcp/")) return true;
  if (path.startsWith("/api/mcp-oauth")) return true;
  return false;
}

/**
 * @param {string} pathname
 */
export function isLoginPath(pathname) {
  const path = pathname.split("?")[0] || "/";
  return path === routes.login || path === routes.signUp;
}

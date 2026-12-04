import { routes } from "./routes";

/**
 * Paths protected by auth middleware (same set as CRM shell destinations).
 */
export const WORKSPACE_ROUTE_PREFIXES = [
  routes.dashboard,
  routes.settings,
  routes.pulse,
  routes.clients,
  routes.contracts,
  routes.tasks,
  routes.calendar,
  routes.templates,
  routes.time,
  routes.workload,
  routes.nps,
  routes.tov,
  routes.kb,
  routes.team,
  routes.users,
  routes.notifications,
  routes.kladder,
  routes.reports,
  routes.toolbox,
  routes.chat,
];

/**
 * @param {string} pathname
 */
export function isWorkspacePath(pathname) {
  return WORKSPACE_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

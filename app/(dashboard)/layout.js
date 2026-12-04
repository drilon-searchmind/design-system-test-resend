import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { CrmShell } from "@/components/crm/crm-shell";
import { routes } from "@/config/routes";

/**
 * Authenticated workspace — defense in depth on top of `proxy.js`.
 * Never render CRM chrome without a session.
 */
export default async function DashboardRouteGroupLayout({ children }) {
  const session = await auth();
  if (!session?.user) {
    redirect(routes.login);
  }

  return <CrmShell>{children}</CrmShell>;
}

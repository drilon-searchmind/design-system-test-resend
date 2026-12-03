import { redirect } from "next/navigation";

import { PulseDashboard } from "@/components/pulse/pulse-dashboard";
import { routes } from "@/config/routes";
import { shellMainStudio } from "@/config/shell";
import { auth } from "@/auth";
import { cn } from "@/lib/utils";

export const metadata = { title: "Agency Pulse · Searchmind 1337 OS" };

export default async function PulsePage() {
  const session = await auth();
  if (!session?.user?.isAdmin) {
    redirect(routes.clients);
  }

  return (
    <main className={cn(shellMainStudio)}>
      <PulseDashboard />
    </main>
  );
}

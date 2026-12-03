import { Suspense } from "react";

import { KladderPageClient } from "@/components/kladder/kladder-page-client";
import { shellMainStudio } from "@/config/shell";
import { cn } from "@/lib/utils";

export const metadata = { title: "Kladder · Searchmind 1337 OS" };

function KladderFallback() {
  return (
    <div className="space-y-4">
      <div className="h-10 w-48 animate-pulse rounded-lg bg-skeleton" />
      <div className="h-64 animate-pulse rounded-2xl bg-skeleton" />
    </div>
  );
}

export default function KladderPage() {
  return (
    <main className={cn(shellMainStudio)}>
      <Suspense fallback={<KladderFallback />}>
        <KladderPageClient />
      </Suspense>
    </main>
  );
}

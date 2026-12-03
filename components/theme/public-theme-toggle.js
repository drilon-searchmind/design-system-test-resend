"use client";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";

/** Floating theme control for public layouts without a topbar. */

/** @param {{ className?: string }} props */
export function PublicThemeToggle({ className }) {
  return (
    <div className={cn("fixed right-4 top-4 z-50", className)}>
      <ThemeToggle />
    </div>
  );
}

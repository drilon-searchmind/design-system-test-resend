"use client";

import { setStoredTheme, useTheme } from "@/components/theme/use-theme";
import { cn } from "@/lib/utils";

/** Appearance control — dark (default) / light, persisted as apex-theme. */

export function ThemePreference() {
  const theme = useTheme();

  return (
    <div className="max-w-lg tally-panel p-6">
      <h2 className="font-sans text-base font-semibold text-fg">Udseende</h2>
      <p className="mt-2 font-sans text-sm text-fg-muted">
        Vælg mørkt eller lyst tema. Valget gemmes på denne enhed og gælder hele 1337 OS.
      </p>
      <div className="mt-4 inline-flex rounded-full border border-border p-0.5">
        <button
          type="button"
          className={cn(
            "rounded-full px-4 py-2 font-sans text-sm font-medium transition",
            theme === "dark" ? "bg-surface-active text-fg" : "text-fg-muted hover:text-fg",
          )}
          aria-pressed={theme === "dark"}
          onClick={(e) => setStoredTheme("dark", e)}
        >
          Mørk
        </button>
        <button
          type="button"
          className={cn(
            "rounded-full px-4 py-2 font-sans text-sm font-medium transition",
            theme === "light" ? "bg-surface-active text-fg" : "text-fg-muted hover:text-fg",
          )}
          aria-pressed={theme === "light"}
          onClick={(e) => setStoredTheme("light", e)}
        >
          Lys
        </button>
      </div>
    </div>
  );
}

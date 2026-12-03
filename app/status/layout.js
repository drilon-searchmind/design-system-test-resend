import { PublicThemeToggle } from "@/components/theme/public-theme-toggle";

/** Public feature status — no CRM shell, no auth required. */
export default function FeatureStatusLayout({ children }) {
  return (
    <div data-surface="marketing-tally" className="flex min-h-screen flex-1 flex-col bg-canvas text-fg">
      <PublicThemeToggle />
      {children}
    </div>
  );
}

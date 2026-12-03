import { PublicThemeToggle } from "@/components/theme/public-theme-toggle";

export default function ContractSignLayout({ children }) {
  return (
    <div
      data-surface="marketing-tally"
      className="flex min-h-screen flex-1 flex-col items-center justify-center bg-canvas text-fg"
    >
      <PublicThemeToggle />
      {children}
    </div>
  );
}

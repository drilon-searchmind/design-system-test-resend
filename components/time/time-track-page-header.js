import { tallyBtnGhost } from "@/lib/ui/tally-chrome";
import { cn } from "@/lib/utils";

/**
 * Compact timer chrome (kept for reuse outside the modal shell).
 * @param {{ onClose?: (() => void) | null; closeLabel?: string; title?: string }} props
 */
export function TimeTrackPageHeader({
  onClose = null,
  closeLabel = "Luk",
  title = "Timer",
}) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-border pb-3">
      <h2 className="font-sans text-[14px] font-semibold tracking-tight text-fg">{title}</h2>
      {onClose ?
        <button type="button" onClick={onClose} className={cn(tallyBtnGhost, "h-8 px-3 text-[12px]")}>
          {closeLabel}
        </button>
      : null}
    </header>
  );
}

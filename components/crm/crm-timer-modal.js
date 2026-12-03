"use client";

import { TimeTrackRunner } from "@/components/time/time-track-runner";

import { CrmDialog } from "./crm-dialog";
import { useTimerModal } from "./timer-modal-context";

export function CrmTimerModal() {
  const { open, closeTimer } = useTimerModal();

  return (
    <CrmDialog
      open={open}
      onClose={closeTimer}
      ariaLabel="Timer"
      maxWidthClass="w-[min(100vw-1.5rem,440px)]"
    >
      <div className="flex max-h-[min(90vh,720px)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
          <h2 className="font-sans text-[14px] font-semibold tracking-tight text-fg">Timer</h2>
          <button
            type="button"
            onClick={closeTimer}
            aria-label="Luk"
            className="inline-flex size-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
          >
            <span className="text-[18px] leading-none font-light" aria-hidden>
              ×
            </span>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5 md:py-5">
          <TimeTrackRunner />
        </div>
      </div>
    </CrmDialog>
  );
}

import { cn } from "@/lib/utils";

/**
 * White “PDF paper” chrome for signing / preview.
 * Colors are hardcoded so dark app theme never washes out body text.
 *
 * @param {{
 *   html: string;
 *   className?: string;
 *   maxHeightClass?: string;
 * }} props
 */
export function ContractPaperFrame({
  html,
  className,
  maxHeightClass = "max-h-[min(62vh,720px)]",
}) {
  return (
    <div
      className={cn(
        "contract-paper-frame mt-6 overflow-hidden rounded-sm border border-border bg-[#eceae4] shadow-[0_16px_48px_rgba(0,0,0,0.1)]",
        className,
      )}
      style={{ colorScheme: "light" }}
    >
      <div className="flex items-center justify-between border-b border-black/10 bg-white/75 px-4 py-2">
        <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-[#82868e]">
          Kontraktdokument
        </span>
        <span className="font-sans text-[10px] tabular-nums text-[#82868e]">PDF-visning · A4</span>
      </div>
      <div className={cn("overflow-y-auto px-3 py-6 sm:px-8", maxHeightClass)}>
        <article
          className="contract-paper mx-auto min-h-[70vh] max-w-[42rem] bg-white px-8 py-10 text-[#171b22] shadow-sm ring-1 ring-black/5 sm:px-12 sm:py-12"
          // Trusted HTML from our own markdown → HTML pipeline
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
      <style>{CONTRACT_PAPER_CSS}</style>
    </div>
  );
}

/** Scoped paper typography — always dark-on-white (theme-independent). */
const CONTRACT_PAPER_CSS = `
  .contract-paper,
  .contract-paper * {
    color: inherit;
  }
  .contract-paper {
    color: #171b22;
  }
  .contract-paper .paper-brandbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 14px;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 1.5rem;
  }
  .contract-paper .paper-brand {
    font-weight: 600;
    font-size: 13px;
    letter-spacing: -0.01em;
    color: #171b22;
  }
  .contract-paper .paper-brand small {
    display: block;
    font-weight: 500;
    font-size: 9.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #82868e;
    line-height: 1.2;
  }
  .contract-paper .paper-eyebrow {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #4a5ce0;
    margin: 0 0 8px;
  }
  .contract-paper .paper-title {
    font-size: 1.65rem;
    line-height: 1.15;
    letter-spacing: -0.02em;
    font-weight: 600;
    margin: 0 0 1rem;
    color: #171b22;
  }
  .contract-paper .paper-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 28px;
    background: #f3f5f8;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    padding: 12px 16px;
    margin-bottom: 1.25rem;
  }
  .contract-paper .paper-meta dt {
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #82868e;
  }
  .contract-paper .paper-meta dd {
    margin: 2px 0 0;
    font-weight: 600;
    font-size: 13px;
    color: #171b22;
  }
  .contract-paper .paper-body {
    font-size: 13.5px;
    line-height: 1.65;
    color: #1a1d24;
  }
  .contract-paper .paper-body h2,
  .contract-paper .paper-body h3,
  .contract-paper .paper-evidence h2 {
    margin: 1.4rem 0 0.4rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: #171b22;
  }
  .contract-paper .paper-body h2,
  .contract-paper .paper-evidence h2 {
    font-size: 15px;
    padding-top: 1rem;
    border-top: 1px solid #e5e7eb;
  }
  .contract-paper .paper-body h3 {
    font-size: 13.5px;
  }
  .contract-paper .paper-body p {
    margin: 0 0 0.65rem;
    color: #1a1d24;
  }
  .contract-paper .paper-body ul {
    list-style: none;
    padding: 0;
    margin: 0 0 0.75rem;
  }
  .contract-paper .paper-body li {
    position: relative;
    padding-left: 1.1rem;
    margin: 0.2rem 0;
    color: #1a1d24;
  }
  .contract-paper .paper-body li::before {
    content: "";
    position: absolute;
    left: 0.25rem;
    top: 0.62em;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #4a5ce0;
  }
  .contract-paper .paper-chip {
    display: inline-block;
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1;
    padding: 5px 9px;
    border-radius: 999px;
    border: 1px solid transparent;
  }
  .contract-paper .paper-chip-ok {
    background: #dcf2e3;
    color: #0e9254;
    border-color: #b7e4c7;
  }
  .contract-paper .paper-chip-warn {
    background: #ffefd5;
    color: #9a6a00;
    border-color: #f5d9a6;
  }
  .contract-paper .paper-sig,
  .contract-paper .paper-evidence {
    margin-top: 2rem;
    background: #f3f5f8;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 1.1rem 1.2rem;
    color: #171b22;
  }
  .contract-paper .paper-sig-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.65rem;
  }
  .contract-paper .paper-sig h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #171b22;
  }
  .contract-paper .paper-sig dl {
    margin: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px 24px;
  }
  .contract-paper .paper-sig dt {
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #82868e;
  }
  .contract-paper .paper-sig dd {
    margin: 2px 0 0;
    font-weight: 500;
    overflow-wrap: anywhere;
    color: #171b22;
  }
  .contract-paper .paper-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 10px;
    word-break: break-all;
  }
  .contract-paper .paper-muted {
    color: #595e66;
    font-size: 11px;
    margin: 0.75rem 0 0;
  }
  .contract-paper .paper-evidence ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .contract-paper .paper-evidence li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0.55rem 0;
    border-top: 1px solid #e5e7eb;
    font-size: 12.5px;
    color: #171b22;
  }
  .contract-paper .paper-evidence li:first-child {
    border-top: 0;
  }
  .contract-paper .paper-evidence li span {
    color: #595e66;
    font-size: 12px;
  }
  @media (max-width: 640px) {
    .contract-paper .paper-sig dl {
      grid-template-columns: 1fr;
    }
  }
  @media print {
    .contract-paper-frame {
      border: 0 !important;
      box-shadow: none !important;
      background: #fff !important;
    }
    .contract-paper-frame > div:first-child {
      display: none !important;
    }
    .contract-paper-frame > div:nth-child(2) {
      max-height: none !important;
      overflow: visible !important;
      padding: 0 !important;
    }
  }
`;

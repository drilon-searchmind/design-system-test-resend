"use client";

import { cn } from "@/lib/utils";

/**
 * @typedef {{
 *   id: string;
 *   at: string;
 *   kind: string;
 *   label: string;
 *   detail?: string;
 *   done?: boolean;
 * }} TimelineEvent
 */

const PIPELINE = [
  { kind: "sent", label: "Sendt" },
  { kind: "opened", label: "Mail / link åbnet" },
  { kind: "unlocked", label: "Verificeret (adgangskode)" },
  { kind: "page_view", label: "Dokument læst" },
  { kind: "signed", label: "Underskrevet" },
  { kind: "sealed", label: "Forseglet" },
];

/**
 * Seller-facing GetAccept-style timeline for a contract invite.
 *
 * @param {{
 *   events?: TimelineEvent[];
 *   status?: string;
 *   signerEmail?: string;
 *   expiresAt?: string;
 *   className?: string;
 * }} props
 */
export function ContractSigningTimeline({
  events = [],
  status = "",
  signerEmail = "",
  expiresAt = "",
  className,
}) {
  const byKind = new Map();
  for (const e of events) {
    const prev = byKind.get(e.kind);
    if (!prev || new Date(e.at).getTime() > new Date(prev.at).getTime()) {
      byKind.set(e.kind, e);
    }
  }

  const sealed = Boolean(byKind.get("signed") || byKind.get("sealed") || status === "signed");
  if (sealed && !byKind.has("sealed")) {
    const signed = byKind.get("signed");
    byKind.set("sealed", {
      id: "sealed",
      kind: "sealed",
      label: "Forseglet",
      at: signed?.at ?? new Date().toISOString(),
      detail: "Dokument-hash og bevis er låst",
      done: true,
    });
  }

  const latestIdx = PIPELINE.reduce((acc, step, i) => (byKind.has(step.kind) ? i : acc), -1);

  return (
    <section
      className={cn("tally-panel p-4 md:p-[var(--ds-studio-pad-main)]", className)}
      aria-labelledby="contract-signing-timeline"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="contract-signing-timeline"
            className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft"
          >
            Underskriftsforløb
          </h2>
          <p className="mt-1 font-sans text-[12px] text-fg-muted">
            {signerEmail ? `Modtager: ${signerEmail}` : "Sporing af e-mail, åbning og underskrift"}
            {expiresAt ?
              ` · Udløber ${new Date(expiresAt).toLocaleDateString("da-DK", { dateStyle: "medium" })}`
            : ""}
          </p>
        </div>
        <StatusChip status={status} sealed={sealed} />
      </div>

      <ol className="mt-5 space-y-0">
        {PIPELINE.map((step, i) => {
          const hit = byKind.get(step.kind);
          const done = Boolean(hit) || (step.kind === "sealed" && sealed);
          const current = !done && i === latestIdx + 1;
          return (
            <li key={step.kind} className="relative flex gap-3 pb-4 last:pb-0">
              {i < PIPELINE.length - 1 ?
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-[7px] top-4 h-[calc(100%-8px)] w-px",
                    done ? "bg-agency-good/50" : "bg-border",
                  )}
                />
              : null}
              <span
                aria-hidden
                className={cn(
                  "relative z-[1] mt-1 size-3.5 shrink-0 rounded-full border-2",
                  done ?
                    "border-agency-good bg-agency-good"
                  : current ?
                    "border-agency-brand bg-agency-brand-soft"
                  : "border-border bg-canvas",
                )}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "font-sans text-[13px] font-semibold",
                    done || current ? "text-fg" : "text-fg-quiet",
                  )}
                >
                  {step.label}
                </p>
                {hit ?
                  <p className="mt-0.5 font-sans text-[12px] text-fg-muted">
                    {formatAt(hit.at)}
                    {hit.detail ? ` · ${hit.detail}` : ""}
                  </p>
                : current ?
                  <p className="mt-0.5 font-sans text-[12px] text-fg-quiet">Afventer…</p>
                : null}
              </div>
            </li>
          );
        })}
      </ol>

      {events.length > 0 ?
        <details className="mt-4 border-t border-border-soft pt-3">
          <summary className="cursor-pointer font-sans text-[12px] font-medium text-fg-muted">
            Alle hændelser ({events.length})
          </summary>
          <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
            {[...events]
              .toSorted((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
              .map((e) => (
                <li key={e.id} className="font-sans text-[11px] text-fg-muted">
                  <span className="tabular-nums text-fg-quiet">{formatAt(e.at)}</span>
                  {" · "}
                  <span className="text-fg">{e.label}</span>
                  {e.detail ? ` — ${e.detail}` : ""}
                </li>
              ))}
          </ul>
        </details>
      : null}
    </section>
  );
}

/** @param {string} iso */
function formatAt(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("da-DK", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  });
}

/**
 * @param {{ status?: string; sealed?: boolean }} props
 */
function StatusChip({ status, sealed }) {
  const label =
    sealed || status === "signed" ? "Forseglet"
    : status === "unlocked" ? "Åbnet"
    : status === "pending" || status === "pending_signature" ? "Afventer"
    : status === "expired" || status === "revoked" ? "Udløbet"
    : status || "—";
  const tone =
    sealed || status === "signed" ? "good"
    : status === "expired" || status === "revoked" ? "bad"
    : "brand";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 font-sans text-[11px] font-semibold",
        tone === "good" && "border-agency-good-border bg-agency-good-soft text-agency-good",
        tone === "bad" && "border-agency-bad-border bg-agency-bad-soft text-agency-bad",
        tone === "brand" && "border-agency-brand-border bg-agency-brand-soft text-agency-brand",
      )}
    >
      {label}
    </span>
  );
}

import Link from "next/link";

import { routes } from "@/config/routes";
import { site } from "@/config/site";
import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

const primaryLinkClass =
  "inline-flex items-center justify-center gap-2 rounded-full bg-solid-cta-bg px-6 py-3.5 text-center text-base font-medium text-solid-cta-fg transition hover:bg-solid-cta-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const ghostLinkClass =
  "inline-flex items-center justify-center rounded-full border border-border px-6 py-3.5 text-base font-medium text-fg transition hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className={cn(
        "relative overflow-clip pb-16 pt-32 sm:pb-24 sm:pt-36 md:pb-28 md:pt-40",
        shellPaddingX,
      )}
    >
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          backgroundImage: [
            "radial-gradient(ellipse 70% 50% at 15% 20%, color-mix(in oklch, var(--agency-brand) 18%, transparent), transparent 55%)",
            "radial-gradient(ellipse 55% 45% at 90% 10%, color-mix(in oklch, var(--agency-ok) 12%, transparent), transparent 50%)",
            "linear-gradient(to right, color-mix(in oklch, var(--tally-ink-0) 5%, transparent) 1px, transparent 1px)",
            "linear-gradient(to bottom, color-mix(in oklch, var(--tally-ink-0) 5%, transparent) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "auto, auto, 56px 56px, 56px 56px",
          maskImage: "radial-gradient(ellipse 85% 70% at 50% 30%, black 25%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 85% 70% at 50% 30%, black 25%, transparent 75%)",
        }}
      />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-10 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
        <div className="flex max-w-3xl flex-col gap-8">
          <p className="font-sans text-xs uppercase tracking-[0.1em] text-fg-soft">
            {site.branding}
          </p>

          <div className="flex flex-col gap-5">
            <h1
              id="hero-heading"
              className="text-display-hero max-w-[16ch] text-fg"
            >
              Agency OS for the whole Searchmind desk.
            </h1>
            <p className="max-w-[42ch] text-lg leading-relaxed text-fg-muted md:text-[1.125rem]">
              Clients, contracts, tasks, time, Pulse and knowledge — one signed-in
              workspace that replaces the patchwork of ClickUp, GetAccept and Toggl.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link className={primaryLinkClass} href={routes.login}>
              Log ind med Google
              <span aria-hidden>→</span>
            </Link>
            <Link className={ghostLinkClass} href={routes.featureStatus}>
              Se status
            </Link>
          </div>
        </div>

        <aside
          className="w-full max-w-md shrink-0 rounded-[24px] border border-border bg-surface-card/80 p-5 shadow-[0_24px_60px_color-mix(in_oklch,var(--tally-ink-0)_8%,transparent)] backdrop-blur-sm"
          aria-label="Eksempel på kunde-overblik"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border-soft pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-agency-brand-soft text-[11px] font-semibold text-agency-brand">
                AC
              </span>
              <div>
                <p className="font-sans text-[13px] font-semibold text-fg">Kunde-overblik</p>
                <p className="font-sans text-[11px] text-fg-quiet">Retainer · tid · margin · NPS</p>
              </div>
            </div>
            <span className="rounded-full border border-agency-ok-border bg-agency-ok-soft px-2 py-0.5 font-sans text-[10px] font-semibold text-agency-ok">
              Aktiv
            </span>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {[
              { label: "MRR", value: "Live" },
              { label: "Tid", value: "Pr. måned" },
              { label: "Margin", value: "Beregnet" },
              { label: "NPS", value: "Historik" },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-xl border border-border-soft bg-surface-muted/50 px-3 py-2.5"
              >
                <dt className="font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-soft">
                  {row.label}
                </dt>
                <dd className="mt-1 font-sans text-[13px] font-medium text-fg">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 font-sans text-[11px] leading-snug text-fg-muted">
            Hover på tallene i appen viser formel og inputs — samme sprog på Pulse,
            kunder og belægning.
          </p>
        </aside>
      </div>
    </section>
  );
}

import Link from "next/link";

import { routes } from "@/config/routes";
import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

export function CtaSection() {
  return (
    <section
      aria-labelledby="cta-heading"
      className={cn("pb-24 pt-8 sm:pb-28 md:pb-32", shellPaddingX)}
    >
      <div
        className={cn(
          "relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-border bg-cta-panel px-8 py-14 sm:px-12 md:py-16",
        )}
      >
        <div
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-40"
          aria-hidden
          style={{
            background:
              "radial-gradient(circle, color-mix(in oklch, var(--agency-brand) 35%, transparent), transparent 70%)",
          }}
        />
        <div className="relative flex max-w-xl flex-col gap-6">
          <h2 id="cta-heading" className="text-fg">
            Klar til at arbejde i 1337 OS.
          </h2>
          <p className="leading-relaxed text-fg-muted">
            Brug din Searchmind Google-konto. Du lander direkte i kunder, Pulse (admin) eller
            det modul din rolle bruger mest.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              className="inline-flex w-fit items-center justify-center gap-2 rounded-full bg-solid-cta-bg px-6 py-3.5 text-base font-medium text-solid-cta-fg transition hover:bg-solid-cta-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href={routes.login}
            >
              Log ind
              <span aria-hidden>→</span>
            </Link>
            <Link
              className="inline-flex w-fit items-center justify-center rounded-full border border-border px-6 py-3.5 text-base font-medium text-fg transition hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href={routes.featureStatus}
            >
              Feature-status
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

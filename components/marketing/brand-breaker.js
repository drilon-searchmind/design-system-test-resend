import { site } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Full-bleed brand pause — oversized wordmark, clipped and low-opacity.
 */
export function BrandBreaker() {
  return (
    <section
      aria-label={site.name}
      className="relative flex min-h-[50vh] items-center justify-center overflow-hidden border-y border-border-muted"
    >
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          backgroundImage: [
            "radial-gradient(ellipse 60% 55% at 50% 50%, color-mix(in oklch, var(--agency-brand) 12%, transparent), transparent 70%)",
            "linear-gradient(to right, color-mix(in oklch, var(--tally-ink-0) 4%, transparent) 1px, transparent 1px)",
            "linear-gradient(to bottom, color-mix(in oklch, var(--tally-ink-0) 4%, transparent) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "auto, 72px 72px, 72px 72px",
          maskImage:
            "radial-gradient(ellipse 75% 70% at 50% 50%, black 15%, transparent 78%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 70% at 50% 50%, black 15%, transparent 78%)",
        }}
      />

      <p
        aria-hidden
        className={cn(
          "pointer-events-none relative select-none whitespace-nowrap text-center font-sans font-semibold tracking-[-0.07em] text-fg",
          "text-[clamp(8rem,42vw,28rem)] leading-[0.78]",
          "opacity-[0.08]",
        )}
      >
        {site.name}
      </p>
      <span className="sr-only">{site.name}</span>
    </section>
  );
}

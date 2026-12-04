import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

export function IntroSection() {
  return (
    <section
      aria-labelledby="intro-heading"
      className={cn("border-y border-border-muted py-20 md:py-28", shellPaddingX)}
    >
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] md:gap-16 lg:gap-24">
        <div className="flex flex-col gap-4 lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs uppercase tracking-[0.08em] text-fg-soft">◇ formål</p>
          <h2
            id="intro-heading"
            className="max-w-[16ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.06] tracking-[-0.03em] text-fg"
          >
            Bygget til bureauets rytme — ikke et generisk CRM.
          </h2>
        </div>
        <div className="flex flex-col gap-6 leading-relaxed">
          <p className="text-lg leading-[1.55] text-fg-muted">
            1337 OS samler det, Searchmind bruger hver dag: kundens økonomi og sundhed,
            leverance på tværs af discipliner, tid der matcher fakturering, og kontrakter
            der kan sendes og underskrives uden at skifte værktøj.
          </p>
          <p className="leading-relaxed text-fg-muted md:max-w-prose">
            Log ind med Google på{" "}
            <span className="font-medium text-fg">@searchmind.dk</span>. Data ligger i
            MongoDB, UI følger det samme designsystem i dark og light — så Pulse, kunder,
            opgaver og wiki føles som ét produkt.
          </p>
        </div>
      </div>
    </section>
  );
}

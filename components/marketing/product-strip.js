import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

const STRIP = [
  { label: "Kunder & koncerner", hint: "Logo, status, sundhed" },
  { label: "Opgaver & board", hint: "Ansvarlige, deadlines" },
  { label: "Tid & belægning", hint: "Kalender, disciplin" },
  { label: "Kontrakter", hint: "Udkast → underskrift" },
  { label: "Pulse", hint: "Admin-forretning" },
  { label: "Wiki & Brand Core", hint: "Viden pr. brand" },
];

/** Compact capability strip between intro and deep feature bands. */
export function ProductStrip() {
  return (
    <section
      aria-label="Produktområder"
      className={cn("border-b border-border-muted py-10 md:py-12", shellPaddingX)}
    >
      <div className="mx-auto max-w-6xl">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {STRIP.map((item) => (
            <li
              key={item.label}
              className="rounded-2xl border border-border-soft bg-gradient-to-b from-surface-muted/40 to-transparent px-3.5 py-3"
            >
              <p className="font-sans text-[13px] font-semibold text-fg">{item.label}</p>
              <p className="mt-0.5 font-sans text-[11px] text-fg-quiet">{item.hint}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

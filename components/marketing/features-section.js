import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

const FEATURE_BANDS = [
  {
    id: "pulse",
    kicker: "Forretning",
    title: "Agency Pulse",
    body: "Sunde og usunde kunder, rentabilitet pr. afdeling, opsalg og belægning — et admin-overblik der holder MRR, tid og margin i samme billede.",
    points: ["Sunde / usunde ranking", "Rentabilitet pr. disciplin", "Live margin med forklaring"],
  },
  {
    id: "clients",
    kicker: "Kunder",
    title: "Kunde-overblik der spejler leverancen",
    body: "KPI-strip med retainer, tid, margin og NPS. Om kunden, aktivitet, noter, services & ansvarlige, kontraktændring og Brand Core — uden at hoppe mellem faner for det grundlæggende.",
    points: ["Om kunden med autosave", "Aktivitetsstrøm + noter", "Services & ansvarlige"],
  },
  {
    id: "work",
    kicker: "Arbejde",
    title: "Opgaver, kanban og tid",
    body: "Portefølje med liste og board, kundelogoer, ansvarlige, skabeloner og tidsregistrering med månedskalender. Belægning viser kapacitet pr. person og disciplin.",
    points: ["Kanban + liste", "Opgaveskabeloner", "Tid & belægning"],
  },
  {
    id: "contracts",
    kicker: "Aftaler",
    title: "Kontrakter fra udkast til underskrift",
    body: "Opret ændringer direkte fra kunden, send til underskrift med live preview, og hold MRR synkroniseret når aftalen er accepteret — uden GetAccept som sideløbende sandhed.",
    points: ["Kontraktændring", "Signeringsflow", "MRR fra accepteret aftale"],
  },
  {
    id: "org",
    kicker: "Organisation",
    title: "Viden, Brand Core og toolbox",
    body: "Intern wiki med sektioner, Brand Core pr. brand, NPS-udsendelser og en admin-styret toolbox til bureauets øvrige værktøjer.",
    points: ["Knowledge base", "Brand Core (TOV)", "Toolbox (admin)"],
  },
];

export function FeaturesSection() {
  return (
    <section
      aria-labelledby="features-heading"
      className={cn("py-20 sm:py-24 md:py-28", shellPaddingX)}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-16 md:gap-20">
        <div className="max-w-2xl">
          <p className="text-xs uppercase tracking-[0.08em] text-fg-soft">◇ funktioner</p>
          <h2 id="features-heading" className="mt-3 text-fg">
            Det I bruger i hverdagen — i ét login.
          </h2>
          <p className="mt-4 max-w-[48ch] leading-relaxed text-fg-muted">
            Fem områder der erstatter den gamle værktøjskasse. Hvert modul er koblet på
            samme kunder, team og perioder.
          </p>
        </div>

        <ol className="flex flex-col gap-10 md:gap-14">
          {FEATURE_BANDS.map((feature, index) => (
            <li
              key={feature.id}
              className={cn(
                "grid gap-6 border-t border-border-soft pt-10 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:gap-12 md:pt-12",
              )}
            >
              <div className="flex flex-col gap-3">
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
                  {String(index + 1).padStart(2, "0")} · {feature.kicker}
                </p>
                <h3 className="text-[clamp(1.35rem,2.5vw,1.75rem)] font-semibold tracking-tight text-fg">
                  {feature.title}
                </h3>
              </div>
              <div className="flex flex-col gap-5">
                <p className="max-w-[52ch] leading-relaxed text-fg-muted">{feature.body}</p>
                <ul className="flex flex-wrap gap-2">
                  {feature.points.map((point) => (
                    <li
                      key={point}
                      className="rounded-full border border-border bg-surface-muted/60 px-3 py-1 font-sans text-[12px] text-fg-muted"
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

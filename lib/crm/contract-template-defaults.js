/** Shared default copy for new contract templates (UI create + DB seed).
 *  Tone/structure mixed from GetAccept-aftaler (Fritz Hansen, NorthGRC, Wibe)
 *  og 1337 OS-kontraktflow. Parter + fortrolighed tegnes i HTML/PDF-layoutet —
 *  ikke gentaget i markdown-body.
 */

export const DEFAULT_CONTRACT_TEMPLATE_SUBJECT =
  "Underskriv aftale med Searchmind — {{clientName}}";

export const DEFAULT_CONTRACT_TEMPLATE_EMAIL = `Hej {{signerName}},

Efter aftale fremsendes tilbud og samarbejdsaftale mellem Searchmind og {{clientName}}.

Jeg håber, det er som forventet. Skulle der være spørgsmål eller anden form for afklaring, står jeg klar på mail eller telefon.

Åbn linket for at læse og underskrive aftalen:
{{signingUrl}}

Din adgangskode: {{accessCode}}

Linket udløber om 30 dage.

Med venlig hilsen
Searchmind`;

export const DEFAULT_CONTRACT_TEMPLATE_DOCUMENT = `## Introduktion
Kære {{signerName}},

Efter aftale fremsendes tilbud og samarbejdsaftale. Jeg håber, det er som forventet. Skulle der være spørgsmål eller anden form for afklaring, står jeg klar på mail eller telefon.

Tilbud og samarbejdsaftale er udarbejdet {{today}}.

## Aftale
Searchmind forpligter sig til at varetage de marketingkanaler og ydelser, der er specificeret nedenfor, med fokus på optimering, administration og performance. Indsatsen skal danne grundlag for øget kendskabsgrad, trafik og omsætning.

Eksekvering aftales løbende mellem parterne, så tilgangen bliver så effektiv som muligt. Dialog om yderligere kanaler er en naturlig del af samarbejdet og er som udgangspunkt inkluderet, alt efter mængden af support.

## Proces
Arbejdet udføres af specialister hos Searchmind med en dedikeret ansvarlig som dagligt bindeled. Ved behov involveres øvrige specialister (møder, dybdegående spørgsmål m.m.).

Ved opstart sættes dashboard og overblik op, og der holdes kickoff. Data trækkes fra de trackingværktøjer, der er adgang til.

## Ydelser og pris
Nedenfor udspecificeres priser. Indsatsen kan efter aftale fordeles anderledes.

{{priceTable}}

**{{valueLabel}}:** {{monthlyValue}} ekskl. moms.

Betalingsbetingelser: {{paymentTerms}}.  
Startdato: {{startDate}}.  
Opsigelse: {{noticeDays}} dages varsel til udgangen af en kalendermåned.

Spend til annoncering afholdes direkte af kunden, medmindre andet er aftalt.

## Yderligere noter
{{customTerms}}

## Forretningsbetingelser
Der henvises til Searchminds forretningsbetingelser og databehandleraftale, som er gældende for samarbejdet og udgør en integreret del af aftalen.

## Underskrift
Ved elektronisk underskrift bekræfter underskriveren at være bemyndiget til at indgå aftalen på vegne af Kunden.
`;

/** UI-visible contract types for template defaults (extend when more types are supported). */
export const CONTRACT_TYPE_OPTIONS = [{ value: "retainer", label: "Retainer" }];

/**
 * @returns {{
 *   subject: string;
 *   emailBodyMd: string;
 *   documentBodyMd: string;
 *   defaultType: string;
 *   defaultNoticeDays: number;
 * }}
 */
export function emptyContractTemplateDraft() {
  return {
    subject: DEFAULT_CONTRACT_TEMPLATE_SUBJECT,
    emailBodyMd: DEFAULT_CONTRACT_TEMPLATE_EMAIL,
    documentBodyMd: DEFAULT_CONTRACT_TEMPLATE_DOCUMENT,
    defaultType: "retainer",
    defaultNoticeDays: 90,
  };
}

const COMMON_EMAIL = DEFAULT_CONTRACT_TEMPLATE_EMAIL;

/** Starter-skabeloner (seedes via `npm run seed-contract-templates`). */
export const STARTER_CONTRACT_TEMPLATES = [
  {
    key: "ny-kunde-retainer",
    name: "Ny kunde — retainer",
    subject: "Velkommen til Searchmind — underskriv aftale for {{clientName}}",
    emailBodyMd: `Hej {{signerName}},

Tak for tilliden. Efter aftale fremsendes tilbud og samarbejdsaftale for {{clientName}}.

Jeg håber, det er som forventet. Skulle der være spørgsmål, står jeg klar på mail eller telefon.

Læs og underskriv her:
{{signingUrl}}

Adgangskode: {{accessCode}}

Aftalen omfatter: {{services}}
{{valueLabel}}: {{monthlyValue}}

Når aftalen er underskrevet, opretter vi jer som kunde og kontakter jer om opstart.

Med venlig hilsen
Searchmind`,
    documentBodyMd: `## Introduktion
Kære {{signerName}},

Efter aftale fremsendes tilbud og samarbejdsaftale. Jeg håber, det er som forventet. Skulle der være spørgsmål eller anden form for afklaring, står jeg klar på mail eller telefon.

Tilbud og samarbejdsaftale er udarbejdet {{today}}.

## Aftale
Searchmind forpligter sig til at varetage de ydelser, der er specificeret nedenfor, med fokus på optimering og performance. Eksekvering aftales løbende. Dialog om yderligere kanaler er inkluderet i rimeligt omfang.

## Proces
En dedikeret ansvarlig er det daglige bindeled. Ved behov involveres specialister fra teamet. Ved opstart sættes dashboard op, og der holdes kickoff.

## Ydelser og pris
{{priceTable}}

**{{valueLabel}}:** {{monthlyValue}} ekskl. moms, faktureret månedligt forud fra {{startDate}}.

Betalingsbetingelser: {{paymentTerms}}.  
Opsigelse: {{noticeDays}} dages varsel til udgangen af en kalendermåned.

Spend til annoncering afholdes direkte af kunden, medmindre andet er aftalt.

## Forretningsbetingelser
Der henvises til Searchminds forretningsbetingelser og databehandleraftale, som er gældende for samarbejdet.

## Underskrift
Ved elektronisk underskrift bekræfter underskriveren at være bemyndiget til at indgå aftalen på vegne af Kunden.
`,
    defaultType: "retainer",
    defaultNoticeDays: 90,
  },
  {
    key: "eksisterende-kunde-ny-aftale",
    name: "Eksisterende kunde — ny aftale / opsalg",
    subject: "Ny aftale med Searchmind — {{clientName}}",
    emailBodyMd: `Hej {{signerName}},

Tak for den fortsatte tillid. Vi har lavet en ny aftale til {{clientName}}, som erstatter og udvider jeres nuværende samarbejde.

Læs og underskriv her:
{{signingUrl}}

Adgangskode: {{accessCode}}

Nye ydelser: {{services}}
{{valueLabel}}: {{monthlyValue}}

Med venlig hilsen
Searchmind`,
    documentBodyMd: `## Baggrund
Kære {{signerName}},

Denne aftale er en ny aftale mellem Searchmind ApS og {{clientName}}. Den lægges oveni kundens eksisterende aftaler og danner den nye samlede ramme. Dokumentet er udarbejdet {{today}}.

## Aftale og proces
Searchmind varetager ydelserne nedenfor med fokus på performance. En dedikeret ansvarlig er det daglige bindeled; specialister involveres efter behov. Eksekvering aftales løbende, så indsatsen bliver så effektiv som muligt.

## Ydelser og pris
{{priceTable}}

**{{valueLabel}}:** {{monthlyValue}} ekskl. moms fra {{startDate}}.

Betalingsbetingelser: {{paymentTerms}}.  
Opsigelse: {{noticeDays}} dages varsel til udgangen af en kalendermåned.

## Yderligere noter
{{customTerms}}

## Forretningsbetingelser
Der henvises til Searchminds forretningsbetingelser og databehandleraftale.

## Underskrift
Ved elektronisk underskrift bekræfter underskriveren at være bemyndiget til at indgå aftalen på vegne af Kunden.
`,
    defaultType: "retainer",
    defaultNoticeDays: 90,
  },
  {
    key: "engangssalg-web",
    name: "Engangssalg — web og services",
    subject: "Tilbud fra Searchmind — {{clientName}}",
    emailBodyMd: `Hej {{signerName}},

Efter aftale fremsendes aftale for jeres engangsopgave med Searchmind.

Jeg håber, det er som forventet. Skulle der være spørgsmål, står jeg klar på mail eller telefon.

Læs og underskriv her:
{{signingUrl}}

Adgangskode: {{accessCode}}

Omfang: {{services}}
{{valueLabel}}: {{monthlyValue}}

Med venlig hilsen
Searchmind`,
    documentBodyMd: `## Omfang
Kære {{signerName}},

Searchmind ApS leverer følgende til {{clientName}} (udarbejdet {{today}}):

{{servicesList}}

## Pris og betaling
**{{valueLabel}}:** {{monthlyValue}} ekskl. moms. Faktureres ved opstart/levering efter aftale.
Betalingsbetingelser: {{paymentTerms}}.

Arbejde uden for aftalens scope aftales og godkendes skriftligt, inden det påbegyndes.

## Yderligere noter
{{customTerms}}

## Forretningsbetingelser
Der henvises til Searchminds forretningsbetingelser og databehandleraftale.

## Underskrift
Ved elektronisk underskrift bekræfter underskriveren at være bemyndiget til at indgå aftalen på vegne af Kunden.
`,
    defaultType: "one_off",
    defaultNoticeDays: 30,
  },
  {
    key: "serviceaftale-aarlig",
    name: "Serviceaftale (årlig)",
    subject: "Serviceaftale med Searchmind — {{clientName}}",
    emailBodyMd: COMMON_EMAIL,
    documentBodyMd: `## Ydelser
Kære {{signerName}},

Efter aftale fremsendes serviceaftale for {{clientName}}. Dokumentet er udarbejdet {{today}}.

{{servicesList}}

## Vederlag
**{{valueLabel}}:** {{monthlyValue}} ekskl. moms, faktureret årligt forud fra {{startDate}}.
Betalingsbetingelser: {{paymentTerms}}.

## Varighed
Serviceaftalen løber i 12 måneder og fornyes automatisk, medmindre den opsiges med {{noticeDays}} dages varsel.

## Forretningsbetingelser
Der henvises til Searchminds forretningsbetingelser og databehandleraftale.

## Underskrift
Ved elektronisk underskrift bekræfter underskriveren at være bemyndiget til at indgå aftalen på vegne af Kunden.
`,
    defaultType: "subscription",
    defaultNoticeDays: 60,
  },
];

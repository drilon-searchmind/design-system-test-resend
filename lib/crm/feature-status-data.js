/** @typedef {'done' | 'partial' | 'missing' | 'wip'} FeatureStatusId */

/**
 * @typedef {object} ProductFeature
 * @property {string} id
 * @property {string} title
 * @property {'forretning' | 'arbejde' | 'kunde' | 'organisation'} area
 * @property {FeatureStatusId} status
 * @property {string} tagline — én linje under titlen
 * @property {string} description — hvad featuren er til (almindeligt sprog)
 * @property {string[]} worksToday
 * @property {string[]} [stillMissing]
 * @property {string[]} [niceToHave] — ikke nødvendigt for at featuren er færdig
 * @property {string} [note]
 * @property {string} [owner]
 */

/**
 * @typedef {object} PlanItem
 * @property {string} id
 * @property {string} title
 * @property {FeatureStatusId} status
 * @property {string} description
 * @property {string} [owner]
 * @property {string} [note]
 */

/**
 * @typedef {object} LaunchGoal
 * @property {string} id
 * @property {string} label
 * @property {'must' | 'should' | 'nice'} priority
 * @property {boolean} done
 */

/** Vægt pr. status i den samlede fremdrift: klar = 100 %, delvist = 60 %, under arbejde = 40 %, ikke startet = 0 %. */
const STATUS_PROGRESS_WEIGHT = { done: 1, partial: 0.6, wip: 0.4, missing: 0 };

/** Gennemsnit af alle features' statusvægt, afrundet til hele procent. */
export function computeOverallPercent() {
  if (!PRODUCT_FEATURES.length) return 0;
  const sum = PRODUCT_FEATURES.reduce((acc, f) => acc + (STATUS_PROGRESS_WEIGHT[f.status] ?? 0), 0);
  return Math.round((sum / PRODUCT_FEATURES.length) * 100);
}

export const FEATURE_STATUS_META = {
  title: "Hvor langt er vi?",
  subtitle: "Overblik over 1337 OS — opdateret løbende af teamet.",
  updatedAt: "3. december 2026",
  /** Udregnes ud fra PRODUCT_FEATURES (se `computeOverallPercent`) — skal ikke redigeres i hånden. */
  get overallPercent() {
    return computeOverallPercent();
  },
  intro:
    "1337 OS erstatter ClickUp (14.-18. dec), GetAccept og Toggl — HubSpot følger i Q1. Agency Pulse er admin-only. Margin beregnes live af MRR og tid. Se FEATURE-SPEC-DEC2.md for Dec 2-beslutninger.",
};

/** @type {{ id: FeatureStatusId; label: string; hint: string }[]} */
export const STATUS_LEGEND = [
  { id: "done", label: "Klar", hint: "Kan bruges som tiltænkt" },
  { id: "partial", label: "Delvist klar", hint: "Virker, men mangler dele" },
  { id: "wip", label: "Under arbejde", hint: "Bygges aktivt — kan ændre sig" },
  { id: "missing", label: "Ikke startet", hint: "Planlagt, men ikke bygget endnu" },
];

/** @type {{ id: ProductFeature['area']; label: string }[]} */
export const FEATURE_AREAS = [
  { id: "forretning", label: "Forretning" },
  { id: "arbejde", label: "Arbejde" },
  { id: "kunde", label: "Kunde" },
  { id: "organisation", label: "Organisation" },
];

/** @type {ProductFeature[]} */
export const PRODUCT_FEATURES = [
  {
    id: "pulse",
    title: "Agency Pulse",
    area: "forretning",
    status: "partial",
    tagline: "Overblik over bureauets nøgletal",
    description:
      "Pulse er startsiden i CRM'et. Her ser I omsætning, belægning, margin og hvordan det går med kunder og afdelinger — samlet ét sted.",
    worksToday: [
      "Dashboard med nøgletal for bureauet",
      "Liste over kunder med status og sundhed",
      "Overblik per afdeling",
      "Vælg hvilken periode I vil kigge på",
      "Kun synlig for admins (nav + side-redirect)",
    ],
    stillMissing: ["Smart Alerts — automatiske advarsler når noget kræver handling"],
    note: "Dec 2: Agency Pulse er admin-only. Alerts UI findes, men er endnu ikke aktive.",
  },
  {
    id: "clients",
    title: "Kunder",
    area: "forretning",
    status: "done",
    tagline: "Alle jeres kunder samlet",
    description:
      "Her administrerer I kunder: kontaktpersoner, domæner, MRR, CVR, NPS-indstillinger og meget mere. I kan oprette nye kunder og redigere eksisterende.",
    worksToday: [
      "Kundeliste med søgning, avancerede filtre og presets",
      "Kundeside: Opgaver / Overblik / Brand Core",
      "Live margin (MRR − tid × 1.200 kr/t) med beregnings-popover",
      "Service-tjekliste (aktiv + ansvarlig) — ingen kapacitets-% pr. ydelse",
      "Om kunden over kontakter/kontrakt",
      "Kontraktændring-knap (MRR kun via kontrakt)",
      "Opsagt den + slutdato + foruddefinerede opsigelsesårsager",
      "Opret ny kunde / rediger / kundegrupper",
    ],
    owner: "Drilon (Dec 2 overblik)",
  },
  {
    id: "contracts",
    title: "Kontrakter",
    area: "forretning",
    status: "partial",
    tagline: "Send og underskriv aftaler (eget GetAccept-flow)",
    description:
      "Kontraktmodulet lader jer oprette aftaler, sende dem til kunden på e-mail, og få dem underskrevet digitalt med sporbar dokumentation.",
    worksToday: [
      "Oversigt over alle kontrakter",
      "Kontrakt-skabeloner I kan genbruge",
      "Send kontrakt til underskrift via e-mail",
      "Kunden underskriver via link + adgangskode",
      "Underskrift gemmes med navn, tidspunkt og teknisk bevis",
      "Pause, luk, forny og genaktiver kontrakter",
      "PDF-lignende kontraktside for kunden",
      "Åbningssporing (viewEvents) på signing-link",
      "«Kontraktændring» fra kundekort → kontraktudkast",
    ],
    stillMissing: [
      "Fuld engagement pr. side / læsetid som GetAccept",
      "Automatiske påmindelser + mail når tilbud ses",
      "Seller-facing tidslinje-UI for viewEvents",
    ],
    note: "Dec 2: Eget flow erstatter GetAccept. Prod-signatur kræver deployet /contracts/s/[token].",
  },
  {
    id: "tasks",
    title: "Opgaver",
    area: "arbejde",
    status: "done",
    tagline: "Arbejdsopgaver på tværs af kunder",
    description:
      "Opgaver er jeres interne to-do-liste i CRM'et. I kan tildele opgaver, sætte deadline, dele dem op i delopgaver og kommentere.",
    worksToday: [
      "Opgaveliste med filtre",
      "Opgavedetalje med beskrivelse og status",
      "Delopgaver under en hovedopgave",
      "Kommentarer på opgaver",
      "Knyt opgave til kunde og medarbejder",
      "Planlæg opgaver i kalenderen",
      "Import fra ClickUp (Delivery → kunde → service line → opgave): kunde via CVR, afdeling, status, prioritet, ansvarlige, deadline, estimat og delopgaver — i bulk eller enkeltvis",
    ],
    niceToHave: [
      "Kunder der ikke findes i ClickUps kundevisning (fx agromek.dk) og mapper med landelister i navnet (fx pompdelux.com (DK, DE, NL, CH)) kan stadig ikke oprettes automatisk. Auto-oprettede kunder får ikke CVR, hvis det mangler i ClickUp",
      "Auto-oprettede teammedlemmer får ingen afdeling og er aktive som standard (ClickUp oplyser ikke om en bruger er fratrådt)",
      "Tags, tjeklister, afhængigheder, kommentarer og vedhæftninger fra ClickUp importeres ikke endnu",
    ],
  },
  {
    id: "calendar",
    title: "Min kalender",
    area: "arbejde",
    status: "done",
    tagline: "Planlæg jeres uge",
    description:
      "Kalenderen viser hvornår I har planlagt at arbejde på opgaver. Hver medarbejder har sin egen kalender.",
    worksToday: [
      "Uge- og dagvisning",
      "Træk opgaver ind i kalenderen",
      "Flere tidsblokke per opgave",
    ],
    niceToHave: [
      "Fuld synkronisering med Google Calendar",
      "Se Google-møder direkte i kalenderen",
    ],
  },
  {
    id: "templates",
    title: "Opgaveskabeloner",
    area: "arbejde",
    status: "done",
    tagline: "Genbrugelige opgavepakker",
    description:
      "Skabeloner gør det hurtigt at oprette standardopgaver — fx onboarding eller månedlig SEO-rapport — uden at starte forfra hver gang.",
    worksToday: [
      "Oversigt over skabeloner",
      "Opret og rediger skabeloner",
      "Brug skabelon når I opretter opgaver",
    ],
  },
  {
    id: "time",
    title: "Tidsregistrering & timer",
    area: "arbejde",
    status: "done",
    tagline: "Registrer tid — også mens browseren er lukket",
    description:
      "Registrer tid manuelt eller start en timer. Timeren gemmes på serveren: lukker I browseren, tæller den videre indtil I stopper den.",
    worksToday: [
      "Start og stop timer fra topbjælken",
      "Vælg kunde og opgave på timeren",
      "Manuel tidsregistrering uden timer",
      "Timeren kører videre selvom I lukker browseren",
      "Tid gemmes som tidsregistrering når I stopper",
    ],
    note: "Timeren stopper ikke automatisk — husk at slukke den når I er færdige.",
  },
  {
    id: "workload",
    title: "Belægning",
    area: "arbejde",
    status: "done",
    tagline: "Hvem har for meget at lave?",
    description:
      "Belægning viser hvordan arbejdet er fordelt på teamet og afdelinger — og om nogen er overbooket.",
    worksToday: [
      "Overblik over hele teamet",
      "Detaljevisning per medarbejder",
      "Sammenligning af kapacitet og registreret tid",
    ],
  },
  {
    id: "nps",
    title: "NPS",
    area: "kunde",
    status: "partial",
    tagline: "Mål kundetilfredshed",
    description:
      "Send NPS-undersøgelser til kunder, indsam svar, og følg udviklingen over tid. Kunder svarer via et link i e-mail.",
    worksToday: [
      "NPS-dashboard med scores og trends",
      "Skabeloner til undersøgelser",
      "Send manuelt eller planlagt (automatisk)",
      "Kunder svarer via offentligt link",
      "Indstillinger per kunde (hvem modtager, hvor ofte)",
    ],
    stillMissing: [
      "Automations-builder — fx automatisk Slack-besked ved lav score",
      "Færdige playbook-flows (tekst findes, men kører ikke automatisk endnu)",
    ],
    owner: "Christian (automations-liste)",
  },
  {
    id: "kb",
    title: "Knowledge base",
    area: "organisation",
    status: "done",
    tagline: "Intern vidensbank",
    description:
      "Skriv og del intern viden — processer, guides og noter. Artikler kan også importeres fra ClickUp.",
    worksToday: [
      "Læs og søg i artikler",
      "Opret og rediger artikler",
      "Import fra ClickUp vidensbase",
    ],
  },
  {
    id: "team",
    title: "Team",
    area: "organisation",
    status: "done",
    tagline: "Medarbejdere og afdelinger",
    description:
      "Se hvem der arbejder i bureauet, hvilken afdeling de tilhører, og deres kapacitet.",
    worksToday: [
      "Teamliste med roller og afdelinger",
      "Profilside per medarbejder",
      "Import af brugere fra ClickUp",
    ],
  },
  {
    id: "users",
    title: "Brugerstyring",
    area: "organisation",
    status: "partial",
    tagline: "Hvem må logge ind — og hvad må de se?",
    description:
      "Administratorer kan se og redigere brugere der har adgang til CRM'et, inkl. admin-rettigheder.",
    worksToday: [
      "Liste over brugere",
      "Giv/fjern admin-rettigheder",
      "Vælg adgangsniveau (intern / ekstern)",
    ],
    stillMissing: [
      "Adgangsniveauer håndhæves endnu ikke i praksis",
      "Super admin der kan se WIP-funktioner andre ikke ser",
    ],
  },
  {
    id: "reports",
    title: "Rapporter",
    area: "organisation",
    status: "missing",
    tagline: "Eksport og faste rapporter",
    description:
      "Rapporter skal give jer mulighed for at trække data ud og få faste overblik — fx timer, NPS eller omsætning.",
    worksToday: [],
    stillMissing: ["Hele rapportmodulet — der er kun en placeholder-side i dag"],
  },
  {
    id: "settings",
    title: "Indstillinger",
    area: "organisation",
    status: "partial",
    tagline: "Personlige og system-indstillinger",
    description:
      "Skift tema, tæthed i UI'et, og (for admins) synkroniser data fra ClickUp.",
    worksToday: [
      "Lyst/mørkt tema",
      "Kompakt eller luftigt layout",
      "ClickUp-sync for kunder, brugere, vidensbase og disciplines",
    ],
    stillMissing: ["Løbende (automatisk) ClickUp-sync — import af opgaver er manuel fra indstillinger"],
  },
  {
    id: "login",
    title: "Login & sikkerhed",
    area: "organisation",
    status: "partial",
    tagline: "Log ind med jeres Searchmind-konto",
    description:
      "I logger ind med Google via jeres @searchmind.dk-konto. Systemet skal sikre at kun de rette personer ser de rette ting.",
    worksToday: [
      "Login med Google (@searchmind.dk)",
      "Admin-menu skjules for ikke-admins",
    ],
    stillMissing: [
      "Fuldt låst CRM — nogle sider kan i princippet åbnes uden login i dag",
      "Forskellige adgangsniveauer der faktisk begrænser hvad man ser",
    ],
  },
];

/** @type {PlanItem[]} */
export const PLAN_ITEMS = [
  {
    id: "getaccept",
    title: "GetAccept til kontrakter",
    status: "missing",
    description: "Forbindelse til GetAccept så kontrakter kan håndteres dér i stedet for (eller sammen med) vores eget flow.",
    note: "Eget underskriftsflow er allerede bygget — teamet skal vælge vej.",
  },
  {
    id: "automations-list",
    title: "Liste over automations",
    status: "partial",
    owner: "Christian",
    description: "Kortlæg hvilke automatiske flows vi vil have — fx NPS → Slack, QBR-booking ved lav score.",
    note: "NPS kan sendes automatisk. Resten er beskrevet som tekst, men kører ikke endnu.",
  },
  {
    id: "automations-build",
    title: "Byg automations",
    status: "missing",
    owner: "Drilon",
    description: "Implementer de automations Christian har listet.",
    note: "Afventer listen fra Christian.",
  },
  {
    id: "clickup-tasks",
    title: "Importér opgaver fra ClickUp",
    status: "done",
    description:
      "Hent opgaver fra ClickUp's Delivery-struktur: Delivery → kundens navn → service line → opgave.",
    note: "Import virker (preview, bulk og enkeltvis, opdatering uden dubletter). Manglende kunder og teammedlemmer oprettes automatisk fra ClickUp. Kommentarer, tjeklister, tags og vedhæftninger er nice to have.",
  },
  {
    id: "client-structure",
    title: "Ny kunde-struktur (kundegruppe + brands)",
    status: "done",
    owner: "Christian",
    description:
      "Én hovedkunde (navn + CVR) med underliggende properties/brands. MRR og nøgletal samles på hovedkunden.",
    note: "CVR er nøglen: brands med samme CVR er automatisk én kundegruppe. Gruppér fra kundelisten, eller giv et brand samme CVR.",
  },
  {
    id: "super-admin",
    title: "Super admin & adgangsniveauer",
    status: "partial",
    description:
      "En super admin skal kunne se alt — inkl. funktioner under udvikling. Andre roller skal have begrænset adgang.",
  },
  {
    id: "status-page",
    title: "Feature-overblik (denne side)",
    status: "done",
    owner: "Drilon",
    description: "Fælles side hvor hele teamet kan se status — uden at skulle logge ind.",
  },
];

/** @type {LaunchGoal[]} */
export const LAUNCH_GOALS = [
  { id: "auth", label: "Kun loggede brugere kan åbne CRM'et", priority: "must", done: false },
  { id: "prod-data", label: "Produktion bruger rigtige data — ikke demo-tilstand", priority: "must", done: false },
  { id: "nps-cron", label: "Automatiske NPS-udsendelser kører i produktion", priority: "must", done: false },
  { id: "contract-decision", label: "Beslutning taget: eget signing-flow eller GetAccept", priority: "must", done: false },
  { id: "clickup-clients", label: "Kunder importeret fra ClickUp og verificeret", priority: "must", done: false },
  { id: "clickup-users", label: "Brugere importeret fra ClickUp og verificeret", priority: "must", done: false },
  { id: "clickup-tasks", label: "Opgaver kan importeres fra ClickUp", priority: "should", done: true },
  { id: "client-parent", label: "Kundegruppe-struktur for kunder er på plads", priority: "should", done: true },
  { id: "access-tiers", label: "Adgangsniveauer virker i praksis", priority: "should", done: false },
  { id: "automations", label: "Mindst 1–2 automatiske flows er live", priority: "should", done: false },
  { id: "reports-export", label: "Mindst én rapport kan eksporteres", priority: "should", done: false },
  { id: "smart-alerts", label: "Smart Alerts er aktive på Pulse", priority: "nice", done: false },
  { id: "google-cal", label: "Google Calendar fuldt synkroniseret", priority: "nice", done: false },
];

/** @type {Record<FeatureStatusId, string>} */
export const STATUS_LABEL = {
  done: "Klar",
  partial: "Delvist klar",
  wip: "Under arbejde",
  missing: "Ikke startet",
};

/** @type {Record<LaunchGoal['priority'], string>} */
export const PRIORITY_LABEL = {
  must: "Skal være klar",
  should: "Bør være klar",
  nice: "Nice to have",
};

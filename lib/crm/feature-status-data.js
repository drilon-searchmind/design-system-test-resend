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
  updatedAt: "4. december 2026",
  /** Udregnes ud fra PRODUCT_FEATURES (se `computeOverallPercent`) — skal ikke redigeres i hånden. */
  get overallPercent() {
    return computeOverallPercent();
  },
  intro:
    "1337 OS erstatter ClickUp (14.–18. dec), GetAccept og Toggl — HubSpot følger i Q1. Eget signing-flow, MCP/Claude-kladder og Agency Pulse (admin) er i brug. Margin beregnes live af MRR og tid. Se FEATURE-SPEC-DEC2.md for Dec 2-beslutninger.",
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
      "Pulse er admin-startsiden i CRM'et. Her ser I omsætning, belægning, margin og hvordan det går med kunder og afdelinger — samlet ét sted.",
    worksToday: [
      "Dashboard med nøgletal for bureauet",
      "Sunde / usunde kunder (ranking med score-hover)",
      "Rentabilitet pr. afdeling / disciplin",
      "Opsalg og belægning i samme overblik",
      "Vælg hvilken periode I vil kigge på",
      "Kun synlig for admins (nav + side-redirect)",
      "Calc-popovers på top-KPI'er",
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
      "KPI-strip: retainer, tid, margin, engangs, NPS",
      "Om kunden med klik-for-rediger + autosave (over aktivitet)",
      "Aktivitetsstrøm + noter",
      "Services & ansvarlige-tjekliste",
      "Kontraktændring fra header (MRR via kontrakt)",
      "Alert-lampe i header (grøn/rød + lokal Resolved)",
      "Favicon/logo cachet i DB (ikke Google-crawl hver gang)",
      "Opsagt den + slutdato + foruddefinerede opsigelsesårsager",
      "Opret ny kunde / rediger / kundegrupper",
      "Client strategy (tidligere Client management) som disciplin",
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
      "Kontraktmodulet lader jer oprette aftaler, sende dem til kunden på e-mail, og få dem underskrevet digitalt med sporbar dokumentation — uden GetAccept.",
    worksToday: [
      "Oversigt over alle kontrakter + skabeloner",
      "Send kontrakt til underskrift via e-mail (GetAccept-stil)",
      "PDF-lignende kontraktside for kunden",
      "Kunden underskriver via link + adgangskode",
      "Live preview af signing-mail / fuld visning før send",
      "Åbningssporing (viewEvents) + engagement (læsetid, scroll)",
      "Seller-tidslinje + notifikation ved åbning",
      "Påmindelser (cron dag 3/7/14) + slutdato-udløb",
      "Betalingsbetingelser på ny kontrakt",
      "«Kontraktændring» fra kundekort → kontraktudkast",
      "Pause, luk, forny og genaktiver kontrakter",
    ],
    stillMissing: [
      "Signing production-ready på hosted deploy (NEXT_PUBLIC_APP_URL + Postmark)",
      "Engangs som egne linjer i ekstern faktura-API",
      "Team-demo af kontraktændrings-flow (proces)",
    ],
    note: "Dec 2: Eget flow erstatter GetAccept. Kode klar — prod kræver deploy.",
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
      "Opgaveliste + kanban med filtre og presets",
      "Kundelogoer på rækker/kort (cached favicon)",
      "Ansvarlige med avatarer (kompakt: 2 + +(x))",
      "Delopgaver / checkliste med progress",
      "Kommentarer på opgaver",
      "Watcher-filter («Følger — oprettet af mig»)",
      "Historik / lukkede + AI-resume ved lukning",
      "Belastnings-heads-up ved ny opgave",
      "Planlæg opgaver i kalenderen",
      "Import fra ClickUp (Delivery → kunde → service line → opgave)",
    ],
    niceToHave: [
      "Afhængigheder mellem delopgaver (blocking)",
      "Dato-interval picker oveni månedsvælger",
      "Tags, tjeklister, kommentarer og vedhæftninger fra ClickUp",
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
      "Månedskalender / porteføljevisning",
      "Timeren kører videre selvom I lukker browseren",
      "Tid gemmes som tidsregistrering når I stopper",
    ],
    note: "Hurtig log er fjernet fra tidssiden — brug timer / manuel log i stedet.",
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
      "Calc-popovers på summary-KPI'er",
    ],
  },
  {
    id: "kladder",
    title: "Kladder (Claude → CRM)",
    area: "kunde",
    status: "partial",
    tagline: "Mødenoter fra Claude lander som redigerbare drafts",
    description:
      "Claude Meetings kan sende mødenoter ind via MCP. I får private kladder, kan redigere/redact, foreslå opgaver og udgive til kundens aktivitetsstrøm.",
    worksToday: [
      "MCP: meeting_drafts_create / update / publish / discard",
      "Side /kladder med liste og redigering",
      "Menupunkt Kladder med tæller-badge (nav + topbar)",
      "Kundebanner når der findes drafts",
      "Foreslå opgaver via Claude → tick-off → opret",
      "Udgiv til kunde-note (ikke auto-publiceret)",
    ],
    stillMissing: [
      "C4: Seneste udgivne mødeopdatering på kundens hovedvisning",
      "C5: Ved færdig opgave skriver Claude automatisk log",
      "C6: Claude-session spørger om tidsregistrering start/slut",
    ],
    note: "FEATURE-SPEC-DEC2 C1–C3 done. C4–C6 er v1.5 efter ClickUp-exit.",
    owner: "Dec 2 / Claude CRM",
  },
  {
    id: "brand-core",
    title: "Brand Core (TOV)",
    area: "kunde",
    status: "done",
    tagline: "Tone of voice pr. brand",
    description:
      "Brand Core samler kundens stemme, indhold og kilder — analyseret eller skrevet manuelt, også via MCP.",
    worksToday: [
      "Workspace /tov + fane på kundekort",
      "Analyse fra URL / tekst / fil",
      "Manuel redigering + historik",
      "MCP: tov_schema / tov_update (deep-merge)",
      "Kilder (url, tekst, fil via API/MCP)",
    ],
    niceToHave: ["Ejer-signoff på alle profiler før go-live (proces)"],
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
      "Avancerede filtre + presets",
    ],
    stillMissing: [
      "Automations-builder — fx automatisk Slack-besked ved lav score",
      "Færdige playbook-flows (tekst findes, men kører ikke automatisk endnu)",
    ],
    owner: "Christian (automations-liste)",
  },
  {
    id: "mcp",
    title: "Searchmind MCP",
    area: "organisation",
    status: "done",
    tagline: "Hele CRM'et som tools til Claude / Slack",
    description:
      "MCP-serveren eksponerer CRM-API'et som tools med samme validering og RBAC som webappen. Claude og service tokens kan læse og (whitelistet) skrive.",
    worksToday: [
      "/api/mcp med OAuth + service tokens (DB)",
      "Tools for kunder, noter, mødedrafts, opgaver, tid, kontrakter, Brand Core, KB m.m.",
      "Admin UI til service tokens",
      "Samme permissions som browser-session",
    ],
    niceToHave: ["Udvid mutating whitelist efter behov (ud over opgaver/tid/møder/TOV)"],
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
      "Sektionskort / filtre på forsiden",
      "Opret og rediger artikler",
      "Avancerede filtre + presets",
      "Import fra ClickUp vidensbase",
    ],
  },
  {
    id: "toolbox",
    title: "Toolbox",
    area: "organisation",
    status: "done",
    tagline: "Bureauets øvrige værktøjer",
    description:
      "En admin-styret liste over eksterne værktøjer (links + logoer) som teamet kan finde ét sted.",
    worksToday: [
      "Oversigt over værktøjer",
      "Admin kan oprette / redigere / slette",
      "Favicons / logoer",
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
      "Avancerede filtre + presets",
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
      "Filter-presets synkes pr. bruger (Mongo)",
    ],
    stillMissing: ["Løbende (automatisk) ClickUp-sync — import af opgaver er manuel fra indstillinger"],
  },
  {
    id: "login",
    title: "Login & sikkerhed",
    area: "organisation",
    status: "done",
    tagline: "Log ind med jeres Searchmind-konto",
    description:
      "I logger ind med Google via jeres @searchmind.dk-konto. CRM'et er låst bag session — kun forside, login, /status og offentlige token-flows er åbne.",
    worksToday: [
      "Login med Google (@searchmind.dk)",
      "Default-deny: CRM kræver login (proxy + public-paths)",
      "Offentligt: forside, /status, kontrakt-signering, NPS-svar, MCP OAuth",
      "Admin-menu skjules for ikke-admins",
    ],
    stillMissing: [
      "Forskellige adgangsniveauer (intern/ekstern) der faktisk begrænser hvad man ser",
    ],
  },
  {
    id: "marketing",
    title: "Forside (marketing)",
    area: "organisation",
    status: "done",
    tagline: "Offentlig landing om produktet",
    description:
      "Forsiden forklarer Agency OS, MCP-workflow og hovedmoduler — uden at kræve login.",
    worksToday: [
      "Hero + produktstriber + feature-bands",
      "Animeret MCP-workflow (Claude ↔ MCP ↔ 1337 OS)",
      "Brand breaker + CTA til login / feature-status",
    ],
  },
];

/** @type {PlanItem[]} */
export const PLAN_ITEMS = [
  {
    id: "signing-prod",
    title: "Signing i produktion",
    status: "partial",
    description:
      "Deployet /contracts/s/[token] med korrekt NEXT_PUBLIC_APP_URL og Postmark — så kunder kan underskrive live.",
    note: "Kode + preview klar. A1 i FEATURE-SPEC-DEC2.",
  },
  {
    id: "claude-c4",
    title: "Seneste mødeopdatering på kunden (C4)",
    status: "missing",
    description:
      "Kundens hovedvisning viser seneste udgivne mødenote fra Claude — synligt uden at åbne kladder.",
    note: "FEATURE-SPEC-DEC2 C4.",
  },
  {
    id: "claude-c5",
    title: "Claude-log ved færdig opgave (C5)",
    status: "missing",
    description:
      "Når en opgave lukkes, skriver Claude en aktivitets-log ud fra kontoændringer og tid.",
    note: "FEATURE-SPEC-DEC2 C5.",
  },
  {
    id: "claude-c6",
    title: "Claude spørger om tid (C6)",
    status: "missing",
    description:
      "I Claude-sessionen bliver man spurgt om tidsregistrering start/slut i forbindelse med arbejdet.",
    note: "FEATURE-SPEC-DEC2 C6.",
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
    id: "relatel",
    title: "Relatel: log opkald (G1)",
    status: "missing",
    description: "Log opkald fra kundekontakter ind i CRM'et.",
    note: "FEATURE-SPEC-DEC2 G1 — udskudt.",
  },
  {
    id: "email-kladder",
    title: "Frivillig e-mail-synk → kladder (G2)",
    status: "missing",
    description: "Valgfri mail-indbakke der lander som kladder til godkendelse.",
    note: "FEATURE-SPEC-DEC2 G2. GDPR-spørgsmål åbent.",
  },
  {
    id: "ai-harness",
    title: "AI harness / orkestrering (G3)",
    status: "missing",
    description: "Større AI-orkestrering på tværs af CRM (vision).",
    note: "FEATURE-SPEC-DEC2 G3.",
  },
  {
    id: "apex-in-os",
    title: "Apex-dashboard i OS (G4)",
    status: "missing",
    description: "Performance-dashboard fra Apex inde i 1337 OS.",
    note: "Parkeret i Dec 2.",
  },
  {
    id: "recurring-tasks",
    title: "Tilbagevendende opgaver (G5)",
    status: "missing",
    description: "Opgaver der gentages efter skema.",
    note: "Udskudt.",
  },
  {
    id: "clickup-tasks",
    title: "Importér opgaver fra ClickUp",
    status: "done",
    description:
      "Hent opgaver fra ClickUp's Delivery-struktur: Delivery → kundens navn → service line → opgave.",
    note: "Import virker (preview, bulk og enkeltvis). Kommentarer/tags/vedhæftninger er nice to have.",
  },
  {
    id: "client-structure",
    title: "Ny kunde-struktur (kundegruppe + brands)",
    status: "done",
    owner: "Christian",
    description:
      "Én hovedkunde (navn + CVR) med underliggende properties/brands. MRR og nøgletal samles på hovedkunden.",
    note: "CVR er nøglen: brands med samme CVR er automatisk én kundegruppe.",
  },
  {
    id: "own-signing",
    title: "Eget signing-flow (erstatter GetAccept)",
    status: "done",
    description:
      "Beslutning: eget GetAccept-agtige flow i OS — ikke ekstern GetAccept-integration.",
    note: "Dec 2. Prod-deploy er separat (signing-prod).",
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
  {
    id: "process-launch",
    title: "Proces: team-demo & ClickUp-exit",
    status: "partial",
    description:
      "Team gennemgår mødenoter, Brand Core, kontraktændring og officiel OS-demo før ClickUp lukkes 14.–18. dec.",
    note: "FEATURE-SPEC-DEC2 H1–H6 (proces, ikke kode).",
  },
];

/** @type {LaunchGoal[]} */
export const LAUNCH_GOALS = [
  { id: "auth", label: "Kun loggede brugere kan åbne CRM'et", priority: "must", done: true },
  { id: "prod-data", label: "Produktion bruger rigtige data — ikke demo-tilstand", priority: "must", done: false },
  { id: "nps-cron", label: "Automatiske NPS-udsendelser kører i produktion", priority: "must", done: false },
  { id: "contract-decision", label: "Beslutning taget: eget signing-flow (ikke GetAccept)", priority: "must", done: true },
  { id: "signing-prod", label: "Signing virker på hosted produktion", priority: "must", done: false },
  { id: "clickup-clients", label: "Kunder importeret fra ClickUp og verificeret", priority: "must", done: false },
  { id: "clickup-users", label: "Brugere importeret fra ClickUp og verificeret", priority: "must", done: false },
  { id: "clickup-tasks", label: "Opgaver kan importeres fra ClickUp", priority: "should", done: true },
  { id: "client-parent", label: "Kundegruppe-struktur for kunder er på plads", priority: "should", done: true },
  { id: "kladder-v1", label: "Claude-mødenoter → kladder (C1–C3) i brug", priority: "should", done: true },
  { id: "access-tiers", label: "Adgangsniveauer virker i praksis", priority: "should", done: false },
  { id: "automations", label: "Mindst 1–2 automatiske flows er live", priority: "should", done: false },
  { id: "reports-export", label: "Mindst én rapport kan eksporteres", priority: "should", done: false },
  { id: "claude-c4", label: "Seneste mødeopdatering på kundekort (C4)", priority: "nice", done: false },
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

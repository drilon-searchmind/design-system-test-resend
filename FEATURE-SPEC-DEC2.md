# FEATURE-SPEC — Dec 2 (1337 OS)

**Dato:** 3. december 2026  
**Kilde:** Mødenoter Dec 2 + implementering i denne repo  
**Go-live:** ClickUp-exit 14.–18. december 2026

Dette dokument beskriver **hvad der er bygget** efter Dec 2-beslutningerne, og hvad der mangler.

**Ikke færdigt:** se [NOT DONE — eksakt liste](#not-done--eksakt-liste) (A1/A9/A11, C, G–H). Sektion A (kode), B og F er lukket.

---

## Implementeret i denne runde

### 1. Live margin + beregnings-popovers

| Del | Status | Hvor |
| --- | --- | --- |
| Formel `(retainer − timer × 1.200 kr/t) / retainer` | Done | `lib/crm/margin-calc.js` |
| Estimat = Σ estimater på **alle** månedens opgaver (åbne + lukkede) | Done | `sumTaskEstimateHours` + delivery card |
| Tidsbudget afledt af MRR ÷ timepris (ikke separat timebudget-UX) | Done | `client-detail-delivery-card.js` |
| Genbrugelig `CalcExplainPopover` | Done | `components/crm/calc-explain-popover.js` |
| Popovers på Overblik-KPI’er, Budget & tid, kundeliste-margin | Done | KPI strip, delivery, `clients-directory.js` |

**Regel:** Hover på beregnede tal viser inputs + formel (Apex-stil).

### 1b. Kunde-overblik / CS UX (sektion B — polish)

| Del | Status | Hvor |
| --- | --- | --- |
| Aktivitetsstrøm (kontaktpunkter) | Done | `client-detail-activity-stream.js` |
| Kompakte «Hurtige noter» | Done | `ClientDetailNotesCard` `variant="compact"` |
| Tid pr. ydelse i KPI-hover | Done | `hoursByDept` + KPI strip |
| Admin MRR pr. ydelse | Done (proxy) | `client-detail-admin-service-billing.js` |
| Pulse sunde/usunde: MRR + timer-% | Done | `pulse-client-ranking.js` |
| `hourlyRate` override | Done | Client-model + edit/create + margin-calc |
| Calc-popovers Pulse + Belægning | Done | Pulse KPI-strip + workload summary |
| Engangs (md) periodelogik | Done | `oneOffWebMonth` + lazy expire + period-scoped KPI |

### 2. Kunde-overblik (layout)

| Del | Status | Note |
| --- | --- | --- |
| Faner forbliver Opgaver · Overblik · Brand Core | Done | Ingen Økonomi-fane |
| «Om kunden» (Kundeinfo) **over** kontakter/kontrakt | Done | `client-detail-tabbed-body.js` |
| Fjernet «Aktive services & kapacitetsfordeling» | Done | Service-mix card fjernet fra Overblik |
| Ny **Services & ansvarlige**-tjekliste | Done | `client-detail-service-checklist.js` |
| Budget & tid som horisontalt KPI-sæt + slider | Done | Delivery card |
| KPI: Retainer, Tid, Margin, Engangs (md), NPS | Done | `client-detail-kpi-strip.js` |

### 3. Agency Pulse admin-only

| Del | Status | Hvor |
| --- | --- | --- |
| Nav-item `adminOnly` | Done | `lib/crm/nav-config.js` |
| `/pulse` redirect for non-admins → `/clients` | Done | `app/(dashboard)/pulse/page.js` |
| Logo-link: Pulse for admin, Kunder for andre | Done | `crm-sidebar.js` |
| `/dashboard` → `/clients` | Done | (tidligere Pulse) |

### 4. Økonomi & aftale / kontraktændring

| Del | Status | Note |
| --- | --- | --- |
| Fjernet frie «Ændr beløb / opsalg»-felter | Done | Commercial editor er display-only |
| Knap **Kontraktændring** → kontraktudkast | Done | Link til `/contracts?new=1&client=…&intent=change` |
| Separate bokse: Retainer MRR vs Engangs | Done | Commercial editor |
| Opsagt den + **Slutdato** (`serviceEndsAt`) | Done | Model + edit form + update API |
| Foruddefinerede opsigelsesårsager | Allerede fandtes | Edit form (beholdt) |

### 5. Kontrakter / GetAccept (sektion A — lukket i kode)

| Del | Status | Note |
| --- | --- | --- |
| PDF-lignende kundekontraktside | Done | Professionel paper-visning + standardvilkår + pristabel |
| GetAccept-stil signing-e-mail | Done | Branded HTML CTA + adgangskode-kort |
| Åbningssporing `viewEvents` | Done | opened / unlocked / page_view / signed / reminded |
| Seller-tidslinje + seller-mail ved åbning | Done | Kontraktdetalje + in-app/e-mail-notifikation |
| Engagement (læsetid, scroll) | Done | `page_view` med `durationMs` + `scrollPct` |
| Bevis-tidsstempler | Done | Evidence-blok i signing-dokument |
| Pristabel + øvrige oplysninger | Done | `priceTable` + `customTerms` + standardvilkår |
| Påmindelser + slutdato-udløb | Done | Cron: reminders dag 3/7/14 + `endDate` → ended |
| Kontraktændring → DB-udkast | Done | `POST /api/contracts/change-draft` |

Rest (deploy, faktura-API, team-demo): se NOT DONE A1 / A9 / A11.

### 6. Status-side («Hvor langt er vi?»)

| Del | Status |
| --- | --- |
| Opdateret `updatedAt` + intro (Dec 2) | Done |
| Pulse / Kunder / Kontrakter `worksToday` opdateret | Done |

Fil: `lib/crm/feature-status-data.js` · route `/status`.

### 7. Filtrering (sektion F)

| Del | Status | Hvor |
| --- | --- | --- |
| Filter/Presets på Kontrakter, NPS, KB, Team, Time | Done | Respektive `*-directory.js` + feltdefinitioner i `advanced-filter.js` |
| OR mellem regelgrupper (`join: 'or'`) | Done | `partitionFilterRules` / AdvancedFilterBar OG/ELLER |
| Server-presets i Mongo (synk pr. bruger) | Done | `FilterPreset` + `/api/filter-presets` |
| Kolonne-header-filtre | Done | `DirectoryColumnFilter` på kundelisten (status/ejer/margin/nps/indeks) |
| «Skjul stoppede» hard default | Done | Default rules på kunder (+ NPS); «Nulstil» genskaber dem |

---

## NOT DONE — eksakt liste

Tjekliste over det fra Dec 2 der **ikke** er færdigt (eller kun delvist). Opdater denne sektion når noget lukkes.

**Sektion A (Kontrakter / GetAccept)** er lukket i kode — se [§5](#5-kontrakter--getaccept-sektion-a--lukket-i-kode).  
**Sektion B (Kunde-overblik / CS UX)** er lukket — se [§1b](#1b-kunde-overblik--cs-ux-sektion-b--polish).  
**Sektion F (Filtrering)** er lukket — se [§7](#7-filtrering-sektion-f).

### A. Kontrakter / GetAccept (kun rest)

| # | Item | Status | Note |
| --- | --- | --- | --- |
| A1 | Signing-server **production-ready** (ikke kun lokal) | Delvist | Kode klar; kræver hosted deploy + `NEXT_PUBLIC_APP_URL` / Postmark |
| A9 | Engangs som egne fakturalinjer i ekstern faktura | Delvist | Synligt i pristabel/dokument; ingen ekstern faktura-API |
| A11 | Demo af kontraktændrings-flow for teamet | Proces | Flow klar til gennemgang |

### C. CRM intelligence / Claude (v1.5 — efter ClickUp-exit)

| # | Item | Status |
| --- | --- | --- |
| C1 | Kundemøde-noter fra Claude → CRM-log (redigerbar, redactable) | Done (`meeting_drafts`, `/kladder`, MCP) |
| C2 | Action items → **kladder** til kundeansvarlig → godkend → opgaver | Done (foreslå via Claude, tick-off + saml, opret) |
| C3 | Menupunkt **Kladder** i Pulse med tæller-badge | Done (nav badge + topbar + kundebanner) |
| C4 | Kundens hovedvisning: seneste **udgivne** mødeopdatering | Ikke done |
| C5 | Ved færdig opgave: Claude skriver log fra kontoændringer + tid | Ikke done |
| C6 | Claude-session spørger om tidsregistrering start/slut | Ikke done |

### G. Integrationer / senere

| # | Item | Status |
| --- | --- | --- |
| G1 | Relatel: log opkald fra kundekontakter | Ikke done (udskudt) |
| G2 | Frivillig e-mail-synk → kladder | Ikke done |
| G3 | AI harness / Paperclip-orkestrering | Ikke done (vision) |
| G4 | Apex-dashboard i OS | Parkeret |
| G5 | Tilbagevendende opgaver | Udskudt |
| G6 | Specialisters adgang til tal | Udskudt |

### H. Proces / ikke-kode

| # | Item | Status |
| --- | --- | --- |
| H1 | Team gennemgår/godkender mødenoter før mere build | Proces |
| H2 | Martin: flere kontrakteksempler til Drilon | Proces |
| H3 | Martin: 30 min GetAccept/kontrakter med Drilon | Proces |
| H4 | Alle prøver Brand Core-generering | Proces |
| H5 | Officiel OS-demo i mødelokale til lancering | Proces |
| H6 | Opfordring til kontor på skiftedage | Proces |

### Åbne produktspørgsmål (blokerer design indtil svar)

1. Viden pr. kunde vs pr. opgave?  
2. Separat backlog for «kunden har lovet at levere»?  
3. Drop timeestimat på opgaver → kr / intet estimat?  
4. Fordeling af faktureret beløb på SEO/PPC/MarTech/CS uden afdelingsbudgetter?  
5. Must-haves-ejer for «klar til at forlade ClickUp»?  
6. GDPR hvis Claude får mailadgang?

### Tvivl / follow-ups fra sektion B (færdiggjort 3. dec)

1. **B4 proxy:** Admin-panelet viser *allokeret MRR pr. ydelse* (`serviceBudgets`) — bekræft om det er nok til go-live indtil rigtig fakturering findes.  
2. **B6 tolkning:** Implementeret som **kundens timer ÷ alle aktive kunders timer** (portefølje-andel). Noten sagde «MRR som % af samlede registreringer» — bekræft om det i stedet skulle være MRR-andel eller noget tredje.  
3. **B7 legacy `hoursBudget`:** Feltet er fjernet fra edit-UX, men findes stadig i Mongo + nogle list/util-bars som fallback når MRR=0. Skal vi migrere/slette feltet helt?  
4. **B8 «starter på 100 %»:** Kun forklaringstekst + live formel — ingen historik/snapshot der «låser» start-margin. Er det ok, eller skal der gemmes månedlig start-state?  
5. **Aktivitetsstrøm vs noter:** Stream + kompakte noter kan overlappe indhold. Skal stream kun vise call/meeting (ikke rene notes), eller er overlap ok?  
6. **B10 scope:** Calc-popovers er på Pulse top-KPI’er, ranking, Overblik og Belægning-summary. Øvrige kort (fx opsalg-leaderboard-share) har stadig tekst/hover men ikke nødvendigvis `CalcExplainPopover` overalt — sig til hvis I vil have 100 % dækning.

---

## Margin — kanonisk definition

```
margin = (retainer − hours × 1200) / retainer
```

- Starter måneden konceptuelt på 100 % og falder med registreret tid.  
- Mål: ≥ 10 %, helst 20 %+ ved månedsslut.  
- Estimat bruges til alert/overblik — **ikke** til margin.  
- Ældre lagrede `monthlyProfitMargin` bruges kun som fallback hvis der ikke er MRR.

---

## Acceptkriterier (kort)

1. Non-admin ser ikke Pulse i sidebar og lander på `/clients` ved `/pulse`.  
2. Kundekort Overblik: Om kunden før kontakter; ingen service-mix %; service-tjekliste.  
3. Margin på liste + detail matcher formlen ovenfor (hover forklarer).  
4. Estimeret tid inkluderer lukkede opgaver.  
5. «Kontraktændring» er den primære vej til MRR-ændring.  
6. Signing-link logger `opened` / `unlocked` i `viewEvents`.  
7. `/status` afspejler Dec 2.

---

## Filer (primære)

- `FEATURE-SPEC-DEC2.md` (dette dokument)  
- `lib/crm/margin-calc.js`  
- `components/crm/calc-explain-popover.js`  
- `components/clients/client-detail-delivery-card.js`  
- `components/clients/client-detail-kpi-strip.js`  
- `components/clients/client-detail-tabbed-body.js`  
- `components/clients/client-detail-service-checklist.js`  
- `components/clients/client-detail-activity-stream.js`  
- `components/clients/client-detail-admin-service-billing.js`  
- `components/clients/client-detail-commercial-editor.js`  
- `components/clients/clients-directory.js`  
- `components/pulse/pulse-client-ranking.js`  
- `lib/crm/advanced-filter.js`, `components/crm/advanced-filter-bar.js`  
- `components/crm/directory-column-filter.js`, `components/crm/use-directory-filters.js`  
- `lib/db/models/filter-preset.js`, `app/api/filter-presets/`  
- `lib/crm/nav-config.js`, `app/(dashboard)/pulse/page.js`  
- `lib/db/models/client.js` (`serviceEndsAt`, `hourlyRate`, `oneOffWebMonth`)  
- `lib/crm/one-off-period.js`  
- `lib/db/models/contract-signing-invite.js` (`viewEvents`, reminders, seller notify)  
- `lib/server/contract-signing-data.js`, `contract-reminders-data.js`, `contract-change-draft.js`  
- `components/contracts/contract-sign-client.js`, `contract-signing-timeline.js`  
- `lib/email/contract-signing-link.js` (GetAccept-mail)  
- `lib/contracts/contract-document-paper.js`, `contract-vars.js`  
- `app/api/contracts/change-draft/`, `app/api/cron/route.js`  
- `lib/crm/feature-status-data.js`

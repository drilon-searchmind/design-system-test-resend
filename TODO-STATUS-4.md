# TODO-STATUS-4 — Kontrakter & Opgaver (2. dec 2026)

Status efter feedback: betalingsbetingelser, watcher-visning, delopgaver, filtre/historik, belastnings-heads-up.

## 1. Kontrakter → Ny kontrakt: Betalingsbetingelser — DONE

Felt mangler ikke længere på oprettelse/send.

- **Model:** `paymentTerms` på `lib/db/models/contract.js`
- **Formular:** select (+ «Andet…») i `components/contracts/contracts-send-modal.js`
- **Defaults:** `Netto 14 dage` (`lib/contracts/payment-terms.js`)
- **API/send:** `paymentTerms` gennem `/api/contracts/send` → `createAndSendContractForSignature`
- **Skabelon-token:** `{{paymentTerms}}` i `lib/email/contract-template-variables.js` + `buildContractVars` / aftaledetaljer-blok
- **Starter-skabeloner:** betalingssektion i `lib/crm/contract-template-defaults.js`
- **Visning:** Vilkår-kort på kontrakten (`contract-detail-terms-card.js`)

> Eksisterende skabeloner i DB opdateres ikke automatisk — nye seeds / manuelt `{{paymentTerms}}` i skabelontekst.

## 2. Opgaver → Ansvarlig / «watcher» — DONE

Overblik over opgaver man selv har oprettet og tildelt andre.

- Hurtigfilter **«Følger (oprettet af mig)»** i `TasksSummaryStrip`
- Scope `watching` i `tasks-directory.js`: `createdByMemberKey === mig` og ansvarlig er en anden (åbne)
- Tæller i portfolio-summary: `watchingCount` / `createdByMeCount` (`lib/server/tasks-data.js`, `computeTasksSummary`)

## 3. Opgaver → Delopgaver / checkliste — DONE (synlighed)

Delopgaver fandtes allerede; synlighed er styrket.

- Sektion altid synlig: **«Delopgaver / checkliste»** med progress `done/total`, checkbox-look, tom-state (`task-subtasks-section.js`)
- Badge på liste/kort: `x/y del` når parent har delopgaver (`tasks-directory.js`, `task-grid-card.js`)
- Counts hentes via aggregation i `enrichTaskWireRowsWithSubtaskCounts`

> Afhængigheder mellem delopgaver (blocking) er **ikke** bygget — kun checkliste/status pr. del.

## 4. Opgaver → Filtrering / visning / historik — DONE (delvist ift. ønsket)

- **KPI-kort** erstattet af kompakte **prædefinerede filtre** (`tasks-summary-strip.js`)
- Presets: Alle / Åbne / Overskredet / Høj prio / Følger / Historik (lukkede)
- **Sortering:** deadline, prioritet, titel, **oprettet** (dropdown i directory)
- **Månedsvælger** uændret (som aftalt)
- Avanceret filter-preset **«Lukkede / historik»**
- Ved status → færdig/afbrudt: sætter `completedAt` + genererer **AI-resume** (`closureSummary`) via `CLAUDE_API_KEY` (`task-closure-summary.js`); vises på opgavesiden

### Åbne spørgsmål / ikke lavet

- Egentlig **dato-interval picker** (fra–til) oveni månedsvælgeren — ikke tilføjet; månedsvælgeren kan stadig dække flere måneder via eksisterende period-UI
- Automatisk «arkiv pr. kunde» med særskilt historik-side — lukkede ligger i perioden + resume på opgaven; ingen separat kunde-arkiv-UI endnu
- AI-resume kører synkront ved lukning (kan tage et par sekunder); fejler stille uden API-nøgle

## 5. Opgaver → Styring / belastning — DONE (formel, ikke blokerende)

Heads-up når ansvarlig ser overbelastet ud omkring deadline.

- API: `GET /api/tasks/assignee-load?memberKey=&dueDate=`
- Logik: åbne opgaver med due ±3 dage; advarsel ved ≥4 opgaver eller ≥16 t estimat (`task-assignee-load.js`)
- Vises i **Ny opgave**-formularen; oprettelse kan altid fortsætte
- Ingen AI/kalender-agent — bevidst simpel formel (som ønsket)

### Åbne spørgsmål

- Skal tærskler (4 opgaver / 16 t / ±3 dage) være admin-indstillinger?
- Skal samme check også køre ved redigering af deadline/ansvarlig på eksisterende opgave?
- «Send notits om prioritering» er kun tekst i advarslen — ingen automatisk notifikation endnu

## Primære filer

| Område | Filer |
|--------|--------|
| Betaling | `payment-terms.js`, `contracts-send-modal.js`, `contract-send-data.js`, `contract.js` (model) |
| Watcher / filtre | `tasks-summary-strip.js`, `tasks-directory.js`, `tasks-portfolio.js`, `task-utils.js` |
| Delopgaver | `task-subtasks-section.js`, `tasks-data.js` (counts) |
| Lukning/AI | `task-closure-summary.js`, `tasks-data.js` (`updateTaskMongo`) |
| Belastning | `task-assignee-load.js`, `app/api/tasks/assignee-load/route.js`, `tasks-create-form.js` |

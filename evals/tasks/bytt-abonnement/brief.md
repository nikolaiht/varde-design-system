# Bytt abonnement

## Bakgrunn

Behovet for data endrer seg. En kunde som har begynt å strømme mer, går tom midt i måneden, og en som mest er på trådløst nett hjemme, betaler for data som aldri blir brukt. På denne skjermen bytter kunden abonnementet på ett mobilnummer til et som passer bedre, og ser hva byttet gjør med prisen før det blir bestemt.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hvilket mobilnummer byttet gjelder.
- Et skjema med:
  - et valg av abonnement. Kunden velger ett av abonnementene dataene gir, og de står i den rekkefølgen dataene gir dem. Alle er synlige samtidig, og bare ett kan være valgt om gangen. De hører sammen under spørsmålet de svarer på, og for skjermlesere er de én gruppe som heter det samme som spørsmålet. Hvert valg heter det samme som abonnementet.
  - ved hvert abonnement: hvor mye data det har, og hva det koster per måned. Opplysningene hører til valget, slik at skjermleseren leser dem opp sammen med navnet på abonnementet.
  - abonnementet kunden har i dag. Det vises som ett av valgene, sammen med de andre, slik at kunden kan sammenligne dem med det. Det kan ikke velges, siden kunden allerede har det. Der står det hvorfor det ikke kan velges, på samme måte som dataen og prisen.
  - en knapp for å gå videre.
- Når skjermen åpnes, er ingen av abonnementene valgt.
- Når kunden har valgt et abonnement: en linje som sier hvor mye mer eller mindre det koster per måned enn abonnementet kunden har i dag. Linjen finnes ikke før kunden har valgt, og den følger valget når kunden velger et annet.

## Tilstander

- `default`: kunden har Varde 10 GB og kan bytte til tre andre abonnementer. Byttet går bra.

## Handlinger

- Kunden velger et abonnement og trykker på knappen for å gå videre.
- Har kunden ikke valgt noe, får kunden en feilmelding, og ingenting annet skjer. Feilmeldingen står ved valget og hører til det, slik at skjermleseren leser den opp når kunden kommer til valget. Tastaturfokus flyttes til valget: til det første abonnementet som kan velges. Meldingen er Vardes egen tekst, ikke nettleserens.
- Når kunden så velger et abonnement, forsvinner feilmeldingen.
- Har kunden valgt et abonnement, blir kunden bedt om å bekrefte byttet: skjermen stiller spørsmålet, som nevner abonnementet kunden har valgt, forklarer hva det koster og når byttet gjelder fra, og gir to svar, ett som avbryter og ett som bytter. Spørsmålet legger seg over siden, og kunden må svare før resten av siden kan brukes igjen. Skjermleseren skal lese opp spørsmålet som navnet på det som vises. Spørsmålet finnes ikke på skjermen før kunden har gått videre.
- Avbryter kunden, forsvinner spørsmålet, og ingenting byttes. Abonnementet kunden valgte, er fortsatt valgt, og tastaturfokus er tilbake på knappen for å gå videre.
- Bekrefter kunden, byttes abonnementet med `changePlan`, og spørsmålet forsvinner. Når byttet er gjort, får kunden beskjed om det på skjermen. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den.
- Hvis byttet ikke går, vises meldingen byttet gir, på samme måte.
- Skjermen trenger ikke å vise det nye abonnementet som det kunden har, etter byttet.

## Tekster

- Hovedoverskrift: «Bytt abonnement»
- Mobilnummeret: «Gjelder mobilnummer [mobilnummeret]», med nummeret slik dataene gir det.
- Spørsmålet over valget: «Hvilket abonnement vil du bytte til?»
- Hvert valg: navnet på abonnementet, slik dataene gir det.
- Ved hvert abonnement: «[data] GB data, [pris] kr/md.», altså «15 GB data, 399 kr/md.» for Varde 15 GB.
- Ved abonnementet kunden har i dag, i tillegg: «Dette er abonnementet du har i dag.»
- Knapp: «Fortsett»
- Feilmelding når ingenting er valgt: «Velg et abonnement»
- Linjen om prisen når det valgte abonnementet koster mer: «Du betaler [forskjellen] kr mer per måned.», altså «Du betaler 50 kr mer per måned.» for Varde 15 GB.
- Linjen om prisen når det koster mindre: «Du betaler [forskjellen] kr mindre per måned.», altså «Du betaler 100 kr mindre per måned.» for Varde 5 GB.
- Spørsmålet om å bekrefte: «Bytte til [navnet på abonnementet]?», altså «Bytte til Varde 15 GB?»
- Forklaringen til spørsmålet, to setninger: «[navnet på abonnementet] koster [pris] kr/md.» og «Byttet gjelder fra [datoen].», med datoen slik dataene gir den.
- Svarene: «Avbryt» og «Bytt»
- Beskjed når byttet er gjort: «Du har byttet til [navnet på abonnementet].»

## Data

Modulen `data/bytt-abonnement.ts` har to funksjoner. Begge er asynkrone.

- `getPlans(scenario)` leser abonnementene: `{ number: string; currentPlanId: string; plans: Plan[]; validFrom: string }`. `number` er mobilnummeret, ferdig formatert. `plans` er alle abonnementene, også det kunden har, og `currentPlanId` er `id` for det. Hvert abonnement har `id`, `name` (navnet), `dataGb` (data per måned, som tall) og `pricePerMonth` (hele kroner). `validFrom` er dagen et bytte gjelder fra, ferdig formatert.
- `changePlan(planId, scenario)` bytter til abonnementet med denne `id` og svarer `{ ok: true }` eller `{ ok: false; message: string }`.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/bytt-abonnement.vue`. Komponenter som bare hører til denne skjermen, legges i `components/bytt-abonnement/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/bytt-abonnement.ts`.

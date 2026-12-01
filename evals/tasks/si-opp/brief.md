# Si opp abonnement

## Bakgrunn

Noen kunder vil si opp mobilabonnementet sitt: de har fått et bedre tilbud, er misfornøyde med dekningen eller trenger det ikke lenger. Det skal de kunne gjøre selv på Min side, uten å ringe kundeservice. Samtidig er en oppsigelse alvorlig, fordi kunden mister mobilnummeret sitt. Skjermen skal derfor si tydelig hva kunden mister, spørre hvorfor kunden går, og be om bekreftelse før noe blir sagt opp.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hvilket abonnement det gjelder: navnet og mobilnummeret.
- En advarsel som sier hva kunden mister, og når abonnementet avsluttes. Den står der fra skjermen åpnes.
- Et skjema med:
  - et valg av grunn. Kunden velger én av fire grunner. Alle er synlige samtidig, og bare én kan være valgt om gangen. De hører sammen under spørsmålet de svarer på, og for skjermlesere er de én gruppe som heter det samme som spørsmålet. Spørsmålet må besvares, og det står i spørsmålet.
  - en knapp for å gå videre.
- Når skjermen åpnes, er ingen grunn valgt.

## Tilstander

- `default`: oppsigelsen går bra.
- `save-error`: oppsigelsen går ikke. `cancelSubscription` svarer med en melding.

## Handlinger

- Kunden velger en grunn og trykker på knappen for å gå videre.
- Har kunden ikke valgt en grunn, får kunden en feilmelding, og ingenting annet skjer. Feilmeldingen står ved valget og hører til det, slik at skjermleseren leser den opp når kunden kommer til valget. Tastaturfokus flyttes til valget: til den første grunnen. Meldingen er Vardes egen tekst, ikke nettleserens.
- Når kunden så velger en grunn, forsvinner feilmeldingen.
- Har kunden valgt en grunn, blir kunden bedt om å bekrefte oppsigelsen: skjermen stiller spørsmålet, forklarer hva som skjer og at det ikke kan angres, og gir to svar, ett som beholder abonnementet og ett som sier det opp. Spørsmålet legger seg over siden, og kunden må svare før resten av siden kan brukes igjen. Skjermleseren skal lese opp spørsmålet som navnet på det som vises. Spørsmålet finnes ikke på skjermen før kunden har gått videre.
- Når spørsmålet vises, står tastaturfokus på svaret som beholder abonnementet, slik at et tastetrykk for mye ikke sier opp noe.
- Velger kunden å beholde abonnementet, forsvinner spørsmålet, og ingenting blir sagt opp. Grunnen kunden valgte, er fortsatt valgt, og tastaturfokus er tilbake på knappen for å gå videre.
- Bekrefter kunden, sies abonnementet opp med `cancelSubscription` og grunnen kunden valgte, og spørsmålet forsvinner.
- Går oppsigelsen bra, forsvinner skjemaet med valget og knappen, og skjermen viser en kvittering i stedet: en overskrift som sier at abonnementet er sagt opp, og under den når det avsluttes. Kunden skal ikke måtte lete etter kvitteringen med skjermleser: flytt tastaturfokus til overskriften i kvitteringen, eller gi beskjed til skjermleseren, slik at kvitteringen blir lest opp.
- Går oppsigelsen ikke, vises meldingen oppsigelsen gir, på skjermen. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den. Skjemaet står som før, med grunnen kunden valgte, og kvitteringen vises ikke.

## Tekster

- Hovedoverskrift: «Si opp abonnement»
- Abonnementet: navnet og mobilnummeret, slik dataene gir dem.
- Advarselen: «Du mister mobilnummeret [mobilnummeret]» og under den «Abonnementet avsluttes [sluttdatoen]. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.», med sluttdatoen slik dataene gir den.
- Spørsmålet over valget: «Hvorfor vil du si opp? (må velges)». Det er hele teksten kunden ser over valget, og gruppen heter det samme. Merket «(må velges)» står altså én gang, rett etter spørsmålet.
- Grunnene, i denne rekkefølgen: «Det er for dyrt», «Dekningen er for dårlig», «Jeg bytter til en annen operatør» og «Jeg trenger det ikke lenger»
- Knapp: «Gå videre»
- Feilmelding når ingen grunn er valgt: «Velg en grunn»
- Spørsmålet om å bekrefte: «Si opp abonnementet?»
- Forklaringen til spørsmålet: «Abonnementet avsluttes [sluttdatoen], og du mister mobilnummeret [mobilnummeret]. Det kan ikke angres etter den datoen.»
- Svarene: «Behold abonnementet» og «Si opp abonnementet»
- Overskriften i kvitteringen: «Abonnementet er sagt opp»
- Under overskriften i kvitteringen: «[navnet på abonnementet] avsluttes [sluttdatoen]. Du kan bruke abonnementet som før frem til da.»
- Melding når oppsigelsen ikke går: den oppsigelsen gir, som er «Vi fikk ikke sagt opp abonnementet. Prøv igjen om litt.»

## Data

Modulen `data/si-opp.ts` har to funksjoner. Begge er asynkrone.

- `getCancellation(scenario)` leser abonnementet: `{ subscription: string; number: string; endDate: string }`. `subscription` er navnet på abonnementet, `number` er mobilnummeret og `endDate` er dagen abonnementet avsluttes. Nummeret og datoen er ferdig formatert.
- `cancelSubscription(reason, scenario)` sier opp abonnementet og svarer `{ ok: true }` eller `{ ok: false; message: string }`. `reason` er grunnen kunden valgte: `'price'` (for dyrt), `'coverage'` (dekningen), `'other-operator'` (bytter operatør) eller `'not-needed'` (trenger det ikke lenger).

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/si-opp.vue`. Komponenter som bare hører til denne skjermen, legges i `components/si-opp/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/si-opp.ts`.

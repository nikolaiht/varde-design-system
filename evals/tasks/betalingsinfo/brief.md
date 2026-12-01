# Betalingsinformasjon

## Bakgrunn

Hver måned sender Varde en faktura til kunden. Noen vil ha den på e-post, noen som eFaktura i nettbanken, og noen vil fortsatt ha den på papir i postkassen. Kunden kommer til denne skjermen for å rette e-postadressen fakturaen sendes til, eller for å bytte måten den kommer på, ofte etter at en faktura ikke kom frem.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Et skjema med:
  - et felt for e-postadressen, med en kort forklaring av hva adressen brukes til. Adressen må fylles ut uansett hvordan kunden vil ha fakturaen, fordi Varde også sender varsel om ny faktura dit.
  - et valg av hvordan kunden vil ha fakturaen. Kunden velger ett av tre: e-post, eFaktura eller papir. Alle tre er synlige samtidig, og bare ett kan være valgt om gangen. De hører sammen under spørsmålet de svarer på, og for skjermlesere er de én gruppe som heter det samme som spørsmålet. Ved papir står det hva det koster.
  - en knapp som lagrer.
- Når skjermen åpnes, står e-postadressen og valget slik kunden har dem fra før.

## Tilstander

- `default`: lagringen går bra.
- `save-error`: lagringen går ikke. `savePaymentInfo` svarer med en melding.

## Handlinger

- Kunden endrer e-postadressen, velger hvordan fakturaen skal komme, og trykker på knappen som lagrer.
- Da kontrolleres e-postadressen først. Er feltet tomt, får kunden én feilmelding. Står det noe i feltet som ikke inneholder @, får kunden en annen. Meldingene er Vardes egne tekster, ikke nettleserens.
- Når adressen ikke er godkjent, lagres ingenting. Feilmeldingen står ved feltet og hører til feltet, slik at skjermleseren leser den opp sammen med feltet. Feltet er merket som ugyldig for skjermlesere, og tastaturfokus flyttes til feltet.
- Når kunden har rettet adressen og lagrer på nytt, er feilmeldingen borte, og feltet er ikke lenger merket som ugyldig.
- Når adressen er godkjent, lagres den og valget med `savePaymentInfo`. Går det bra, får kunden beskjed om det på skjermen. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den. Skjemaet blir stående etter lagringen, med e-postadressen og valget slik kunden lagret dem.
- Går lagringen ikke, vises meldingen lagringen gir, og skjermleseren får beskjed på samme måte. Det kunden har skrevet og valgt, står som det var da kunden trykket. Beskjeden om at det er lagret, vises ikke.

## Tekster

- Hovedoverskrift: «Betalingsinformasjon»
- Feltet: «E-postadresse»
- Forklaringen til feltet: «Vi sender faktura eller varsel om ny faktura hit.»
- Spørsmålet over valget: «Hvordan vil du ha fakturaen?»
- Valgene: «E-post», «eFaktura» og «Papir»
- Ved valget «Papir»: «49 kr per faktura»
- Knapp: «Lagre»
- Feilmelding når feltet er tomt: «Skriv inn e-postadressen»
- Feilmelding når adressen ikke inneholder @: «Skriv en e-postadresse med @, for eksempel navn@example.no»
- Beskjed når det er lagret: «Betalingsinformasjonen er lagret.»
- Melding når lagringen ikke går: den lagringen gir, som er «Vi fikk ikke lagret endringene. Prøv igjen om litt.»

## Data

Modulen `data/betalingsinfo.ts` har to funksjoner. Begge er asynkrone.

- `getPaymentInfo(scenario)` leser det kunden har fra før: `{ email: string; delivery: 'email' | 'efaktura' | 'paper' }`. `delivery` er hvordan kunden får fakturaen: på e-post, som eFaktura eller på papir.
- `savePaymentInfo(info, scenario)` lagrer en verdi av samme form og svarer `{ ok: true }` eller `{ ok: false; message: string }`.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/betalingsinfo.vue`. Komponenter som bare hører til denne skjermen, legges i `components/betalingsinfo/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/betalingsinfo.ts`.

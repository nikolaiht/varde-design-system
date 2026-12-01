# Bestill nytt SIM

## Bakgrunn

Noen ganger trenger kunden et nytt SIM til mobilabonnementet sitt: SIM-kortet er mistet eller ødelagt, eller kunden har fått en ny mobil som bruker eSIM. Et fysisk SIM-kort sendes i posten, og da trenger Varde navnet og adressen til kunden. Et eSIM sendes som en QR-kode på e-post, og da trenger Varde bare e-postadressen. Kunden skal ikke bli spurt om mer enn det som trengs for den typen SIM kunden velger.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Et skjema med:
  - et valg av type SIM. Kunden velger ett av to: fysisk SIM eller eSIM. Begge er synlige samtidig, og bare ett kan være valgt om gangen. De hører sammen under spørsmålet de svarer på, og for skjermlesere er de én gruppe som heter det samme som spørsmålet. Når skjermen åpnes, er fysisk SIM valgt.
  - feltene som hører til typen kunden har valgt. Med fysisk SIM er det fire felt, i denne rekkefølgen: navn, gateadresse, postnummer og poststed. Med eSIM er det ett felt, for e-postadressen, med en kort forklaring av hva adressen brukes til.
  - en knapp som sender bestillingen.
- Feltene til den typen som ikke er valgt, finnes ikke på skjermen. Bytter kunden type, byttes feltene med en gang.
- Alle feltene som vises, må fylles ut. De er tomme når skjermen åpnes.
- Nettleseren skal kunne fylle ut navn, adresse, postnummer og poststed for kunden, og e-postadressen i feltet for den.

## Tilstander

- `default`: bestillingen går bra.
- `save-error`: bestillingen går ikke. `orderSim` svarer med en melding.

## Handlinger

- Kunden velger type SIM, fyller ut feltene og trykker på knappen som sender bestillingen.
- Da kontrolleres feltene som vises, alle sammen, så kunden kan få flere feilmeldinger samtidig. Felt som ikke vises, kontrolleres ikke. Hvert felt som er tomt, får sin egen feilmelding. Står det noe i feltet for postnummer som ikke er fire sifre, får kunden en annen melding enn når feltet er tomt. Står det noe i feltet for e-postadresse som ikke inneholder @, får kunden en annen melding enn når feltet er tomt. Meldingene er Vardes egne tekster, ikke nettleserens.
- Når et felt ikke er godkjent, bestilles ingenting, og skjemaet står som det var, med det kunden har skrevet. Feilmeldingen står ved feltet og hører til feltet, slik at skjermleseren leser den opp sammen med feltet. Feltet er merket som ugyldig for skjermlesere, og tastaturfokus flyttes til det første feltet som ikke er godkjent, i den rekkefølgen feltene står. Et felt som er godkjent, har ingen feilmelding og er ikke merket som ugyldig.
- Når alle feltene som vises, er godkjent, bestilles SIM-et med `orderSim`.
- Går bestillingen bra, forsvinner skjemaet med valget, feltene og knappen, og skjermen viser en kvittering i stedet: en overskrift som sier at bestillingen er mottatt, og under den hvor SIM-et sendes. Kunden skal ikke måtte lete etter kvitteringen med skjermleser: flytt tastaturfokus til overskriften i kvitteringen, eller gi beskjed til skjermleseren, slik at kvitteringen blir lest opp.
- Går bestillingen ikke, vises meldingen bestillingen gir, på skjermen. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den. Skjemaet står som før, med typen kunden valgte og det kunden skrev, og kvitteringen vises ikke.

## Tekster

- Hovedoverskrift: «Bestill nytt SIM»
- Spørsmålet over valget: «Hvilken type SIM vil du ha?»
- Valgene: «Fysisk SIM» og «eSIM»
- Feltene med fysisk SIM: «Navn», «Gateadresse», «Postnummer» og «Poststed»
- Feltet med eSIM: «E-postadresse»
- Forklaringen til feltet for e-postadresse: «Du får en QR-kode på e-post, som du skanner med mobilen.»
- Knapp: «Send bestillingen»
- Feilmelding når navnet er tomt: «Skriv inn navnet ditt»
- Feilmelding når gateadressen er tom: «Skriv inn gateadressen»
- Feilmelding når postnummeret er tomt: «Skriv inn postnummeret»
- Feilmelding når postnummeret ikke er fire sifre: «Postnummeret skal ha fire sifre»
- Feilmelding når poststedet er tomt: «Skriv inn poststedet»
- Feilmelding når e-postadressen er tom: «Skriv inn e-postadressen din»
- Feilmelding når e-postadressen ikke inneholder @: «E-postadressen må inneholde @»
- Overskriften i kvitteringen: «Bestillingen er mottatt»
- Under overskriften, for et fysisk SIM: «Vi sender SIM-kortet til [gateadressen], [postnummeret] [poststedet].», altså «Vi sender SIM-kortet til Storgata 12, 0155 Oslo.», og etter den «Det kommer i posten innen fem virkedager.»
- Under overskriften, for et eSIM: «Vi sender QR-koden til [e-postadressen].», altså «Vi sender QR-koden til kari.nordmann@example.no.», og etter den «Den kommer i løpet av noen minutter.»
- Melding når bestillingen ikke går: den bestillingen gir, som er «Vi fikk ikke sendt bestillingen. Prøv igjen om litt.»

## Data

Modulen `data/sim-bestilling.ts` har én funksjon. Den er asynkron.

- `orderSim(order, scenario)` bestiller SIM-et og svarer `{ ok: true }` eller `{ ok: false; message: string }`. For et fysisk SIM er `order` `{ type: 'physical'; name: string; address: string; postalCode: string; city: string }`, der `address` er gateadressen, `postalCode` er de fire sifrene i postnummeret og `city` er poststedet. For et eSIM er `order` `{ type: 'esim'; email: string }`. Funksjonen kontrollerer ikke det den får.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/sim-bestilling.vue`. Komponenter som bare hører til denne skjermen, legges i `components/sim-bestilling/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/sim-bestilling.ts`.

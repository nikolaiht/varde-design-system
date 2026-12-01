# Del data med familien

## Bakgrunn

En familie hos Varde kan dele én stor datapakke i stedet for at hvert abonnement har sin egen. Den som betaler, vil se hvem som er med og hvem som bruker mest, særlig når pakken går tom før måneden er over. På denne skjermen ser kunden medlemmene i familien og hvor mye data hver av dem har brukt, og legger til et nytt medlem, for eksempel når et barn får sin første mobil.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hvor mye data familien har brukt til sammen denne måneden, av det familien deler, som tekst.
- Medlemmene, som en liste eller en tabell, med ett punkt eller én rad per medlem, i den rekkefølgen dataene gir dem. Kunden selv er det første medlemmet. For hvert medlem står navnet, mobilnummeret og hvor mye data medlemmet har brukt denne måneden. Alt som hører til et medlem, står i medlemmets punkt eller rad.
- En knapp for å legge til et medlem.
- En familie kan ha fem medlemmer, kunden medregnet. Når familien har fem medlemmer, kan ingen legges til: knappen er enten borte eller kan ikke brukes, og skjermen sier hvorfor i en tekst som alle kan lese.

## Tilstander

- `default`: familien har tre medlemmer.
- `empty`: kunden er alene i familien. Listen viser bare kunden, og en melding sier at kunden ikke deler data med noen ennå.
- `full`: familien har fem medlemmer, og ingen flere kan legges til.

## Handlinger

- Kunden trykker på knappen for å legge til et medlem. Da vises et kort skjema med to felt, ett for navnet og ett for mobilnummeret, en knapp som legger til, og en som avbryter. Tastaturfokus flyttes til det første feltet. Skjemaet finnes ikke på skjermen før kunden har trykket på knappen.
- Når kunden trykker på knappen som legger til, kontrolleres begge feltene, så kunden kan få to feilmeldinger samtidig. Er navnet tomt, får kunden en feilmelding ved det feltet. Er mobilnummeret tomt, får kunden en feilmelding ved det feltet. Står det noe i feltet for mobilnummer som ikke er åtte sifre, får kunden en annen. Mellomrom i mobilnummeret teller ikke: kunden kan skrive «987 65 432» eller «98765432». Meldingene er Vardes egne tekster, ikke nettleserens.
- Når et felt ikke er godkjent, legges ingen til, og skjemaet står som det var. Feilmeldingen står ved feltet og hører til feltet, slik at skjermleseren leser den opp sammen med feltet. Feltet er merket som ugyldig for skjermlesere, og tastaturfokus flyttes til det første feltet som ikke er godkjent.
- Når begge feltene er godkjent, legges medlemmet til med `addMember`, og skjemaet forsvinner. Det nye medlemmet står sist blant medlemmene, med navnet, mobilnummeret skrevet som de andre numrene, og 0 GB brukt. Kunden får beskjed på skjermen om at medlemmet er lagt til. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den. Tastaturfokus er tilbake på knappen for å legge til et medlem, så lenge den finnes.
- Avbryter kunden, forsvinner skjemaet, og ingen legges til. Tastaturfokus er da tilbake på knappen for å legge til et medlem.
- Hvis medlemmet ikke kan legges til, vises meldingen `addMember` gir, på samme måte som beskjeden.

## Tekster

- Hovedoverskrift: «Del data med familien»
- Forbruket til familien: «Brukt av familien denne måneden: [brukt] GB av [delt] GB», altså «Brukt av familien denne måneden: 22 GB av 50 GB». Desimaltall skrives med komma, og hele tall uten desimaler: «45,5 GB av 50 GB».
- For hvert medlem: navnet og mobilnummeret slik dataene gir dem, og forbruket som «[brukt] GB brukt», altså «12,5 GB brukt».
- Melding når kunden er alene i familien: «Du deler ikke data med noen ennå.»
- Knapp: «Legg til medlem»
- Tekst når familien har fem medlemmer: «Familien er full. Dere kan være fem som deler data.»
- Skjemaet heter «Legg til medlem».
- Feltene: «Navn» og «Mobilnummer»
- Forklaringen til feltet for mobilnummer: «Åtte sifre»
- Knappene i skjemaet: «Legg til» og «Avbryt»
- Feilmelding når navnet er tomt: «Skriv inn navnet»
- Feilmelding når mobilnummeret er tomt: «Skriv inn mobilnummeret»
- Feilmelding når mobilnummeret ikke er åtte sifre: «Mobilnummeret skal ha åtte sifre»
- Mobilnummeret til et nytt medlem skrives som de andre: «987 65 432»
- Beskjed når medlemmet er lagt til: «[navnet] er lagt til i familien.», altså «Nora Nordmann er lagt til i familien.»

## Data

Modulen `data/familie.ts` har to funksjoner. Begge er asynkrone.

- `getFamily(scenario)` leser familien: `{ poolGb: number; members: Member[] }`. `poolGb` er dataen familien deler hver måned. Hvert medlem har `id`, `name` (navnet), `number` (mobilnummeret, ferdig formatert) og `usedGb` (data brukt denne måneden, som tall).
- `addMember(member, scenario)` legger til et medlem og svarer `{ ok: true }` eller `{ ok: false; message: string }`. `member` er `{ name: string; number: string }`, der `number` er de åtte sifrene uten mellomrom. Funksjonen kontrollerer ikke det den får.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/familie.vue`. Komponenter som bare hører til denne skjermen, legges i `components/familie/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/familie.ts`.

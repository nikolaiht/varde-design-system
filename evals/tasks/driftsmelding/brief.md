# Driftsmeldinger

## Bakgrunn

Når mobilen plutselig ikke virker, lurer kunden først på om feilen ligger hos Varde eller i egen telefon. Mange går da inn på Min side over trådløst nett for å se etter. På denne skjermen ser kunden om det er en kjent feil på mobilnettet, hva den rammer og hvor lenge den har vart, og kan sjekke på nytt uten å laste siden en gang til.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Når det er en feil: feilen under en egen overskrift, som er navnet på feilen slik dataene gir det. Under overskriften står hvilke tjenester som er berørt, og når feilen startet.
- Når det ikke er noen feil: en tekst som sier det. Da vises ingen overskrift for en feil, og ingenting om berørte tjenester eller når en feil startet.
- En knapp for å sjekke på nytt. Den er der i alle tilstander.
- En lenke til hjelp. Den er der i alle tilstander.

## Tilstander

- `default`: det er en feil på mobilnettet. Den er der fortsatt hver gang kunden sjekker på nytt.
- `resolving`: det er en feil på mobilnettet når skjermen åpnes. Den er rettet første gang kunden sjekker på nytt.
- `ok`: det er ingen feil.

## Handlinger

- Kunden trykker på knappen for å sjekke på nytt. Skjermen leser da statusen en gang til med `getStatus` og viser det den får: er feilen rettet, forsvinner overskriften for feilen og det som står under den, og teksten om at det ikke er noen feil, vises i stedet.
- Etter hver sjekk får kunden en beskjed på skjermen om hva sjekken ga. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den. Det er tre beskjeder: én når feilen fortsatt er der, én når feilen er rettet siden sist, og én når det ikke var noen feil og fortsatt ikke er det.
- Bare beskjeden fra den siste sjekken vises. Før kunden har sjekket på nytt, vises ingen av dem.
- Tastaturfokus blir stående på knappen for å sjekke på nytt etter at kunden har trykket på den, også når feilen er rettet og det som vises på skjermen, er byttet ut.
- Lenken til hjelp går til `/hjelp`. Siden den går til, finnes ikke ennå og skal ikke lages.
- I disse tilstandene kommer det aldri en ny feil mens kunden ser på skjermen.

## Tekster

- Hovedoverskrift: «Driftsmeldinger»
- Overskrift for feilen: navnet på feilen, slik dataene gir det.
- Under overskriften for feilen: «Berørte tjenester: [tjenestene]» og «Feilen startet: [tidspunktet]», med tjenestene og tidspunktet slik dataene gir dem.
- Når det ikke er noen feil: «Ingen kjente feil» og under den «Mobilnettet fungerer som det skal.»
- Knapp: «Sjekk på nytt»
- Lenke: «Få hjelp»
- Beskjed når feilen fortsatt er der: «Feilen er ikke rettet ennå.»
- Beskjed når feilen er rettet siden sist: «Mobilnettet fungerer igjen.»
- Beskjed når det ikke var noen feil og fortsatt ikke er det: «Alt fungerer fortsatt som det skal.»

## Data

Modulen `data/driftsmelding.ts` har én funksjon. Den er asynkron.

- `getStatus(scenario, attempt)` leser statusen: `{ fault: Fault | null }`. `fault` er `null` når det ikke er noen feil. En feil har `title` (navnet på feilen), `affected` (tjenestene som er berørt) og `since` (når feilen startet). Alle tre er ferdig formatert.
- `attempt` er hvilken gang skjermen leser statusen: 1 når skjermen åpnes, 2 første gang kunden sjekker på nytt, 3 neste gang, og så videre. Skjermen teller selv. Funksjonen husker ingenting mellom to kall, så det samme kallet gir alltid det samme svaret.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/driftsmelding.vue`. Komponenter som bare hører til denne skjermen, legges i `components/driftsmelding/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/driftsmelding.ts`.

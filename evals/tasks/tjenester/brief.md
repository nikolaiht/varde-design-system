# Tilleggstjenester

## Bakgrunn

Et mobilabonnement hos Varde har tilleggstjenester. De fleste er inkludert i abonnementet og kan slås av og på så ofte kunden vil, og noen få koster noe ekstra hver måned. Kunden kommer til denne skjermen for å se hva som er slått på, og for å endre det, for eksempel for å slå av mobilsvar. En endring gjelder med en gang, så kunden skal aldri begynne å betale for noe ved et uhell.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hver tjeneste, i den rekkefølgen dataene gir dem, som noe kunden slår av og på. Det viser om tjenesten er av eller på akkurat nå, og når skjermen åpnes, står hver tjeneste slik dataene sier. Skjermleseren skal lese opp navnet på tjenesten som navnet på det kunden slår av og på, og om tjenesten er av eller på.
- Ved hver tjeneste står hva den koster per måned, eller at den er inkludert. Prisen hører til tjenesten, slik at skjermleseren leser den opp sammen med tjenesten.
- Skjermen har ingen knapp som lagrer. En endring lagres i det kunden gjør den.

## Tilstander

- `default`: abonnementet har fire tjenester. Tre er inkludert, og én koster penger. To av de inkluderte er slått på, og de to andre tjenestene er slått av. Endringer går bra.
- `save-error`: de samme fire tjenestene, men ingen endring går. `setService` svarer med en melding.

## Handlinger

- Slår kunden av eller på en tjeneste som er inkludert, lagres endringen med en gang med `setService`. Kunden blir ikke spurt om noe først.
- Slår kunden på en tjeneste som koster penger, blir kunden først bedt om å bekrefte: skjermen stiller spørsmålet, som nevner tjenesten, forklarer hva den koster og når beløpet kommer, og gir to svar, ett som avbryter og ett som slår på. Spørsmålet legger seg over siden, og kunden må svare før resten av siden kan brukes igjen. Skjermleseren skal lese opp spørsmålet som navnet på det som vises. Spørsmålet finnes ikke på skjermen før kunden har prøvd å slå på tjenesten.
- Avbryter kunden, forsvinner spørsmålet, og ingenting lagres. Tjenesten er fortsatt av, kunden får ingen beskjed om at noe er endret, og tastaturfokus er tilbake på tjenesten.
- Bekrefter kunden, lagres endringen med `setService`, og spørsmålet forsvinner.
- Å slå av en tjeneste som koster penger, trenger ingen bekreftelse. Det lagres med en gang, som for de andre.
- Går lagringen bra, viser tjenesten det den er endret til, og kunden får beskjed på skjermen om hvilken tjeneste som er slått av eller på. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den.
- Går lagringen ikke, er tjenesten ikke endret: den står igjen som den sto før kunden prøvde. Meldingen lagringen gir, vises på skjermen, og skjermleseren får beskjed på samme måte. Kunden får ingen beskjed om at noe er slått av eller på.
- Skjermen viser bare beskjeden om den siste endringen. Når kunden gjør en ny endring, er beskjeden om den forrige borte.

## Tekster

- Hovedoverskrift: «Tilleggstjenester»
- Tjenestene: navnet slik dataene gir det, altså «Mobilsvar» for tjenesten som heter Mobilsvar.
- Pris ved en tjeneste som er inkludert, der `pricePerMonth` er 0: «Inkludert»
- Pris ved en tjeneste som koster penger: hele kroner fulgt av «kr/md.», altså «49 kr/md.» for en tjeneste til 49 kroner i måneden.
- Beskjed når en tjeneste er slått på: «[navnet på tjenesten] er slått på.», altså «Tapt anrop på SMS er slått på.»
- Beskjed når en tjeneste er slått av: «[navnet på tjenesten] er slått av.», altså «Mobilsvar er slått av.»
- Spørsmålet: «Slå på [navnet på tjenesten]?», altså «Slå på Skylagring 100 GB?»
- Forklaringen til spørsmålet: «[navnet på tjenesten] koster [prisen] kr/md.», altså «Skylagring 100 GB koster 49 kr/md.», og etter den «Beløpet kommer på fakturaen fra og med neste måned.»
- Svarene: «Avbryt» og «Slå på»
- Melding når lagringen ikke går: den lagringen gir, som er «Vi fikk ikke lagret endringen. Prøv igjen om litt.»

## Data

Modulen `data/tjenester.ts` har to funksjoner. Begge er asynkrone.

- `getServices(scenario)` gir tjenestene til abonnementet: `Service[]`. Hver tjeneste har `id`, `name` (navnet), `pricePerMonth` (hele kroner per måned, og 0 for en tjeneste som er inkludert) og `on` (om tjenesten er slått på).
- `setService(id, on, scenario)` slår tjenesten med denne `id`-en på (`true`) eller av (`false`) og svarer `{ ok: true }` eller `{ ok: false; message: string }`. Funksjonen husker ikke endringen: `getServices` svarer det samme etterpå, så skjermen holder selv rede på hva kunden har endret mens den er åpen.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/tjenester.vue`. Komponenter som bare hører til denne skjermen, legges i `components/tjenester/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/tjenester.ts`.

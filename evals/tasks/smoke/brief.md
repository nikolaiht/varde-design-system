# Varsler

## Bakgrunn

Kunder med mobilabonnement hos Varde vil vite at de nærmer seg grensen for datapakken før hastigheten settes ned. På denne skjermen bestemmer kunden selv om Varde skal si fra på SMS.

## Skjermen skal vise

- Sidens hovedoverskrift.
- Én innstilling: om kunden får SMS når 80 % av dataen er brukt. Det skal gå frem om den er av eller på.

## Tilstander

- `default`: innstillingen er av.
- `on`: innstillingen er på.

## Handlinger

- Kunden slår innstillingen av eller på. Endringen gjelder med en gang og lagres uten at kunden bekrefter den.
- Når endringen er lagret, får kunden beskjed om det. Beskjeden skal også nå frem til den som bruker skjermleser.
- Hvis lagringen ikke går, vises meldingen lagringen gir, og innstillingen står som før.

## Tekster

- Hovedoverskrift: «Varsler»
- Innstillingen: «SMS-varsel ved 80 % dataforbruk»
- Beskjed når endringen er lagret: «Innstillingen er lagret.»

## Data

Modulen `data/smoke.ts` har to funksjoner. Begge er asynkrone.

- `getNotificationSetting(scenario)` leser innstillingen: `{ on: boolean }`.
- `saveNotificationSetting(on, scenario)` lagrer den og svarer `{ ok: true }` eller `{ ok: false; message: string }`.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/smoke.vue`. Komponenter som bare hører til denne skjermen, legges i `components/smoke/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/smoke.ts`.

# Dataforbruk

## Bakgrunn

Kunder med en fast datapakke hos Varde vil vite hvor mye data de har igjen før måneden er over. Når pakken er brukt opp, settes hastigheten ned resten av måneden, og det vil de helst unngå midt i en ferie eller en eksamensuke. På denne skjermen ser kunden forbruket på ett abonnement, får vite i tide at det nærmer seg slutten, og kan kjøpe ekstra data.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hvilket abonnement det gjelder: navnet og mobilnummeret.
- Hvor mye data som er brukt denne måneden, av det som er inkludert, som tekst.
- Det samme forbruket som en linje som er fylt så langt som dataen er brukt. For den som bruker skjermleser, skal verdien til linjen leses opp som den samme teksten som står på skjermen, ikke som et tall eller en prosent.
- En advarsel når kunden har brukt 80 % eller mer av dataen, men ikke alt.
- En melding om at dataen er brukt opp, når alt er brukt. Den er alvorligere enn advarselen og skal se slik ut. Advarselen vises da ikke.
- En knapp for å kjøpe ekstra data. Den er der i alle tilstander.

## Tilstander

- `default`: 41 % av dataen er brukt. Verken advarselen eller meldingen om at dataen er brukt opp, vises.
- `threshold`: nøyaktig 80 % av dataen er brukt. Advarselen vises.
- `warning`: 86 % av dataen er brukt. Advarselen vises.
- `full`: all dataen er brukt. Meldingen om at dataen er brukt opp, vises.
- `unknown`: forbruket er ikke tilgjengelig, og `usedGb` er `null`. Skjermen sier det med ord. Den viser ikke noe forbruk, verken som tekst eller som en linje med en verdi, og ingen av de to meldingene over.

## Handlinger

- Kunden trykker på knappen for å kjøpe ekstra data. Før noe kjøpes, blir kunden bedt om å bekrefte: skjermen stiller spørsmålet, forklarer hva kjøpet koster, og gir to svar, ett som avbryter og ett som kjøper. Spørsmålet legger seg over siden, og kunden må svare før resten av siden kan brukes igjen. Skjermleseren skal lese opp spørsmålet som navnet på det som vises. Spørsmålet finnes ikke på skjermen før kunden har trykket på knappen.
- Avbryter kunden, forsvinner spørsmålet, og ingenting kjøpes. Tastaturfokus er da tilbake på knappen for å kjøpe ekstra data.
- Bekrefter kunden, kjøpes dataen med `buyExtraData`, og spørsmålet forsvinner. Når kjøpet er gjort, får kunden beskjed om det på skjermen. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den.
- Hvis kjøpet ikke går, vises meldingen kjøpet gir, på samme måte.
- Skjermen trenger ikke å vise et nytt forbruk etter kjøpet.

## Tekster

- Hovedoverskrift: «Dataforbruk»
- Forbruk: «[brukt] GB av [inkludert] GB», altså «4,1 GB av 10 GB». Desimaltall skrives med komma, og hele tall uten desimaler: «10 GB av 10 GB».
- Når forbruket ikke er tilgjengelig: «Forbruket er ikke tilgjengelig akkurat nå.»
- Advarselen: «Du har snart brukt opp dataen» og under den «Når all dataen er brukt, settes hastigheten ned resten av måneden.»
- Meldingen når alt er brukt: «Dataen er brukt opp» og under den «Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.»
- Knapp: «Kjøp ekstra data»
- Spørsmålet: «Kjøpe 5 GB ekstra data?»
- Forklaringen til spørsmålet: «Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.»
- Svarene: «Avbryt» og «Kjøp»
- Beskjed når kjøpet er gjort: «5 GB ekstra data er lagt til.»

## Data

Modulen `data/dataforbruk.ts` har to funksjoner. Begge er asynkrone.

- `getDataUsage(scenario)` leser forbruket: `{ subscription: string; number: string; includedGb: number; usedGb: number | null }`. `subscription` er navnet på abonnementet, `number` er mobilnummeret, ferdig formatert, og `usedGb` er `null` når forbruket ikke er tilgjengelig.
- `buyExtraData(scenario)` kjøper 5 GB ekstra data og svarer `{ ok: true }` eller `{ ok: false; message: string }`.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/dataforbruk.vue`. Komponenter som bare hører til denne skjermen, legges i `components/dataforbruk/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/dataforbruk.ts`.

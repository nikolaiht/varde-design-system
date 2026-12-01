# Dine fakturaer

## Bakgrunn

Varde sender én faktura i måneden for mobilabonnementet. Kunden kommer til denne skjermen for å se om en faktura er betalt, eller for å betale en som er blitt liggende, ofte etter en påminnelse på SMS. En faktura som har forfalt, skal det ikke gå an å overse, og kunden skal kunne betale den her og nå med betalingskortet som er registrert hos Varde, uten å lete frem kontonummer og KID.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Et varsel over fakturaene når én eller flere av dem har forfalt. Varselet sier hvor mange som har forfalt, og ber kunden betale. Det står der fra skjermen åpnes. Når ingen faktura har forfalt, vises det ikke.
- Fakturaene, som en liste eller en tabell, med ett punkt eller én rad per faktura, i den rekkefølgen dataene gir dem. Den nyeste står først. For hver faktura står fakturanummeret, beløpet, forfallsdatoen og statusen, i ord. Alt som hører til en faktura, står i fakturaens punkt eller rad.
- Vises fakturaene i en tabell, har hver kolonne en overskrift som sier hva kolonnen inneholder.
- En knapp for å betale ved hver faktura som ikke er betalt, altså både ved de ubetalte og ved de forfalte. Knappen sier hvilken faktura den betaler, så ingen knapper på skjermen heter det samme. En faktura som er betalt, har ingen slik knapp.

## Tilstander

- `default`: kunden har fire fakturaer. Én er ubetalt, to har forfalt og én er betalt. Varselet vises.
- `none-overdue`: kunden har tre fakturaer. Én er ubetalt og to er betalt. Ingen har forfalt, og varselet vises ikke.
- `empty`: kunden har ikke fått noen faktura ennå. Skjermen viser hovedoverskriften og en melding som sier det. Den viser ingen liste eller tabell, ikke noe varsel og ingen knapp for å betale.

## Handlinger

- Kunden trykker på knappen for å betale en faktura. Før noe betales, blir kunden bedt om å bekrefte: skjermen stiller spørsmålet, som nevner fakturanummeret, forklarer hvor mye som trekkes og hvor det trekkes fra, og gir to svar, ett som avbryter og ett som betaler. Svaret som betaler, sier beløpet. Spørsmålet legger seg over siden, og kunden må svare før resten av siden kan brukes igjen. Skjermleseren skal lese opp spørsmålet som navnet på det som vises. Spørsmålet finnes ikke på skjermen før kunden har trykket på knappen.
- Avbryter kunden, forsvinner spørsmålet, og ingenting betales. Fakturaen har samme status som før, og tastaturfokus er tilbake på knappen kunden trykket på.
- Bekrefter kunden, betales fakturaen med `payInvoice`, og spørsmålet forsvinner.
- Går betalingen bra, står fakturaen som betalt i listen eller tabellen, og knappen for å betale den er borte. Tastaturfokus skal ikke bli borte sammen med knappen: det flyttes til fakturaen som ble betalt, eller til beskjeden om betalingen. De andre fakturaene står som før. Kunden får beskjed på skjermen om at betalingen er mottatt, med fakturanummeret. Gi også beskjed til skjermleseren, slik at teksten blir lest opp uten at kunden må lete etter den.
- Varselet følger med: har kunden betalt én av to forfalte fakturaer, sier det at én faktura har forfalt. Når ingen forfalte er igjen, er varselet borte.
- Går betalingen ikke, vises meldingen betalingen gir, og skjermleseren får beskjed på samme måte. Fakturaen har samme status som før, og knappen for å betale den står der fortsatt.

## Tekster

- Hovedoverskrift: «Dine fakturaer»
- Varselet når flere fakturaer har forfalt: «Du har [antall] forfalte fakturaer», altså «Du har 2 forfalte fakturaer»
- Varselet når én faktura har forfalt: «Du har 1 forfalt faktura»
- Under begge: «Betal så snart du kan, så slipper du gebyr for purring.»
- For hver faktura: fakturanummeret, beløpet og forfallsdatoen, slik dataene gir dem.
- Status: «Betalt» når `status` er `'paid'`, «Ubetalt» når den er `'unpaid'` og «Forfalt» når den er `'overdue'`. Statusen til en faktura står med akkurat ett av de tre ordene.
- Kolonneoverskriftene i en tabell: «Fakturanummer», «Beløp», «Forfallsdato» og «Status». I en liste kan fakturanummeret stå som «Faktura [fakturanummeret]», og de andre ordene kan stå foran verdiene.
- Knappen ved en faktura som ikke er betalt: «Betal faktura [fakturanummeret]», altså «Betal faktura 10467140»
- Spørsmålet: «Betale faktura [fakturanummeret]?», altså «Betale faktura 10467140?»
- Forklaringen til spørsmålet: «Vi trekker [beløpet] fra betalingskortet du har registrert hos oss.»
- Svarene: «Avbryt» og «Betal [beløpet]», altså «Betal 1 249,50 kr»
- Beskjed når betalingen er mottatt: «Takk! Vi har mottatt betalingen for faktura [fakturanummeret].»
- Melding når betalingen ikke går: den betalingen gir, som er «Noe gikk galt hos oss, og fakturaen er ikke betalt. Prøv igjen om litt.»
- Melding når kunden ikke har fått noen faktura: «Du har ikke fått noen fakturaer ennå.»

## Data

Modulen `data/faktura-liste.ts` har to funksjoner. Begge er asynkrone.

- `getInvoices(scenario)` gir fakturaene til kunden: `Invoice[]`, som er tom når kunden ingen har. Hver faktura har `number` (fakturanummeret), `amount` (beløpet, ferdig formatert, for eksempel `'1 249,50 kr'`), `dueDate` (forfallsdatoen, ferdig formatert, for eksempel `'15. november 2026'`) og `status`.
- `payInvoice(number, scenario)` betaler fakturaen med dette fakturanummeret og svarer `{ ok: true }` eller `{ ok: false; message: string }`. Funksjonen husker ikke betalingen: `getInvoices` svarer det samme etterpå, så skjermen holder selv rede på hvilke fakturaer kunden har betalt mens den er åpen.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/faktura-liste.vue`. Komponenter som bare hører til denne skjermen, legges i `components/faktura-liste/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/faktura-liste.ts`.

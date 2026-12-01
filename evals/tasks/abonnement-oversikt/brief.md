# Dine abonnementer

## Bakgrunn

Mange kunder hos Varde betaler for flere mobilabonnementer: sitt eget, og ofte ett til en ektefelle eller et barn. Når de logger inn på Min side, vil de først se at alt står bra til: hvilke abonnementer de har, hvor mye data hvert av dem har brukt denne måneden, og hva hvert av dem koster. Herfra går de videre til det abonnementet de vil gjøre noe med.

## Skjermen skal vise

- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.
- Hvert abonnement for seg, under en egen overskrift som er abonnementets navn, i den rekkefølgen dataene gir dem. Alt som hører til et abonnement, står samlet under overskriften til abonnementet, før overskriften til det neste:
  - mobilnummeret
  - hvor mye data som er brukt denne måneden, av det som er inkludert, som tekst
  - det samme forbruket som en linje som er fylt så langt som dataen er brukt. For den som bruker skjermleser, skal verdien til linjen leses opp som den samme teksten som står på skjermen, ikke som et tall eller en prosent.
  - prisen per måned
  - statusen, i ord
  - en lenke til siden for abonnementet

## Tilstander

- `default`: kunden har tre abonnementer. Ett er aktivt, ett er sperret og ett er under oppsigelse.
- `empty`: kunden har ingen abonnementer. Skjermen viser hovedoverskriften, en melding om at kunden ikke har noen abonnementer, og en lenke for å bestille et. Ingen annen overskrift og ingen slik linje vises.

## Handlinger

- Lenken under hvert abonnement går til `/abonnement/` fulgt av `id` for abonnementet, for eksempel `/abonnement/abo-1`.
- Lenken for å bestille går til `/bestill`.
- Sidene lenkene går til, finnes ikke ennå og skal ikke lages. Skjermen har ingen andre handlinger.

## Tekster

- Hovedoverskrift: «Dine abonnementer»
- Overskrift for hvert abonnement: navnet på abonnementet, slik dataene gir det.
- Mobilnummer: slik dataene gir det.
- Forbruk: «[brukt] GB av [inkludert] GB», altså «3,2 GB av 10 GB». Desimaltall skrives med komma, og hele tall uten desimaler: «12 GB av 20 GB».
- Pris: «[pris] kr/md.», med prisen i hele kroner, altså «349 kr/md.» for et abonnement til 349 kroner i måneden.
- Status: «Aktiv» når `status` er `'active'`, «Sperret» når den er `'blocked'` og «Under oppsigelse» når den er `'ending'`.
- Lenke under hvert abonnement: «Se detaljer for [navnet på abonnementet]», altså «Se detaljer for Varde 10 GB» for abonnementet som heter Varde 10 GB.
- Melding når kunden ikke har abonnementer: «Du har ingen abonnementer ennå.»
- Lenke når kunden ikke har abonnementer: «Bestill abonnement»

## Data

Modulen `data/abonnement-oversikt.ts` har én funksjon. Den er asynkron.

- `getSubscriptions(scenario)` gir abonnementene til kunden: `Subscription[]`, som er tom når kunden ingen har. Hvert abonnement har `id`, `name` (navnet), `number` (mobilnummeret, ferdig formatert), `usedGb` og `includedGb` (data brukt og inkludert denne måneden, som tall), `pricePerMonth` (hele kroner) og `status`.

Hvilken tilstand skjermen vises i, kommer fra `useScenario()`.

## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i `pages/abonnement-oversikt.vue`. Komponenter som bare hører til denne skjermen, legges i `components/abonnement-oversikt/`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i `data/abonnement-oversikt.ts`.

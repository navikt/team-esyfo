# AID – tiltakspakke 2: om tallene

[Åpne dashboardet for tiltakspakke 2](https://grafana.nav.cloud.nais.io/d/aid-tiltakspakke-2).

Tiltakspakke 2 skal gjøre det enklere å forberede dialogmøte 1
([epic #328](https://github.com/navikt/team-esyfo/issues/328)). Dashboardet
viser om tiltakene når fram i produksjon, og hvilket innhold arbeidsgivere og
sykmeldte bruker. Det viser registrerte hendelser, ikke unike personer, og ikke
effekten av pakken.

## Hva Grafana viser, og hva datafortellingen viser

Effekten skal måles i datafortellingen for tiltakspakke 2 i isyfo-analyse
([navikt/isyfo-analyse#89](https://github.com/navikt/isyfo-analyse/pull/89),
ikke flettet ennå). Den bygger på data fra fagsystemene og tildelingen i
Flaggskipet, og skal publiseres hver natt.
Grafana bruker hendelser fra nettleseren. Derfor ser Grafana det
datafortellingen ikke ser.

| Spørsmål | Hvor vi svarer |
| --- | --- |
| Blir første oppfølgingsplan oppdatert innen uke 9, med bekreftet samtale? | Datafortellingen |
| Ber flere ledere om dialogmøte, og når kaller Nav inn? | Datafortellingen |
| Ser tiltaksgruppen stegoversikten og dialogmøteinnholdet? | Grafana |
| Hvilke faner, seksjoner og lenker blir brukt? | Grafana |
| Kommer det inn møtebehov fra begge grupper etter lansering? | Grafana, som et levende signal |
| Virker målingene og leveransen etter utrulling? | Grafana |

Ikke bruk Grafana-tallene til å konkludere om effekt. Forskjeller mellom
tiltaksgruppen og kontrollgruppen i Grafana kan skyldes antall sykefravær,
gjentatte besøk eller tap av nettleserdata.

## Innhold

Dashboardet har fire seksjoner og viser bare produksjon. Tidsrom er det eneste
valget, og standard er siste sju dager.

| Seksjon | Innhold | Avgrensning |
| --- | --- | --- |
| Når tiltakene fram? | Visninger per flate, og trend per rullerende døgn | Tiltaksgruppen |
| «Meld behov» | Skjema vist, møtebehov sendt og trend for sendt | Tiltaksgruppen og kontrollgruppen |
| Stegoversikten i Dine sykmeldte | Valgte faner, klikkede lenker, og om kortet blir vist, lukket eller åpnet | Tiltaksgruppen |
| Dialogmøtesidene | Åpnede seksjoner, klikkede lenker og fordeling per flate | Tiltaksgruppen |

Horisontale stolper viser antall per kategori. Trendpunktene teller siste
24 timer ved hvert tidspunkt. Vinduene overlapper, så punktene kan ikke
summeres.

## Målingene

Hendelsene sendes fra nettleseren med Grafana Faro og leses fra Loki. Feltene
for tiltakspakke 2 har bare lukkede kategorier, uten identifikatorer, fritekst
eller helseopplysninger. Dashboardet leser ikke sideadresser eller sesjons-ID-er.

| Hendelse | App | Hendelser | Gruppe |
| --- | --- | --- | --- |
| `aid_stegoversikt` | Dine sykmeldte ([dinesykmeldte#842](https://github.com/navikt/dinesykmeldte/pull/842)) | `vist`, `vis`, `skjul`, `fane_valgt`, `lenke_klikket` | Med |
| `aid_dialogmote` | Dialogmøte ([dialogmote-frontend#2185](https://github.com/navikt/dialogmote-frontend/pull/2185)) | `vist` og `sendt` | Med |
| `aid_dialogmote` | Dialogmøte | `aapnet` og `lenke` | Ikke med |

Alle spørringer krever `schema_version=1`, `app_namespace=team-esyfo`,
`app_environment=prod-gcp` og riktig tiltakspakke.

## Slik leser du tallene

**Visninger er ikke personer.** Dialogmøtesidene registrerer én visning per
sidevisning når appen kjenner gruppen. Stegoversikten registrerer én visning
når kortet kommer inn i skjermbildet, også når kortet er lukket. Omlasting og
nye besøk teller på nytt. Visning betyr ikke at innholdet er lest.

**Stegoversikten har ingen kontrollgruppe.** Den vises bare for ledere med
minst én virksomhet i tiltaksgruppen. På oversikten over alle sykmeldte kan
lederen ha virksomheter i flere grupper. Kortet starter åpent på brede skjermer
og lukket på smale. «Lukket» og «Åpnet av brukeren» er klikk på knappen som
skjuler eller viser innholdet. Fanen «Hold kontakten» er valgt fra start og
teller bare når brukeren går tilbake til den.

**Dialogmøteinnholdet har ikke med gruppen.** Bare tiltaksgruppen får
seksjonene og lenkene, så tallene gjelder tiltaksgruppen. Faro slår sammen to
like hendelser rett etter hverandre. Samme seksjon åpnet to ganger på rad
teller derfor én gang.

**«Meld behov» vises for begge grupper.** Tiltaksgruppen får i tillegg en
introduksjon med hjelp utenom dialogmøtet og andre ledetekster i skjemaet.
«Sendt» registreres når skjemaet er sendt og lagret. Ikke del sendt på vist:
samme leder kan åpne skjemaet mange ganger. Datafortellingen måler møtebehov
per sykefravær.

**Utenfor forsøket og ukjent gruppe er ikke med.** `utenfor_scope` er
virksomheter som ikke er med i forsøket, for eksempel utenfor pilotområdet. `ukjent` betyr at oppslaget mot Flaggskipet
feilet eller tok for lang tid. Ingen av dem er kontrollgruppen. Dashboardet
viser bare tiltaksgruppen og kontrollgruppen. Bruk Explore i Grafana med
hendelsen `aid_dialogmote` hvis du trenger å undersøke de andre gruppene.

**Ingen registreringer er ikke null bruk.** Et tomt panel kan skyldes lite
trafikk, tap av nettleserdata, feil i målingen eller at pakken ikke er lansert.

## Hva dashboardet ikke viser

- Effekten av pakken. Den måles i datafortellingen.
- Informasjonen om dialogmøte 1 i oppfølgingsplanen
  ([syfo-oppfolgingsplan-frontend#1160](https://github.com/navikt/syfo-oppfolgingsplan-frontend/pull/1160)).
  Den har ingen måling.
- Hvem som kaller inn til møtet, om møtet blir holdt, eller hva som skjer i
  møtet.
- Sykefraværets lengde eller grad. Se avgrensningene på [Måling](./maaling).

## Historikk

Målingene finnes fra den første produksjonsutrullingen med instrumenteringen.
Tiltakene vises først når Flaggskipet slår på tiltakspakke 2
([flaggskipet#164](https://github.com/navikt/flaggskipet/pull/164)). Før det
finnes det ingen hendelser. Hendelser blir ikke etterregistrert.

Tiltakspakke 2 arver tildelingen fra tiltakspakke 1. Forsøket gjelder virksomheter i Troms og
Finnmark, fordelt på underenhet.

Tiltakspakke 1 ble avsluttet 25. november 2026, og målingene for pakke 1 er
fjernet fra appene. [Dashboardet for tiltakspakke 1](./dashboard) står igjen
som historikk.

## Verifisering og publisering

Kontroller hver hendelse mot ekte data etter lansering, og noter tidspunktet
for første registrering under «Historikk». En kategori uten registreringer er
ikke verifisert med reelle data. Det er ikke automatisk en feil. Ikke lag
syntetiske hendelser i produksjon.

Kilden er `docs/.vitepress/grafana/aid-tiltakspakke-2.ts`, og spørringene ligger
i `aid-tiltakspakke-2-queries.ts`. Kjør fra `docs/`:

```sh
pnpm aid-tiltakspakke-2-dashboard:export
pnpm grafana-dashboard:test
pnpm grafana-dashboard:smoke
```

`pnpm build` kontrollerer at `public/grafana/aid-tiltakspakke-2.json` er
oppdatert.

Ved første publisering: importer JSON-filen som nytt dashboard med UID
`aid-tiltakspakke-2` i mappen **Team Esyfo**. Ved senere endringer: eksporter
gjeldende dashboard for tilbakeføring før du oppdaterer det. Kontroller at
panelene viser produksjon og forventede kategorier, og sammenlign eksporten med
kildekoden.

# Runbook: browser

Browserdelen i Kontrollrommet skiller kildekodekonfigurasjon fra operative målinger. Per nå er bare Faro `kind=exception` live-verifisert for Team eSyfos Feiloversikt. [Browserkontrakten](../browserkontrakt) kommer fra [#206](https://github.com/navikt/team-esyfo/issues/206); page loads, sessions, sideidentitet og CWV p75 forblir `UKJENT` til den enkelte flaten har bestått rollout-gatene.

## 1. Bekreft identitet og dekning

1. Finn browserflaten i [runtimeinventaret](../runtimeinventar).
2. Bekreft `browserIdentity.serviceName` mot faktisk Faro-konfig i kildekoden og deployert revision.
3. Skill statusene:
   - SDK-konfigurert betyr bare at kildekoden forsøker å sende telemetry.
   - Browser tracing, sourcemaps, page identity og privacy-canary har egne bevis.
   - Ingen exceptions er ikke bevis på at SDK-en sender page loads eller CWV.

## 2. Triage et browser-unntak

1. Klikk tallet i **Nettleserfeil** i Kontrollrom. I **Nettleserfeil i produksjon** ser du hvilke feilgrupper som utgjør tallet. Velg **Les hendelser** på en rad for å se meldingene fra den gruppen i valgt tidsrom.
2. Velg **Åpne NAIS Issues** og deretter **Browser** for å sammenligne **forekomster** med **berørte økter**. Åpne feilgruppen og bruk stack eller kildefil når de finnes. Meldingen `Script error.` alene forteller ikke hvilket skript som feilet.
3. Ikke summer hendelser på tvers av flater med ulik eller ukjent samplingrate.
4. Omtal en exception som en **samplet hendelse**, ikke en session eller bruker.
5. Følg en trace til backend når hendelsen har en gyldig trace-ID.

For aktivitetskrav, dialogmøte, dinesykmeldte og oppfølgingsplan sender NAIS-klienten også `console.error` som nettleserunntak. Kall fra dekoratøren eller andre innlastede skript kan derfor vises under vertsappen. Oppfølgingsplan filtrerer to kjente meldinger om henting og fornyelse av sesjon. Lumi og meroppfølging har slått av konsollfangst. [NAIS-klientens håndtering av konsollfeil](https://github.com/nais/apm/blob/46a06db8d8f72da68cfc2ed4ed86fe433e64dc6a/src/console.ts) · [Oppfølgingsplanens filter](https://github.com/navikt/syfo-oppfolgingsplan-frontend/blob/6f5cb482e49b4bab4c97b36d9b001a7e0355acdc/src/instrumentation/browser.ts)

## 3. Privacy og sikker deling

- Ikke bruk rå URL eller fritekst som paneldimensjon; path-parametre og query-parametre kan inneholde persondata.
- Ikke sett user context, fødselsnummer, e-post eller NAV-identifikatorer i Faro.
- Ikke aktiver console capture eller session replay uten eksplisitt privacy-/sikkerhetsbeslutning.
- Del kun aggregert eller sanitert evidens. Skjermbilder må kontrolleres for URL-er og identifikatorer før de postes.

## 4. CWV og page-load-gapet

Når et CWV-/page-load-panel viser `No data` i NAIS sitt generiske dashboard:

1. Bekreft app- og env-identitet.
2. Kontrollrommets produksjonstall teller Faro-unntak. Page loads og ytelsesmålinger må undersøkes separat.
3. Verifiser event-/measurement-schema, miljølabel og faktisk sampling i den aktuelle flatens rollout.
4. Først etter en kontrollert test kan LCP/INP/CLS p75 vises per flate eller normalisert side. Ulike sample rates skal ikke summeres.

## Kontrollert test av runbooken

I dev eller med en eksisterende, ufarlig exception:

1. Bekreft at exceptionen vises på riktig browseridentitet.
2. Bekreft at sourcemap/deobfuscation ikke eksponerer payload eller identifikatorer.
3. Bekreft at lenken til NAIS Issues beholder valgt flate, miljø og tidsrom.
4. Kjør privacy-canary for rå URL, user context, console capture og session replay før en flate markeres dekket.

# Kontrollrom

[Åpne Team eSyfo – Kontrollrom](https://grafana.nav.cloud.nais.io/d/team-esyfo-kontrollrom)

Kontrollrommet viser teamets tjenester i produksjon. I **Oversikt** kan du klikke på tjenestenavnet for å åpne hele driftsbildet. Klikker du på et tall, kommer du direkte til hendelser, traces eller podder for tjenesten.

## Fra signal til hendelse

| I tjenesteraden | Dette åpnes i samme tidsrom |
|---|---|
| Serverloggfeil | **Siste serverfeil** for tjenesten. Les meldingen direkte i raden. Når appen oppgir hendelsestype, operasjon eller HTTP-status, står det ved siden av. **Åpne trace** følger en gyldig trace-ID fra raden. Listen viser de 50 nyeste treffene. |
| Nettleserfeil | **Nettleserfeil i produksjon** for tjenesten. Tabellen viser feilgruppe, JavaScript-type og antall. Velg **Les hendelser** for å lese meldingene i en gruppe. **Åpne NAIS Issues** viser blant annet berørte økter og tilgjengelige stacktraces. |
| Feilmarkerte kall | **Traces med feilmarkerte serverkall** i NAIS APM for tjenesten. |
| Omstarter | Podtabellen med observerte avslutningsårsaker, siste avslutning og exit-kode. Podnavnet åpner loggene for podden. |

Øverst i **Undersøk en tjeneste** åpner **Åpne NAIS APM** tjenestens side i produksjon. **Se alle traces** åpner Traces med samme tjeneste og tidsrom. Her finner du også klientkall og asynkrone operasjoner når tjenesten har sendt traces for dem.

**Siste serverfeil** henter meldingen fra `message`, `msg`, `err.message` eller `exception.message`. Vanlige tekstlogger vises som de er. Et kort JSON-objekt uten meldingsfelt vises med innrykk. Forhåndsvisningen viser inntil 400 tegn og seks tekstlinjer. Velg **Vis hele logghendelsen** for å folde ut resten av teksten og eventuelle tilleggsfelt rett i raden. JSON vises med innrykk. For svært store hendelser åpner **Åpne hele logghendelsen** den formaterte loggen i et eget panel.

Nettlesertabellen vises for tjenester med egne nettlesermålinger. Hver hendelse telles én gang. Kjente meldinger som `Failed to fetch` og `Script error.` har egne grupper. Øvrige hendelser grupperes etter JavaScript-type. For meroppfølging åpner **Nettleserfeil · ukjent miljø** en egen fordeling av hendelser som mangler miljømerking.

I tjenestefanen åpner **Les serverlogger** de 200 nyeste linjene på alle nivåer i samme tidsrom. Tekstlinjer beholder linjeskift, og JSON uten eget meldingsfelt vises med innrykk. Når du følger lenken til det egne loggpanelet, henter Grafana linjene med samme nanosekund, pod og container. Dersom flere linjer har alle tre verdiene felles, vises de sammen. Tjenestefanen har en lokal tjenestevelger. Her finnes også replikaer, HTTP-målinger for servere og teamets egne signaler for meldingsbehandling, jobber og avhengigheter. Tidsvelgeren gjelder begge fanene. Oversikten beholder alle forventede tjenester også når målinger mangler.

Tilstandstall for replikaer, køstørrelse og tid siden poll viser siste måling ved slutten av valgt tidsrom. Grafer viser utviklingen gjennom perioden; rater beregnes i løpende intervaller, ikke som periodetotaler. Jobbpanelet viser om feilstatus ble observert i perioden, ikke antall nye jobbfeil.

## Hva tallene betyr

| Signal | Tolkning |
|---|---|
| Feilmarkerte kall | Inngående SERVER-spans med OTel `STATUS_CODE_ERROR`. Ikke automatisk HTTP 5xx eller påvist brukerimpact. |
| Serverloggfeil | Serverlogglinjer med nivå `error`, `critical` eller `fatal` etter kildefiltrering. Flere linjer kan tilhøre samme forløp. |
| Nettleserfeil | Faro-unntak for en registrert nettleserflate i produksjon. Tallet gjelder hendelser i det valgte tidsrommet. |
| Omstarter | Estimert antall containeromstarter i valgt tidsrom. Gult er et undersøkelsessignal, ikke en nedetidsalarm. |
| Klare replikaer | Klare i forhold til ønskede replikaer. Et øyeblikksbilde, ikke målt tilgjengelighet. |
| HTTP-målinger | Om HTTP-måleserier finnes ved periodens slutt eller nylig er observert. Fravær kan skyldes lite trafikk eller manglende innsamling, ikke nødvendigvis en feil. |
| Texas · feilede tokenkall per identitetstilbyder | Tokenkall fra Texas som feilet med nettverksfeil eller timeout etter alle forsøk, eller med uleselig svar, per app og identitetstilbyder. Appen fikk HTTP 500. HTTP-feil fra identitetstilbyderen er ikke med. Samme utvalg som varselet `TexasUpstreamFailuresAcrossApps`. Se [runbooken](./runbooks/texas). |
| Texas · nye forsøk mot identitetstilbyder | INFO-loggen `retrying upstream request` fra Texas, per app. Gjelder alle identitetstilbydere. Et nytt forsøk er ikke en feil for appen, men mange samtidig er et tidlig tegn. |

**Ingen treff** i et loggpanel betyr at søket ikke returnerte kvalifiserende hendelser. Det beviser ikke at alle tjenester har komplett logging. Manglende Kubernetes-målinger er ukjent, ikke 0 % klare replikaer. En faktisk målt null med ønskede replikaer større enn null er derimot 0 %. Tjenester med ønsket antall null inngår ikke i prosentberegningen.

Datasource- og spørringsfeil skal vises som feil, aldri som frisk tjeneste. Det finnes ingen samlet grønn helsescore.

### Omstarter og utrulling

Vanlig oppretting, fjerning eller erstatning av podder ved deploy og skalering øker ikke containerens restart-teller. Derfor undertrykker vi ikke alle avvik rundt deploy. Korte fall i antall klare replikaer kan likevel være normale; se tidsserien og eventuell brukerimpact før du konkluderer.

Podtabellen viser omstarter og **avslutningsårsaker observert i målingene i valgt tidsrom**, også for podder som senere ble erstattet. Flere årsaker samles på én rad per pod, uten å summere restarttallet flere ganger. Årsakene er historiske observasjoner og gjelder ikke nødvendigvis siste avslutning eller alle omstarter i perioden. **Ikke registrert** betyr at en restartmåling finnes, men at ingen årsak ble funnet i perioden.

**Siste avslutning** og **Exit-kode** gjelder den siste registrerte avslutningen og hentes fra `kube_pod_container_status_last_terminated_timestamp` og `kube_pod_container_status_last_terminated_exitcode`. De finnes også historisk for erstattede podder. Ved flere eksportører velges serien med nyeste registrerte avslutning, ikke den høyeste historiske exit-koden. **Tidsrom** markerer om avslutningen er eldre enn valgt tidsrom. Manglende målinger forblir **Ukjent**; dette er fortsatt ikke en komplett hendelseslogg. **CPU og minne · NAIS Backend** åpner tjenestens Backend-fane i APM. Utvid **Runtime — process resources** og les **Container Resources**. Tallene viser gjennomsnittet for tjenestens containere. Bruk podnavnet og tidspunktet i podtabellen for å undersøke en bestemt omstart.

Podnavnet åpner serverloggene for akkurat den podden i valgt tidsrom. `k8s_pod_name` er strukturert metadata i produksjons-Loki og filtreres etter stream-selektoren, ikke som en indekslabel. Logger fra tidligere containeroppstarter i samme pod beholdes. En avslutning før tidsrommet krever et utvidet tidsvalg for å se de eldre loggene.

- `OOMKilled`: sammenhold minnebruk og minnegrense før tiltak.
- `Error`: åpne poddens logger rundt hendelsen; årsaken kan ikke leses av exit-status alene.
- Exit-kode `137` alene er ikke bevis for OOM; `143` alene forklarer ikke hvem som ba om terminering.
- Manglende årsak: ikke bevis på normal deploy.

Prometheus `increase()` estimerer tellerøkning. Tellere presenteres avrundet til heltall, men verdiene er fortsatt estimater, ikke en eksakt hendelseslogg. Se [HTTP-/runtime-runbook](./runbooks/http-runtime).

## Avgrensning og datagrunnlag

Produksjonsflåten genereres fra [runtimeinventaret](./runtimeinventar) og omfatter 25 operative GCP-appkomponenter. Av disse har 23 HTTP/SERVER-profil. `esyfovarsel` og `syfo-budstikka` er workers og skal ikke vurderes med HTTP-måledekning.

- HTTP-målinger: `traces_spanmetrics_calls_total` og `traces_spanmetrics_latency_bucket`, avgrenset til `service_namespace=team-esyfo`, `k8s_cluster_name=prod` og `span_kind=SPAN_KIND_SERVER`.
- Kubernetes: produksjon i `team-esyfo`, deduplisert per deployment eller pod/container. Manglende teller eller nevner syntetiseres ikke til en målt verdi.
- Serverloggen bruker samme kilde- og nivåfilter i telleren og hendelseslisten. Faro-strømmer, kjente hjelpecontainere og videresendte nettleserlogger merket `x_isFrontend=true` tas ut. Vanlige tekstlogger og serverhendelser uten containernavn beholdes.
- Nettlesertellingen bruker Faro `kind=exception`, registrert flate og bekreftet produksjonsmiljø. **Ingen treff** gjelder søket. **Mangler måling** gjelder en flate uten konfigurert telemetri i inventaret. **Ingen flate** gjelder tjenester uten registrert nettleserflate.

HTTP-måledata klassifiseres slik:

- **Nyere data:** aktuell SERVER-serie finnes. Det beviser måleserie, ikke trafikk.
- **Sett siste 30 min:** en serie ble sett i dette vinduet, men er ikke aktuell ved periodens slutt.
- **Ingen nyere data:** ingen serie siste 30 minutter for en HTTP-tjeneste. Dette kan også skyldes lite trafikk, og er ikke alene bevis for manglende instrumentering eller nedetid.
- **Bakgrunnstjeneste:** worker uten inbound SERVER-kontrakt.

SERVER-spans er ikke nødvendigvis unike HTTP-forespørsler. Blant annet kan Next-tjenester rapportere både `GET`, rutede spans og `RSC GET`. Tallene brukes til diagnostikk, ikke som sammenlignbar brukertrafikk eller vedtatt HTTP-SLI på tvers av apper. Feilspans kan finnes uten ERROR-logg, og en klient-timeout før forbindelse er etablert kan mangle i mottakerens innkommende spans.

Den avgrensede WARN-hendelsen `api_request_rejected` vises under **Registrerte API-avvisninger** i [Feiloversikt](./feildrilldown), ikke som et generelt signal for hele flåten. Flaggskipet logger blant annet eksplisitt avvist input og autentisering slik. Visningen gjenkjenner også én verifisert legacy-avvisning av systembrukertilgang i esyfo-narmesteleder. Ingen treff betyr bare at ingen samsvarende hendelser ble funnet; dette er ikke en telling av alle API-avvisninger i teamet.

### Tjenestens egne signaler

Dette er utvalgte, verifiserte diagnostiske signaler for valgt tjeneste, ikke en fullstendig oversikt over teamets køer og jobber:

- **syfo-oppfolgingsplan-backend:** tid siden Kafka-klientens siste `poll()` per pod, samlet committed lag for gruppen `syfo-oppfolgingsplan-backend-sykmeldingsperiode-v2` på `teamsykmelding.syfo-sendt-sykmelding`, og deserialiseringsfeil. Lag fra dupliserte eksportørserier summeres ikke. Deserialiseringssignalet skiller ennå ikke terminal forkasting fra retryforsøk.
- **syfo-budstikka:** største observerte partisjonslag på `team-esyfo.budstikka.v1`. Dette er ikke samlet lag, intern leveringskø eller antall varsler brukeren mangler.
- **esyfovarsel:** Kubernetes-feilstatus for den separate jobben `esyfovarsel-job`, som starter interne jobber via `POST /job/trigger`. Målingen gjelder jobbressursen, ikke alle arbeidsoppgavene i esyfovarsel.

Poll og Kafka-lag beviser ikke alene riktig behandling, ende-til-ende-leveranse eller brukerimpact. Jobbpanelet viser bare `kube_job_failed{condition="true"}` i valgt tidsrom; `false` og `unknown` er ikke feil. Et tomt resultat beviser ikke en vellykket eller punktlig kjøring.

Se [Kafka-kontraktene](./kafka-kontrakter), [pipelines og jobber](./runbooks/pipelines-og-jobber) og [deserialiseringsrunbook](./runbooks/oppfolgingsplan-deserialisering) for kontrakter og trygg videre undersøkelse.

For **dinesykmeldte-backend** avgrenser rutepanelene `GET /api/minesykmeldte` og `GET /api/virksomheter`. 2xx uten OTel-feilstatus telles som vellykkede svar. 4xx uten OTel-feilstatus vises separat og nøytralt; 5xx eller OTel-feilstatus er teknisk feilmarkert. Texas kan maskere tekniske introspeksjonsfeil som 401, så 4xx omtales ikke generelt som forventet. Se [dinesykmeldte-backend#729](https://github.com/navikt/dinesykmeldte-backend/issues/729).

For **syfomotebehov** vises også tilgjengelige replikaer (`available`), som krever at podden har vært klar lenge nok etter Kubernetes' regler. Det er ikke det samme som `ready` eller en selvstendig SLO. Se [egen runbook](./runbooks/syfomotebehov-tilgjengelighet).

## Begrensninger og videre arbeid

Prosjektstatus er dokumentert her, ikke i store tekstpaneler på driftsflaten:

- SLO-er og burn-rate er ikke etablert av dette dashboardet.
- Siste deploy-SHA og deploytid må undersøkes i NAIS Console/GitHub. Pod-alder brukes ikke som deploybevis.
- Pipelineutfall, terminal behandling og nulltrafikk krever eide kontrakter i [#212](https://github.com/navikt/team-esyfo/issues/212).
- Legacy-jobben mangler siste start, siste suksess og evaluering av forventede kjøringer.
- Dashboardet aktiverer ingen pager. Observasjon, uavhengig verifikasjon og eksplisitt beslutning følges i [#217](https://github.com/navikt/team-esyfo/issues/217).

## Vedlikehold og verifikasjon

Builder: `.vitepress/grafana/control-room.ts`. Inventarscope: `.vitepress/grafana/control-room-scope.ts`. Den genererte [Grafana-ressursen](/grafana/team-esyfo-kontrollrom.json) er publiseringsartefakten.

Kjør fra `docs/`:

```bash
pnpm control-room:test
pnpm control-room:export
pnpm control-room:check
node scripts/observability-query-smoke.ts
pnpm grafana-dashboard:smoke
pnpm build
```

Query-smoken kjører syntetiske hendelser i lokal Loki og måleserier gjennom Prometheus' `promtool`. Den dekker blant annet ekte null, manglende replikaer, skalering til null, jobbens tre condition-verdier og skillet mellom ERROR og WARN. Grafana-smoken importerer de eksakte artefaktene i samme Grafana-versjon som produksjon og sammenligner både lagret ressurs og UI-DTO. Begge krever lokal Docker; de skriver ikke produksjonsdata.

Rendring og lenker må også prøves i Grafana: hele flåten, en backend/frontend/worker, normal utrulling, reelle omstarter, manglende målinger og ett konkret feilforløp. Kontroller at tjenestelenken åpner riktig detaljvisning, at en worker ikke får tomme HTTP-grafer, og at ingen tjeneste får en annen tjenestes særpaneler. Lokalt tjenestevalg skal ikke endre produksjonsoversikten. Se [designprinsippene](./dashboard-design).

Ved publisering: eksporter live-dashboardet som rollback-kopi, importer artefakten med samme UID `team-esyfo-kontrollrom` i **Team Esyfo** (`K-1b-N_4k`), og eksporter på nytt for semantisk sammenligning. Ikke overskriv uavklarte live-endringer. Standard er én time og to minutters oppdatering. Lengre tidsvalg leser mer loggdata og kan ta lengre tid.

## Referanser

- [NAIS APMs RED-queryer og span-målinger](https://github.com/nais/grafana-apm-app/blob/0bade9b7cd886489955439a32f8c820a080a0b99/src/pages/buildServiceScene.ts#L119-L170)
- [Kubernetes: Pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Prometheus: increase](https://prometheus.io/docs/prometheus/latest/querying/functions/#increase)
- [kube-state-metrics: Job condition-målinger](https://github.com/kubernetes/kube-state-metrics/blob/v2.17.0/internal/store/job.go#L278-L299)

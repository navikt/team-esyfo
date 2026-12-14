# 🎯 AID-oppdraget – dulting for bedre sykefraværsoppfølging

**AID** (Arbeids- og inkluderingsdepartementet) har gitt team eSyfo i oppdrag å utforske **[dulting](/ordbok#dulting)** — små, ærlige dult basert på adferdspsykologi — for å øke etterlevelsen av regelverket i sykefraværsoppfølgingen. Målet er at flere arbeidsgivere følger opp [tilretteleggingsplikten](/ordbok#tilretteleggingsplikt) sin, og at flere sykmeldte bidrar gjennom [medvirkningsplikten](/ordbok#medvirkningsplikt).

Denne delen av wikien dokumenterer AID-oppdraget: hva vi prøver ut, hvorfor, og hvordan vi måler det.

## Oppdraget

Oppdraget kommer fra **IA-avtalen 2025–2028**, der partene vil tydeliggjøre arbeidsgivers tilretteleggingsplikt og arbeidstakers medvirknings- og aktivitetsplikt. Team eSyfo er tildelt ansvaret for å:

> «utvikle konkret informasjon og veiledning fra Nav til arbeidsgivere og arbeidstakere om rettigheter og plikter … inkludert å utforske «dulting» som verktøy for å øke etterlevelsen av regelverket.»

I 2026 fokuserer vi på konkret og tilgjengelig informasjon tidlig i forløpet, og på å teste ulike tiltak knyttet til [oppfølgingsplanen](/omrader/oppfolgingsplan/) og dialogmøte 1.

## Slik henger begrepene sammen

AID-arbeidet har tre nivåer. Det er verdt å holde dem fra hverandre:

- **Tiltakspakke** – en samling tiltak som lanseres og testes **sammen** (A/B mot en kontrollgruppe). Vi måler effekten av pakken som helhet, ikke hvert tiltak for seg.
- **Dulte-tiltak** – selve adferdsgrepene, definert av nudgelab. Dette er intensjonsnivået: hva vi vil oppnå og hvorfor. Se [Dulte-tiltak (nudgelab)](./dulte-tiltak).
- **Funksjonelle endringer** – det vi faktisk bygger, som realiserer ett eller flere dulte-tiltak. Se [Funksjonelle endringer](./endringer).

## Det vi tester nå: Tiltakspakke 1 (oppfølgingsplan)

Første pakke er rettet mot oppfølgingsplanen tidlig i sykefraværet. Den består av flere funksjonelle endringer som lanseres samtidig og A/B-testes.

Slik jobber vi:

- **Tiltakspakke 1 er satt i produksjon.** Flaggskipet og funksjonsbrytere styrer hvem som får de enkelte endringene. Lansering betyr ikke at alle brukere får tiltakene.
- **A/B-test mot kontrollgruppe**, randomisert på **underenhet** (arbeidsgiver).
- **Pilot i Troms og Finnmark.**

```mermaid
flowchart LR
    A[Arbeidsgivere i pilotområdet] --> B{Tilfeldig fordeling}
    B --> C[Kontrollgruppe<br/>dagens opplevelse]
    B --> D[Tiltaksgruppe<br/>får hele pakken]
    C --> E[Vi måler forskjellen]
    D --> E
```

Hvem som havner i hvilken gruppe styres av en egen tjeneste, Flaggskipet. Se [Funksjonelle endringer](./endringer#e12) og [verktøysiden for Flaggskipet](/verktoy/flaggskipet).

## Mål

Målene for oppdraget (tallfestingen er under arbeid):

**O1 – Redusert sykefravær ved bruk av dulting.** Delmål for oppfølgingsplan:

- 50 % av alle sykmeldte har fått vurdert behovet for en oppfølgingsplan innen uke 10 — målt gjennom flere eksperimenter rettet mot oppfølgingsplanen.
- Flere arbeidsgivere som får varsel om oppfølgingsplan i uke 4 sender faktisk planen — uten å vente på beskjed fra en veileder.

**O2 – Økt intern kompetanse i adferdspsykologi og dulting** i eSyfo og andre relevante team.

::: tip Måling
Hvordan vi måler effekten står på [Måling](./maaling). De gjeldende tertialmålene ligger på teamets prosjekttavle.
:::

## Spilleregler

Kort om hvordan vi jobber i AID:

- Fast ukessynk på tirsdager; tirsdag og onsdag er «dultedager».
- Jus og personvern inn **tidlig og løpende** — PVK og ROS er en integrert del av arbeidet, ikke noe vi tar til slutt.
- Vi setter bare i gang tiltak vi kan **måle**, og definerer forkastingskriterier på forhånd.
- Vi jobber i åpenhet: beslutninger dokumenteres, og oppgaver ligger i GitHub.

## Veien videre

Tiltakspakke 1 ble avsluttet 25. november 2026. Tiltakspakke 2 handler om å forberede dialogmøte 1, og arver gruppetildelingen fra tiltakspakke 1. Bruken i produksjon står på [Tiltakspakke 2: om tallene](./tiltakspakke-2-dashboard). Effekten skal måles i en egen datafortelling i isyfo-analyse.

## Undersider

- [Funksjonelle endringer](./endringer) — hva vi bygger i Tiltakspakke 1, og status.
- [Dulte-tiltak (nudgelab)](./dulte-tiltak) — adferdsgrepene som ligger til grunn.
- [Måling](./maaling) — eksperimentelt design og effektmål.
- [AID-dashboard: oppfølgingsplaner og påminnelser](./dashboard) — produksjonsdata om ferdigstilte planer, valg av evalueringspåminnelse og påminnelse før fireukersfristen i Dine sykmeldte. Gjelder tiltakspakke 1, som er avsluttet.
- [Tiltakspakke 2: om tallene](./tiltakspakke-2-dashboard) — bruk av stegoversikten, dialogmøteinnholdet og «Meld behov» i produksjon.

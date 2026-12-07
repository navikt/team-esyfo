# Oppfølgingsplan — flyt og personopplysninger

Denne siden viser i enkel form hvordan de digitale oppfølgingsplanene flyter, og hvilke
personopplysninger Nav behandler underveis. Siden er skrevet for jurister og fagfolk. Den
beskriver løsningen slik koden var i desember 2026, og vurderer ikke om behandlingen er lovlig.

Arbeidsgiver kan lage oppfølgingsplanen på to måter:

- **På nav.no:** Nærmeste leder skriver planen i Navs løsning.
- **I et lønns- og personalsystem ([LPS](/ordbok#lps)):** Arbeidsgiver skriver planen i et
  system fra en annen leverandør, og systemet sender planen til Nav.

Det som skjer inne i arbeidsgivers eget system, kontrollerer ikke Nav. Det gjelder også kopier
som arbeidsgiver eller arbeidstaker laster ned. Dette er ikke med her.

**Slik leser du skissene**

- Les ovenfra og ned. Tallene viser til tabellen under skissen.
- Blå boks: skjer hos Nav. Det gjelder også det leder og arbeidstaker gjør på nav.no.
- Grå, stiplet boks: opplysningene går ut av Nav. Boksen sier også «utenfor Nav».
- Gul rute: et valg arbeidsgiver gjør. Valgene er uavhengige av hverandre. Ved «nei» skjer ingenting mer i den grenen.

## Oppfølgingsplan på nav.no

```mermaid
flowchart TB
    accTitle: Oppfølgingsplan laget på nav.no
    accDescr: Nærmeste leder skriver planen, Nav legger til opplysninger fra registre, og lederen ferdigstiller. Arbeidstakeren får varsel. Virksomheten får alltid en melding i Altinn med navn og fødselsdato, og henter PDF-en fra Nav. Etterpå kan lederen velge å dele med Nav og med fastlegen. Er planen delt med Nav, ser arbeidstakeren den i Mine dokumenter.

    S1["<b>1</b> Nærmeste leder<br/>skriver planen på nav.no.<br/>Nav lagrer den"]
    S2["<b>2</b> Nav legger til<br/>navn og stilling<br/>fra registre"]
    S3["<b>3</b> Leder ferdigstiller.<br/>Arbeidstakeren får<br/>varsel og leser planen"]
    S4["<b>4</b> Alltid, utenfor Nav:<br/>melding i Altinn med<br/>navn og fødselsdato.<br/>Virksomheten henter<br/>PDF-en fra Nav"]
    E["Etterpå kan leder velge,<br/>hvert valg for seg"]
    Q5{"Dele med<br/>Nav?"}
    Q6{"Dele med<br/>fastlegen?"}
    S5["<b>5</b> Planen journalføres.<br/>Nav-veilederen<br/>kan lese den.<br/>Arbeidstakeren ser den<br/>i Mine dokumenter"]
    S6["<b>6</b> Utenfor Nav:<br/>fastlegen får<br/>planen som PDF"]
    S1 --> S2 --> S3 --> S4 --> E
    E --> Q5
    E --> Q6
    Q5 -->|ja| S5
    Q6 -->|ja| S6

    classDef nav fill:#e6f0ff,stroke:#0067c5,stroke-width:2px,color:#000
    classDef ute fill:#f1f1f1,stroke:#707070,stroke-dasharray:5 3,color:#000
    classDef valg fill:#fff8e1,stroke:#8a6d00,color:#000
    class S1,S2,S3,S5 nav
    class S4,S6 ute
    class Q5,Q6,E valg
```

| Steg | Hva skjer | Opplysninger om arbeidstakeren | Hvem får se dem |
|---|---|---|---|
| 1 | Nærmeste leder skriver planen. Bare den lederen arbeidsgiver har meldt inn til Nav, kan lage plan, og bare mens arbeidstakeren er sykmeldt. | Planens svar: vanlig arbeidsdag, oppgaver arbeidstakeren kan og ikke kan gjøre, tilrettelegging så langt og fremover, hvordan den følges opp, dato for evaluering, og om leder har snakket med arbeidstakeren om planen. Svarene er fritekst og kan inneholde helseopplysninger. | Nærmeste leder |
| 2 | Oppfølgingsplanen henter opplysningene den trenger fra offentlige registre og fra Navs egne systemer. | Navn (Folkeregisteret), stilling og stillingsprosent (Aa-registeret), hvem som er nærmeste leder (meldt inn av arbeidsgiver), sykmeldingsperioder (Navs sykmeldinger). Sykmeldingsperiodene brukes til tilgang, påminnelser og skjuling. De står ikke i planen. | Planen viser navn, fødselsnummer, virksomhet, stilling, stillingsprosent og lederens navn. |
| 3 – alltid | Lederen velger «Ferdigstill og del med den ansatte». Arbeidstakeren får varsel på Min side og kan lese planen og laste den ned som PDF. Arbeidstakeren ser planen først når den er ferdigstilt. Løsningen har ingen godkjenning eller kommentar fra arbeidstakeren. | Hele planen | Arbeidstakeren og nærmeste leder |
| 4 – alltid | Virksomheten kan hente planen som PDF via innboksen i [Altinn](/ordbok#altinn). Dette gjelder alle ferdige planer, og lederen kan ikke velge det bort. PDF-en ligger hos Nav. Altinn viser en lenke til den. | Hele planen med navn, fødselsnummer, virksomhet, stilling, stillingsprosent og lederens navn. Innboksen i Altinn viser arbeidstakerens navn og fødselsdato i tittelen. | Personer i virksomheten med Altinn-tilgang til oppfølgingsplaner, og virksomhetens LPS hvis systemet har samme tilgang. |
| 5 – valg | Etter at planen er ferdig, kan lederen dele den med Nav. Planen journalføres i Navs arkiv på arbeidstakeren. | Samme PDF som i steg 4 | Nav-veiledere med tilgang til arbeidstakeren, i veilederens arbeidsflate ([Modia](/ordbok#modia)). Arbeidstakeren kan lese planen i «Mine dokumenter» på nav.no. |
| 6 – valg | Etter at planen er ferdig, kan lederen dele den med fastlegen. Planen sendes som PDF gjennom Norsk helsenett. Den journalføres ikke i Navs arkiv. Har arbeidstakeren ingen fastlege, kan planen ikke sendes. Løsningen sender til fastlegen, som ikke nødvendigvis er den som sykmeldte arbeidstakeren. | Samme PDF som i steg 4 | Arbeidstakerens fastlege |

**Andre hendelser**

- **Påminnelser:** Lederen får påminnelse om å lage plan, basert på sykmeldingen. Lederen kan
  også få påminnelse tre dager før evalueringsdatoen.
- **Plan ikke aktuell nå:** Lederen kan melde at plan ikke er aktuell
  (arbeidsmiljøloven § 4-6: «åpenbart unødvendig»). Arbeidstakeren og Nav-veilederen ser denne
  meldingen.
- **Ny plan:** Lederen kan lage en ny plan senere. Den nyeste planen gjelder, og de tidligere
  planene blir liggende.
- **Flere arbeidsforhold:** Hver virksomhet lager sin egen plan.

## Oppfølgingsplan fra lønns- og personalsystem (LPS)

```mermaid
flowchart TB
    accTitle: Oppfølgingsplan sendt fra lønns- og personalsystem
    accDescr: Arbeidsgivers system sender inn planen med arbeidsgivers valg. Nav sjekker og lagrer alltid hele planen. Hvis arbeidsgiver har valgt det, journalføres planen, arbeidstakeren ser den i Mine dokumenter, og Nav-veilederen kan få en oppgave, og fastlegen får planen som PDF.

    S1["<b>1</b> Utenfor Nav: arbeidsgiver<br/>skriver planen i sitt LPS,<br/>velger mottakere og sender inn"]
    S2["<b>2</b> Nav sjekker person,<br/>arbeidsforhold og sykmelding.<br/>Lagrer alltid hele planen"]
    Q3{"Valgt: send<br/>til Nav?"}
    Q5{"Valgt: send<br/>til fastlegen?"}
    S3["<b>3</b> Planen journalføres.<br/>Nav-veilederen<br/>kan lese den.<br/>Arbeidstakeren ser den<br/>i Mine dokumenter"]
    Q4{"Ber arbeidsgiver<br/>om hjelp?"}
    S4["<b>4</b> Nav-veilederen<br/>får en oppgave"]
    S5["<b>5</b> Utenfor Nav:<br/>fastlegen får<br/>planen som PDF"]
    S1 --> S2
    S2 --> Q3
    S2 --> Q5
    Q3 -->|ja| S3 --> Q4
    Q4 -->|ja| S4
    Q5 -->|ja| S5

    classDef nav fill:#e6f0ff,stroke:#0067c5,stroke-width:2px,color:#000
    classDef ute fill:#f1f1f1,stroke:#707070,stroke-dasharray:5 3,color:#000
    classDef valg fill:#fff8e1,stroke:#8a6d00,color:#000
    class S2,S3,S4 nav
    class S1,S5 ute
    class Q3,Q4,Q5 valg
```

| Steg | Hva skjer | Opplysninger om arbeidstakeren | Hvem får se dem |
|---|---|---|---|
| 1 | Arbeidsgivers LPS sender inn den ferdige planen til Nav. Arbeidsgiver har allerede valgt om planen skal til Nav, til fastlegen, begge eller ingen av dem. | Fødselsnummer og planens svar (samme temaer som på nav.no), behov for hjelp fra Nav, melding til fastlegen, tilleggsopplysninger, om arbeidstakeren har bidratt til planen (og hvorfor ikke), kontaktperson hos arbeidsgiver og navnet på LPS-et. Svarene er fritekst og kan inneholde helseopplysninger. | – |
| 2 – alltid | Nav sjekker at personen finnes (Folkeregisteret), at arbeidsforholdet er aktivt (Aa-registeret) og at arbeidstakeren har sendt sykmelding til virksomheten. Stemmer det, lagrer Nav hele planen og en PDF. Det gjelder også når planen verken skal til Nav eller til fastlegen. Stemmer det ikke, avvises planen. | Hele planen | Ingen i Navs fagsystemer, hvis planen ikke er sendt til Nav |
| 3 – valg | Arbeidsgiver har valgt å sende planen til Nav. Planen journalføres i Navs arkiv på arbeidstakeren. | PDF med hele planen | Nav-veiledere med tilgang til arbeidstakeren, i Modia. Arbeidstakeren kan lese planen i «Mine dokumenter» på nav.no. |
| 4 – valg | Arbeidsgiver ber også om hjelp fra Nav. Nav-veilederen får en oppgave. Dette krever at planen er sendt til Nav. | Oppgaven har bare fødselsnummer, virksomhet og en henvisning til planen. | Nav-veiledere med tilgang til arbeidstakeren |
| 5 – valg | Arbeidsgiver har valgt å sende planen til fastlegen. Planen sendes som PDF gjennom Norsk helsenett. Den journalføres ikke i Navs arkiv. | PDF med hele planen | Arbeidstakerens fastlege |

Arbeidsgivers LPS kan spørre Nav om planen er sendt til Nav og til fastlegen.
Arbeidstakeren får ikke varsel fra Nav og ser ikke LPS-planen i oppfølgingsplanen på nav.no.
Er planen sendt til Nav, kan arbeidstakeren lese den i «Mine dokumenter» på nav.no.
Nav får bare arbeidsgivers opplysning om at arbeidstakeren har bidratt.

## Hvor opplysningene lagres, og hvor lenge

| Hvor | Hva | Hvem har tilgang | Hvor lenge |
|---|---|---|---|
| Plan under arbeid (nav.no) | Planens svar før planen er ferdig | Nærmeste leder | Slettes fire måneder etter siste endring. |
| Ferdige planer (nav.no) | Hele planen | Arbeidstakeren og nærmeste leder. Nav-veiledere ser planer som er delt med Nav. | Skjules for arbeidstakeren og lederen seks måneder etter siste sykmeldingsdag. Slettes ikke. Nav-veiledere ser fortsatt planer som er delt med Nav. |
| PDF for virksomheten (hos Nav) | PDF av ferdige planer fra nav.no | Virksomheten via Altinn og virksomhetens LPS | PDF-en slettes fire måneder etter at den ble lagret. Virksomheten kan ha lagret sin egen kopi. |
| Innboksen i Altinn (utenfor Nav) | Melding med arbeidstakerens navn og fødselsdato, og lenke til PDF-en | Virksomheten | Ikke avklart. Meldingen blir liggende etter at PDF-en er slettet. |
| Mottaket for LPS-planer | Hele planen og PDF, også planer som ikke er sendt videre. Planer fra en eldre innsendingskanal ligger også her. | Nav-veiledere ser bare planer som er sendt til Nav. | Ingen sletting funnet. |
| Navs arkiv | Planer som er delt med eller sendt til Nav | Nav-veiledere. Arbeidstakeren i «Mine dokumenter» på nav.no. | Etter Navs regler for arkiv. Ikke avklart her. |
| Oppgaver til Nav-veileder | Fødselsnummer, virksomhet og henvisning til LPS-planen | Nav-veiledere | Ingen sletting funnet. |
| Meldingstjenesten til leger (hos Nav) | PDF og fødselsnummer for planer sendt til fastlegen | Ingen i Navs fagsystemer | Ingen sletting funnet. |
| Fastlegens journal (utenfor Nav) | PDF av planen | Fastlegen | Etter helsetjenestens regler. |

## Det denne siden ikke svarer på

- hvem som er behandlingsansvarlig i hvert steg
- hvilket formål hver behandling har
- om det finnes en personvernkonsekvensvurdering (DPIA)
- hvor lenge innboksen i Altinn og Navs arkiv beholder planen

## Ord og uttrykk

- **Nærmeste leder:** lederen arbeidsgiver har meldt inn til Nav. Bare denne lederen kan lage planen på nav.no.
- **Lønns- og personalsystem ([LPS](/ordbok#lps)):** arbeidsgivers eget HR-system, laget av en annen leverandør.
- **Journalføre:** registrere et dokument i Navs arkiv på en person. Se [journalpost](/ordbok#journalpost).
- **[Modia](/ordbok#modia):** arbeidsflaten Nav-veiledere bruker.
- **[Altinn](/ordbok#altinn):** felles innboks og tilgangsstyring for virksomheter, driftet av Digdir.
- **Norsk helsenett:** sikker kanal mellom Nav og helsetjenesten.
- **Tilgangskontroll:** Nav sjekker at veilederen har tilgang til akkurat denne personen før planen vises.

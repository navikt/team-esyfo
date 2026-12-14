// Tiltakspakke 2 (dialogmøte 1) sends two Faro event contracts to Loki.
// Faro/Alloy prefixes custom attributes with event_data_. Parse only the
// closed fields used here, never page URLs or session IDs.

export const TP2_DIALOGMOTE_FLATER = [
	"oversikt_arbeidsgiver",
	"oversikt_sykmeldt",
	"meld_behov_arbeidsgiver",
] as const;
export const TP2_DIALOGMOTE_ELEMENTER = [
	"forberede",
	"hvem_med",
	"bidrag",
	"etter_mote",
	"unntak",
	"hjelp_utenom_mote",
	"idebanken",
	"hjelpemiddelsentral",
	"kontakt_nav",
] as const;
export const TP2_STEGOVERSIKT_FANER = [
	"hold_kontakten",
	"oppfolgingsplan",
	"dialogmote_1",
] as const;
export const TP2_STEGOVERSIKT_LENKER = [
	"tilrettelegging",
	"samtalestotte",
	"oppfolgingsplan",
	"slik_dialogmote_1",
	"om_dialogmote",
	"videre_oppfolging",
	"kontakt_nav",
] as const;

const oneOf = (values: readonly string[]) => values.join("|");

const commonFilters = (eventName: string) => `| __error__=""
| app_namespace="team-esyfo"
| app_environment="\${env:text}"
| event_name="${eventName}"
| event_domain="aid"
| event_data_schema_version="1"`;

// Page views and the saved «Meld behov» carry the Flaggskipet group.
const dialogmoteVisningPipeline = `{service_name="dialogmote-frontend", kind="event"}
| logfmt app_namespace, app_environment, event_name, event_domain, event_data_schema_version, event_data_tiltakspakke, event_data_hendelse, event_data_flate, event_data_gruppe, event_data_variant
${commonFilters("aid_dialogmote")}
| event_data_tiltakspakke="DIALOGMOTE_TILTAKSPAKKE_2"
| event_data_hendelse=~"vist|sendt"
| event_data_flate=~"${oneOf(TP2_DIALOGMOTE_FLATER)}"
| event_data_gruppe=~"tiltak|kontroll|utenfor_scope|ukjent"
| event_data_variant=~"tiltak|standard"
| label_format hendelse=event_data_hendelse, flate=event_data_flate, gruppe=event_data_gruppe
| keep hendelse, flate, gruppe`;

// Opened sections and links carry no group. Only the tiltak group sees them.
const dialogmoteInnholdPipeline = `{service_name="dialogmote-frontend", kind="event"}
| logfmt app_namespace, app_environment, event_name, event_domain, event_data_schema_version, event_data_tiltakspakke, event_data_hendelse, event_data_flate, event_data_element
${commonFilters("aid_dialogmote")}
| event_data_tiltakspakke="DIALOGMOTE_TILTAKSPAKKE_2"
| event_data_hendelse=~"aapnet|lenke"
| event_data_flate=~"${oneOf(TP2_DIALOGMOTE_FLATER)}"
| event_data_element=~"${oneOf(TP2_DIALOGMOTE_ELEMENTER)}"
| label_format hendelse=event_data_hendelse, flate=event_data_flate, element=event_data_element
| keep hendelse, flate, element`;

// Dine sykmeldte only renders the step overview for leaders with a tiltak
// company. "blandet" is a leader overview with companies in several groups.
const stegoversiktPipeline = `{service_name="dinesykmeldte", kind="event"}
| logfmt app_namespace, app_environment, event_name, event_domain, event_data_schema_version, event_data_tiltakspakke, event_data_flate, event_data_gruppe, event_data_hendelse, event_data_fane, event_data_lenke
${commonFilters("aid_stegoversikt")}
| event_data_tiltakspakke="2"
| event_data_flate="stegoversikt"
| event_data_gruppe=~"tiltak|kontroll|utenfor_scope|blandet|ukjent"
| event_data_hendelse=~"vist|skjul|vis|fane_valgt|lenke_klikket"
| label_format hendelse=event_data_hendelse, flate=event_data_flate, fane=event_data_fane, lenke=event_data_lenke
| keep hendelse, flate, fane, lenke`;

const count = (
	pipeline: string,
	filter: string,
	groupBy: string,
	range = "$__auto",
) =>
	`sum by (${groupBy}) (count_over_time(${pipeline}\n${filter}\n[${range}]))`;

const reach = (range?: string) =>
	`${count(dialogmoteVisningPipeline, '| hendelse="vist" | gruppe="tiltak"', "flate", range)}\nor\n${count(stegoversiktPipeline, '| hendelse="vist"', "flate", range)}`;

export const tp2ReachQuery = reach();
export const tp2ReachTrendQuery = reach("1d");

const meldBehov = (hendelse: "vist" | "sendt", range?: string) =>
	count(
		dialogmoteVisningPipeline,
		`| flate="meld_behov_arbeidsgiver" | hendelse="${hendelse}" | gruppe=~"tiltak|kontroll"`,
		"gruppe",
		range,
	);

export const tp2MeldBehovViewsQuery = meldBehov("vist");
export const tp2MeldBehovSentQuery = meldBehov("sendt");
export const tp2MeldBehovSentTrendQuery = meldBehov("sendt", "1d");

export const tp2StegoversiktTabsQuery = count(
	stegoversiktPipeline,
	`| hendelse="fane_valgt" | fane=~"${oneOf(TP2_STEGOVERSIKT_FANER)}"`,
	"fane",
);
export const tp2StegoversiktLinksQuery = count(
	stegoversiktPipeline,
	`| hendelse="lenke_klikket" | lenke=~"${oneOf(TP2_STEGOVERSIKT_LENKER)}"`,
	"lenke",
);
export const tp2StegoversiktVisibilityQuery = count(
	stegoversiktPipeline,
	'| hendelse=~"vist|skjul|vis"',
	"hendelse",
);

export const tp2DialogmoteOpenedQuery = count(
	dialogmoteInnholdPipeline,
	'| hendelse="aapnet"',
	"element",
);
export const tp2DialogmoteLinksQuery = count(
	dialogmoteInnholdPipeline,
	'| hendelse="lenke"',
	"element",
);
export const tp2DialogmoteContentDetailsQuery = count(
	dialogmoteInnholdPipeline,
	"",
	"flate, hendelse, element",
);

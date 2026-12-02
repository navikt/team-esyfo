import { hiddenLogVariable, nativeLogPanel } from "./control-room-logs.ts";
import {
	dataLink,
	GRAFANA_VERSION,
	grafanaVariable,
	PROD_TEMPO_DATASOURCE_UID,
} from "./dashboard-kit.ts";
import {
	lokiQuery,
	queryGroup,
	runtimeTraceLabels,
	runtimeTraceParser,
	traceDataLink,
} from "./error-drilldown.ts";
import {
	eventLocator,
	eventWindowLabels,
	serviceErrors,
	singleEventQuery,
} from "./runtime-event-log.ts";
import { lokiExploreDataLink } from "./runtime-links.ts";
import { logMessageParser, readMessage } from "./runtime-logql.ts";

export { serviceEventLogLink } from "./runtime-event-log.ts";

const rowField = (name: string) => grafanaVariable(`__data.fields["${name}"]`);
// Translations of the frontend's closed RuntimeErrorEvent catalog. Other producers
// retain their validated event/exception name from the shared error drilldown.
const planEventTitles = {
	oppfolgingsplan_arbeidsgiver_aktiv_plan_fetch_failed:
		"Kunne ikke hente arbeidsgiverens aktive plan",
	oppfolgingsplan_arbeidsgiver_oversikt_fetch_failed:
		"Kunne ikke hente arbeidsgiverens planoversikt",
	oppfolgingsplan_arbeidsgiver_tidligere_plan_fetch_failed:
		"Kunne ikke hente arbeidsgiverens tidligere plan",
	oppfolgingsplan_arbeidsgiver_utkast_fetch_failed:
		"Kunne ikke hente arbeidsgiverens utkast",
	oppfolgingsplan_arbeidsgiver_pdf_fetch_failed:
		"Kunne ikke hente PDF for arbeidsgiveren",
	oppfolgingsplan_sykmeldt_ferdigstilt_plan_fetch_failed:
		"Kunne ikke hente den sykmeldtes ferdigstilte plan",
	oppfolgingsplan_sykmeldt_oversikt_fetch_failed:
		"Kunne ikke hente den sykmeldtes planoversikt",
	oppfolgingsplan_sykmeldt_pdf_fetch_failed:
		"Kunne ikke hente PDF for den sykmeldte",
	oppfolgingsplan_del_med_lege_failed: "Kunne ikke dele planen med legen",
	oppfolgingsplan_del_med_nav_veileder_failed:
		"Kunne ikke dele planen med Nav-veilederen",
	oppfolgingsplan_ferdigstilling_failed: "Kunne ikke ferdigstille planen",
	oppfolgingsplan_unntaksvurdering_submit_failed:
		"Kunne ikke sende inn unntaksvurderingen",
	oppfolgingsplan_utkast_save_failed: "Kunne ikke lagre utkastet",
	oppfolgingsplan_utkast_fra_aktiv_plan_failed:
		"Kunne ikke opprette utkast fra den aktive planen",
	oppfolgingsplan_utkast_delete_failed: "Kunne ikke slette utkastet",
	tiltakspakkevurdering_fetch_failed:
		"Kunne ikke hente tiltakspakkevurderingen",
};
const translatedTitle = Object.entries(planEventTitles)
	.map(
		([name, title], index) =>
			`{{ ${index === 0 ? "if" : "else if"} eq .safe_event_type "${name}" }}${title}`,
	)
	.join("")
	.concat('{{ else }}{{ .error_type_display | replace "_" " " }}{{ end }}');

const eventTitle = `{{ if ne .error_type_display "Ikke oppgitt av appen" }}{{ if eq .service_name "syfo-oppfolgingsplan-frontend" }}${translatedTitle}{{ else }}{{ .error_type_display | replace "_" " " }}{{ end }}{{ end }}`;
const messageCellStyle = JSON.stringify({
	whiteSpace: "pre-wrap",
	overflowWrap: "anywhere",
});
const eventContext = [
	'{{ if ne (lower .detected_level) "error" }} · {{ upper .detected_level }}{{ end }}',
	"{{ if .safe_upstream }} · {{ .safe_upstream }}{{ end }}",
	"{{ if .safe_upstream_status }} · HTTP {{ .safe_upstream_status }}{{ end }}",
	"{{ if and .event_exception (ne .event_exception .error_type_display) }} · {{ .event_exception }}{{ end }}",
	'{{ if ne .error_code_display "—" }} · {{ .error_code_display }}{{ end }}',
	'{{ if and (ne .operation_display "—") (ne .operation_display (trimSuffix "_failed" .error_type_display)) }} · {{ .operation_display }}{{ end }}',
	'{{ if and (ne .event_container "-") (ne .event_container .service_name) }} · Container {{ .event_container }}{{ end }}',
].join("");

// Reserve the native log viewer for large or highly structured lines before
// building any markup. The punctuation limit also bounds browser nesting.
const largeOriginal =
	'{{ if or (gt (len (__line__)) 8192) (and (or (hasPrefix "{" (trim (__line__))) (hasPrefix "[" (trim (__line__)))) (gt (count "[{},]|\\\\[|\\\\]" (__line__)) 256)) }}Åpne hele logghendelsen{{ end }}';
const extraFields = [
	"{{ if and (not .original_action) (or .log_message .log_msg .nested_error .nested_exception) }}",
	"{{ $body := fromJson (__line__) }}",
	'{{ if or (gt (len $body) 1) (and .nested_error (gt (len (index $body "err")) 1)) (and .nested_exception (gt (len (index $body "exception")) 1)) }}1{{ end }}',
	"{{ end }}",
].join("");

// Format JSON lexically so key order, large integer literals, duplicate keys
// and escapes in quoted strings survive. The separator is forbidden in JSON
// source, including strings. Only punctuation outside a quoted string can
// produce markup. All source text is escaped before inserting our fixed tags.
const jsonString = String.raw`"([^"\\]|\\.)*"`;
const marker = "\u001e";
const structuralTokens = `(${jsonString})|([{}\\[\\],:])`;
const jsonLayout: Record<string, string> = {
	"{": '{<span style="display:block;padding-left:1em">',
	"[": '[<span style="display:block;padding-left:1em">',
	"}": "</span>}",
	"]": "</span>]",
	",": ",<br>",
	":": ": ",
};
const formatBody = [
	// Keep the generated HTML on one source line so blank lines cannot escape
	// its Markdown raw-HTML block and activate Markdown links or images.
	'{{ define "text" }}',
	'{{ html . | replace "\\r\\n" "<br>" | replace "\\n" "<br>" | replace "\\r" "<br>" }}',
	"{{ end }}",
	'{{ define "body" }}',
	"{{ $source := trim . }}",
	'{{ if and (or (hasPrefix "{" $source) (hasPrefix "[" $source)) (ne (fromJson $source) nil) }}',
	`{{ $compact := regexReplaceAll ${JSON.stringify(`(${jsonString})|[ \\t\\n\\r]+`)} $source "$1" }}`,
	`{{ $tokens := regexReplaceAll ${JSON.stringify(structuralTokens)} $compact ${JSON.stringify("$1" + marker + "$3" + marker)} }}`,
	"{{ html $tokens",
	...Object.entries(jsonLayout).map(
		([token, markup]) =>
			` | replace ${JSON.stringify(marker + token + marker)} ${JSON.stringify(markup)}`,
	),
	` | replace ${JSON.stringify(marker)} "" }}`,
	"{{ else }}",
	'{{ template "text" . }}',
	"{{ end }}{{ end }}",
].join("");
const logCell = [
	formatBody,
	"{{ $message := or .log_message .log_msg .nested_error .nested_exception (__line__) }}",
	'{{ $short := printf "%.400s" $message }}',
	'{{ $preview := regexReplaceAll "(?s)^(([^\\n]*\\n){5}[^\\n]*)\\n.*$" $short "${1}" }}',
	"{{ $truncated := ne $preview $message }}",
	'<div><div>{{ if .original_action }}{{ template "text" $preview }}{{ else }}{{ template "body" $preview }}{{ end }}{{ if $truncated }}…{{ end }}</div>',
	"{{ if and (not .original_action) (or .event_has_details $truncated) }}",
	'<details><summary>Vis hele logghendelsen</summary><div style="font-family:monospace">{{ template "body" (__line__) }}</div></details>',
	"{{ end }}</div>",
].join("");

export const serviceErrorEventsQuery = `${serviceErrors(grafanaVariable("service:doublequote"))}
${eventLocator}
${runtimeTraceParser}
${runtimeTraceLabels}
| label_format event_exception=\`{{ or .safe_top_exception_type .safe_nested_exception_type .safe_top_error_type .safe_nested_error_type .safe_top_err_type .safe_nested_err_type .safe_runtime_error_type }}\`
| label_format event_summary=\`${eventTitle}${eventContext}\`, safe_trace_id=\`{{ if ne .safe_trace_id "00000000000000000000000000000000" }}{{ .safe_trace_id }}{{ end }}\`
| label_format event_summary=\`{{ trimPrefix " · " .event_summary }}\`
${eventWindowLabels}
${logMessageParser}
| label_format trace_action=\`{{ if .safe_trace_id }}Åpne trace{{ end }}\`, original_action=\`${largeOriginal}\`
| label_format event_has_details=\`${extraFields}\`, message_style=\`${messageCellStyle}\`
| line_format \`${logCell}\`
| drop __error__, __error_details__
| keep service_name, event_summary, event_nanos, event_from, event_to, event_pod, event_container, safe_trace_id, trace_action, original_action, message_style
| drop event_summary="", original_action="", trace_action=""`;

export const serviceRawEventLink = () =>
	`/d/team-esyfo-kontrollrom?orgId=1&dtab=Unders%C3%B8k-en-tjeneste&viewPanel=panel-45&var-service=${rowField("service_name")}&var-raw_event_nanos=${rowField("event_nanos")}&var-raw_event_pod=${rowField("event_pod")}&var-raw_event_container=${rowField("event_container")}&from=${rowField("event_from")}&to=${rowField("event_to")}`;

export const serviceRawEventVariables = () =>
	["raw_event_nanos", "raw_event_pod", "raw_event_container"].map(
		hiddenLogVariable,
	);

// Every URL value is an equality operand. A missing locator cannot match even
// if the native panel is opened without going through its conditional row.
const variable = (name: string) => grafanaVariable(`${name}:doublequote`);
export const serviceRawEventQuery = singleEventQuery(
	variable("service"),
	variable("raw_event_nanos"),
	variable("raw_event_pod"),
	variable("raw_event_container"),
);

export const serviceRawEventPanel = () =>
	nativeLogPanel(
		45,
		"Original logghendelse",
		"Logglinjer fra valgt tjeneste, pod, container og nanosekund. JSON vises med innrykk. Tekstlogger beholder linjeskiftene.",
		lokiQuery("Original logghendelse", serviceRawEventQuery, "range"),
	);

const detailLinkFields = [
	"service_name",
	"event_nanos",
	"event_from",
	"event_to",
	"event_pod",
	"event_container",
	"safe_trace_id",
	"message_style",
];
const column = (field: string, displayName: string, width?: number) => ({
	matcher: { id: "byName", options: field },
	properties: [
		{ id: "displayName", value: displayName },
		...(width ? [{ id: "custom.width", value: width }] : []),
	],
});

export const serviceErrorEventsPanel = () => {
	const query = lokiQuery("Serverhendelser", serviceErrorEventsQuery, "range");
	Object.assign(query.spec.query.spec, { maxLines: 50 });
	return {
		kind: "Panel",
		spec: {
			id: 44,
			title: "Siste serverfeil",
			description:
				"De 50 nyeste serverfeilene for tjenesten i valgt tidsrom. Meldingen vises direkte. Hendelse viser opplysninger som appen har logget om feilen. Vis hele logghendelsen utvider raden når den har flere felt eller meldingen er forkortet. Svært store eller komplekse hendelser åpnes i egen loggvisning. Der kan flere linjer fra samme kilde på samme nanosekund vises sammen.",
			links: [
				dataLink(
					"Les serverfeil i hele tidsrommet",
					lokiExploreDataLink(
						`${serviceErrors(`"${grafanaVariable("service:raw")}"`)}\n${readMessage}`,
					),
				),
			],
			data: queryGroup(query, [
				{
					group: "extractFields",
					kind: "Transformation",
					spec: {
						options: {
							format: "json",
							keepTime: false,
							replace: false,
							source: "labels",
						},
					},
				},
				// Loki returns an empty frame with a Time field when no events match.
				// Drop that frame so Grafana presents the panel's native empty state.
				{
					group: "filterFields",
					kind: "Transformation",
					spec: {
						options: {
							include: {
								id: "byNames",
								options: {
									names: [
										"Time",
										"Line",
										"event_summary",
										"original_action",
										"trace_action",
										...detailLinkFields,
									],
								},
							},
							exclude: {
								id: "byValue",
								options: { reducer: "countAll", value: 0 },
							},
						},
					},
				},
				{
					group: "organize",
					kind: "Transformation",
					spec: {
						options: {
							indexByName: {
								Time: 0,
								Line: 1,
								event_summary: 2,
								original_action: 3,
								trace_action: 4,
							},
						},
					},
				},
			]),
			vizConfig: {
				kind: "VizConfig",
				group: "table",
				version: GRAFANA_VERSION,
				spec: {
					fieldConfig: {
						defaults: {
							noValue: "Ingen serverfeil funnet i valgt tidsrom",
							custom: {
								cellOptions: { type: "auto" },
								wrapText: true,
								inspect: false,
							},
						},
						overrides: [
							...detailLinkFields.map((field) => ({
								matcher: { id: "byName", options: field },
								properties: [{ id: "custom.hideFrom.viz", value: true }],
							})),
							column("Time", "Tidspunkt", 112),
							column("Line", "Loggmelding"),
							{
								matcher: { id: "byName", options: "Line" },
								properties: [
									{
										id: "custom.cellOptions",
										value: { type: "markdown", dynamicHeight: true },
									},
									{ id: "custom.styleField", value: "message_style" },
									{ id: "custom.minWidth", value: 220 },
								],
							},
							column("event_summary", "Hendelse", 180),
							column("original_action", "Stor hendelse", 145),
							column("trace_action", "Trace", 90),
							{
								matcher: { id: "byName", options: "event_summary" },
								properties: [{ id: "noValue", value: "" }],
							},
							{
								matcher: { id: "byName", options: "original_action" },
								properties: [
									{ id: "custom.cellOptions", value: { type: "markdown" } },
									{ id: "noValue", value: "" },
									{
										id: "links",
										value: [
											dataLink(
												"Åpne hele logghendelsen",
												serviceRawEventLink(),
											),
										],
									},
								],
							},
							{
								matcher: { id: "byName", options: "trace_action" },
								properties: [
									{ id: "custom.cellOptions", value: { type: "markdown" } },
									{ id: "noValue", value: "" },
									{
										id: "links",
										value: [
											dataLink(
												"Åpne trace",
												traceDataLink(
													rowField("safe_trace_id"),
													PROD_TEMPO_DATASOURCE_UID,
												),
											),
										],
									},
								],
							},
						],
					},
					options: {
						showHeader: true,
						cellHeight: "sm",
						sortBy: [{ desc: true, displayName: "Tidspunkt" }],
					},
				},
			},
		},
	};
};

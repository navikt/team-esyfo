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
	serviceEventLogLink,
	singleEventQuery,
} from "./runtime-event-log.ts";
import { lokiExploreDataLink } from "./runtime-links.ts";
import { readMessage } from "./runtime-logql.ts";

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

const eventTitle = `{{ if eq .error_type_display "Ikke oppgitt av appen" }}Feil uten oppgitt hendelsestype{{ else if eq .service_name "syfo-oppfolgingsplan-frontend" }}${translatedTitle}{{ else }}{{ .error_type_display | replace "_" " " }}{{ end }}`;
const eventContext = [
	'{{ if ne (lower .detected_level) "error" }} · {{ upper .detected_level }}{{ end }}',
	"{{ if .safe_upstream }} · {{ .safe_upstream }}{{ end }}",
	"{{ if .safe_upstream_status }} · HTTP {{ .safe_upstream_status }}{{ end }}",
	"{{ if and .event_exception (ne .event_exception .error_type_display) }} · {{ .event_exception }}{{ end }}",
	'{{ if ne .error_code_display "—" }} · {{ .error_code_display }}{{ end }}',
	'{{ if and (ne .operation_display "—") (ne .operation_display (trimSuffix "_failed" .error_type_display)) }} · {{ .operation_display }}{{ end }}',
	'{{ if and (ne .event_container "-") (ne .event_container .service_name) }} · Container {{ .event_container }}{{ end }}',
].join("");

export const serviceErrorEventsQuery = `${serviceErrors(grafanaVariable("service:doublequote"))}
${eventLocator}
${runtimeTraceParser}
${runtimeTraceLabels}
| label_format event_exception=\`{{ or .safe_top_exception_type .safe_nested_exception_type .safe_top_error_type .safe_nested_error_type .safe_top_err_type .safe_nested_err_type .safe_runtime_error_type }}\`
| label_format event_summary=\`${eventTitle}${eventContext}\`, safe_trace_id=\`{{ if ne .safe_trace_id "00000000000000000000000000000000" }}{{ .safe_trace_id }}{{ end }}\`
${eventWindowLabels}
| label_format trace_action=\`{{ if .safe_trace_id }}Åpne spor{{ end }}\`, log_action=\`Les loggmelding\`
| line_format \`{{ .event_summary }}\`
| keep service_name, event_summary, event_nanos, event_from, event_to, event_pod, event_container, safe_trace_id, trace_action, log_action`;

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
				"De 50 nyeste logglinjene bak tallet for valgt tjeneste og tidsrom. Les loggmelding viser teksten fra valgt kilde og nanosekund. Flere linjer fra samme pod og container på dette nanosekundet vises sammen. Formatert rålogg viser hele hendelsen med innrykket JSON eller original tekst. Spor er tilgjengelig når feilen har en gyldig trace-ID.",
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
							keepTime: true,
							replace: true,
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
								event_summary: 1,
								log_action: 2,
								trace_action: 3,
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
							column("Time", "Tidspunkt", 165),
							column("event_summary", "Hendelse"),
							column("log_action", "Logg", 260),
							column("trace_action", "Spor", 100),
							{
								matcher: { id: "byName", options: "log_action" },
								properties: [
									{ id: "custom.cellOptions", value: { type: "data-links" } },
									{
										id: "links",
										value: [
											dataLink("Les loggmelding", serviceEventLogLink()),
											dataLink("Formatert rålogg", serviceRawEventLink()),
										],
									},
								],
							},
							{
								matcher: { id: "byName", options: "trace_action" },
								properties: [
									{ id: "noValue", value: "" },
									{
										id: "links",
										value: [
											dataLink(
												"Åpne spor",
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
						maxRowHeight: 100,
						sortBy: [{ desc: true, displayName: "Tidspunkt" }],
					},
				},
			},
		},
	};
};

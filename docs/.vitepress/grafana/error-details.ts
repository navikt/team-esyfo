import { withSourceVersion } from "./source-version.ts";
import {
	dataLink,
	GRAFANA_VERSION,
	type GrafanaDashboardResource,
	grafanaVariable,
	layoutItem,
} from "./dashboard-kit.ts";
import {
	runtimeContextLabels,
	runtimeErrorDetailsLabels,
	runtimeEventContextDataLink,
} from "./error-diagnostics.ts";
import {
	buildErrorDashboard,
	lokiQuery,
	queryGroup,
	runtimeErrorGroupDataLink,
	runtimeErrorGroupQuery,
	runtimeVariables,
	tracedErrorsPanel,
} from "./error-drilldown.ts";
import { ERROR_DETAILS_UID, runtimeLogsDataLink } from "./runtime-links.ts";

import { eventLocator, eventWindowLabels, serviceEventLogLink } from "./runtime-event-log.ts";

const variable = (name: string) => grafanaVariable(`${name}:doublequote`);

// Retain exact parity with the original group, including legacy fallbacks.
// Quote URL-supplied variables as values, never interpolate query fragments.
export const selectedErrorGroupQuery = (withTrace = false) => {
	let query = runtimeErrorGroupQuery(withTrace)
		.replace(
			'k8s_cluster_name=~"^${runtime_environment:regex}$"',
			`k8s_cluster_name=${variable("runtime_environment")}`,
		)
		.replace(
			'service_name="${__data.fields["service_name"]}"',
			`service_name=${variable("app")}`,
		);
	// Older links have no container. Their default matches every source.
	query = query.replace(
		'container_display=`${__data.fields["container_display"]}`',
		`container_display=~${variable("container")}`,
	);
	for (const [field, name] of [
		["error_type_display", "event"],
		["error_code_display", "code"],
		["operation_display", "operation"],
		["error_level", "level"],
	]) {
		query = query.replace(
			`\`${grafanaVariable(`__data.fields["${field}"]`)}\``,
			variable(name),
		);
	}
	return query;
};

export const recentErrorSamplesQuery = `${selectedErrorGroupQuery()}
${runtimeErrorDetailsLabels}
${runtimeContextLabels}
${eventLocator}
${eventWindowLabels}
| label_format action=\`Les loggmelding\`, more_logs=\`Flere loggvalg\`
| line_format \`{{ .error_details }}\`
| keep service_name, container_display, error_type_display, error_code_display, operation_display, error_level, error_details, context_from, context_to, event_nanos, event_from, event_to, event_pod, event_container, action, more_logs`;

export const selectedErrorTracesQuery = `${selectedErrorGroupQuery(true)}
${runtimeErrorDetailsLabels}
| line_format \`{{ .error_details }}\`
| keep service_name, error_type_display, error_code_display, error_context, upstream_status_display, safe_trace_id, error_details`;

const samplePanel = () => {
	const query = lokiQuery(
		"Konkrete hendelser",
		recentErrorSamplesQuery,
		"range",
	);
	Object.assign(query.spec.query.spec, { maxLines: 50 });
	const hidden = [
		"service_name",
		"error_type_display",
		"error_level",
		"error_code_display",
		"operation_display",
		"event_nanos", "event_from", "event_to", "event_pod", "event_container",
		"context_from",
		"context_to",
	];
	return {
		kind: "Panel",
		spec: {
			id: 2,
			title: "Konkrete hendelser · med og uten trace",
			description:
				"De 50 nyeste treffene i feilgruppen. Les loggmelding viser teksten fra valgt miljø, tjeneste, pod, container og nanosekund. Flere linjer fra samme kilde på samme nanosekund vises sammen. Flere loggvalg åpner hele feilgruppen eller alle tjenestens logger fra to minutter før til to minutter etter treffet.",
			links: [],
			data: queryGroup(query, [
				{
					kind: "Transformation",
					group: "extractFields",
					spec: {
						options: {
							format: "json",
							keepTime: true,
							replace: true,
							source: "labels",
						},
					},
				},
				{
					kind: "Transformation",
					group: "organize",
					spec: {
						options: {
							excludeByName: {},
							includeByName: {},
							indexByName: { Time: 0, container_display: 1, error_details: 2, action: 3, more_logs: 4 },
							renameByName: {
								Time: "Tidspunkt",
								container_display: "Container",
								error_details: "Tekniske felt",
								action: "Loggmelding",
								more_logs: "Mer",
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
							noValue: "—",
							custom: {
								align: "auto",
								cellOptions: { type: "auto" },
								inspect: false,
								wrapText: true,
							},
						},
						overrides: [
							...hidden.map((field) => ({
								matcher: { id: "byName", options: field },
								properties: [{ id: "custom.hideFrom.viz", value: true }],
							})),
							{
								matcher: { id: "byName", options: "container_display" },
								properties: [{ id: "custom.width", value: 170 }],
							},
							{
								matcher: { id: "byName", options: "Time" },
								properties: [{ id: "custom.width", value: 195 }],
							},
							{
								matcher: { id: "byName", options: "action" },
								properties: [
									{ id: "custom.width", value: 160 },
									{ id: "custom.cellOptions", value: { type: "data-links" } },
									{ id: "links", value: [dataLink("Les loggmelding", serviceEventLogLink(grafanaVariable("runtime_environment:raw")))] },
								],
							},
							{
								matcher: { id: "byName", options: "more_logs" },
								properties: [
									{ id: "custom.width", value: 155 },
									{
										id: "links",
										value: [
											dataLink(
												"Tjenestelogger ±2 min",
												runtimeEventContextDataLink(),
											),
											dataLink(
												"Rålogger for gruppen",
												runtimeErrorGroupDataLink(),
											),
										],
									},
								],
							},
						],
					},
					options: {
						cellHeight: "sm",
						maxRowHeight: 100,
						showHeader: true,
						enablePagination: false,
						sortBy: [{ desc: true, displayName: "Tidspunkt" }],
					},
				},
			},
		},
	};
};

const groupVariable = (name: string, value: string) => ({
	kind: "CustomVariable",
	spec: {
		name,
		label: name,
		hide: "hideVariable",
		query: value,
		current: { text: value, value },
		options: [],
		allowCustomValue: true,
		includeAll: false,
		multi: false,
		skipUrlSync: false,
		valuesFormat: "csv",
	},
});

export const buildErrorDetailsDashboard = (): GrafanaDashboardResource => {
	const base = buildErrorDashboard();
	const traces = tracedErrorsPanel();
	traces.spec.title = "Forløp med trace · bare denne feilgruppen";
	traces.spec.description =
		"Velg Logger med samme trace for alle nivåer og relevante tjenester med samme trace-ID i det valgte tidsrommet. Åpne trace krever at Tempo har en samplet og eksportert trace med denne ID-en. Hvis ingen trace finnes, velg Flere loggvalg og Tjenestelogger ±2 min på hendelsen over.";
	traces.spec.data.spec.queries[0].spec.query.spec.expr =
		selectedErrorTracesQuery;
	const selectorVariables = runtimeVariables().map((item) =>
		item.spec.name === "app"
			? {
					...item,
					spec: {
						...item.spec,
						hide: "hideVariable",
						multi: false,
						includeAll: false,
						current: { text: "Velg en feil fra Feiloversikt", value: "" },
					},
				}
			: item,
	);
	return withSourceVersion({
		...base,
		metadata: { ...base.metadata, name: ERROR_DETAILS_UID },
		spec: {
			...base.spec,
			title: "Team eSyfo – Feildetaljer",
			description:
				"Konkrete hendelser og tekniske felt for én valgt feilgruppe, også uten trace.",
			elements: {
				"panel-2": samplePanel(),
				"panel-3": traces,
				"panel-4": {
					kind: "Panel",
					spec: {
						id: 4,
						title: "Valgt feil",
						description: "",
						links: [],
						data: {
							kind: "QueryGroup",
							spec: { queries: [], queryOptions: {}, transformations: [] },
						},
						vizConfig: {
							kind: "VizConfig",
							group: "text",
							version: GRAFANA_VERSION,
							spec: {
								options: {
									mode: "markdown",
									content:
										"**${app}** · ${event} · ${code} · ${operation} · ${level}",
								},
								fieldConfig: { defaults: {}, overrides: [] },
							},
						},
					},
				},
			},
			layout: {
				kind: "GridLayout",
				spec: {
					items: [
						layoutItem("panel-4", 0, 0, 24, 3),
						layoutItem("panel-2", 0, 3, 24, 12),
						layoutItem("panel-3", 0, 15, 24, 10),
					],
				},
			},
			variables: [
				...selectorVariables,
				groupVariable("container", ".*"),
				groupVariable("event", ""),
				groupVariable("code", "—"),
				groupVariable("operation", "—"),
				groupVariable("level", "error"),
			],
			links: [
				{
					type: "link",
					title: "Feil for denne tjenesten",
					icon: "dashboard",
					tooltip: "",
					tags: [],
					asDropdown: false,
					includeVars: false,
					keepTime: false,
					targetBlank: false,
					url: "/d/team-esyfo-feiloversikt?var-runtime_environment=${runtime_environment:raw}&var-app=${app:percentencode}&from=${__from}&to=${__to}",
				},
				{
					type: "link",
					title: "Alle tjenestelogger",
					icon: "external link",
					tooltip: "",
					tags: [],
					asDropdown: false,
					includeVars: false,
					keepTime: false,
					targetBlank: true,
					url: runtimeLogsDataLink(
						grafanaVariable("app:raw"),
						grafanaVariable("runtime_environment:raw"),
					),
				},
			],
		},
	});
};

export const serializeErrorDetailsDashboard = () =>
	`${JSON.stringify(buildErrorDetailsDashboard(), null, 2)}\n`;

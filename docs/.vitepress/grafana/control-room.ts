import { withSourceVersion } from "./source-version.ts";
import {
	applicationRegex,
	BROWSER_RUNBOOK_URL,
	BUDSTIKKA_RUNBOOK_URL,
	CONTROL_ROOM_GUIDE_URL,
	controlRoomApplicationOptions,
	controlRoomApplicationRegex,
	controlRoomApplications,
	controlRoomBrowserSurfaces,
	controlRoomServerApplications,
	controlRoomTraceApplications,
	DESERIALIZATION_RUNBOOK_URL,
	lifecycleLabel,
	MOTEBEHOV_RUNBOOK_URL,
	PIPELINE_RUNBOOK_URL,
	RUNTIME_RUNBOOK_URL,
	TEXAS_RUNBOOK_URL,
} from "./control-room-scope.ts";
import {
	dataLink,
	GRAFANA_VERSION,
	type GrafanaDashboardResource,
	grafanaVariable,
	LOKI_DATASOURCE_UID,
	layoutItem,
	MIMIR_DATASOURCE_UID,
	TEAM_ESYFO_DASHBOARD_FOLDER_UID,
} from "./dashboard-kit.ts";
import {
	apmDataLink,
	errorTraceDataLink,
	lokiExploreDataLink,
	runtimeLogsDataLink,
} from "./runtime-links.ts";
import {
	browserErrorsByServiceQuery,
	meroppfolgingBrowserService,
	meroppfolgingUnknownBrowserCountQuery,
	selectedBrowserErrorCountQuery,
	selectedBrowserGroupMessagesQuery,
	selectedBrowserGroupsQuery,
} from "./control-room-logql.ts";
import {
	serviceErrorEventsPanel,
	serviceRawEventPanel,
	serviceRawEventVariables,
} from "./control-room-events.ts";
import {
	hiddenLogVariable,
	serviceLogScope,
	serviceLogScopePattern,
	serviceLogsPanel,
} from "./control-room-logs.ts";
import { ERROR_DASHBOARD_UID, tablePanel } from "./error-drilldown.ts";
import { runtimeErrorPipeline } from "./runtime-logql.ts";

export { apmDataLink, runtimeLogsDataLink } from "./runtime-links.ts";

export const CONTROL_ROOM_UID = "team-esyfo-kontrollrom";
export const CONTROL_ROOM_FOLDER_UID = TEAM_ESYFO_DASHBOARD_FOLDER_UID;
export const SERVICE_TAB_TITLE = "Undersøk en tjeneste";

const FROM = grafanaVariable("__from");
const TO = grafanaVariable("__to");
const FLEET_SERVICE_REGEX = controlRoomApplicationRegex;
const SERVICE_VARIABLE = grafanaVariable("service:raw");
const ROW_VALUE = grafanaVariable("__value.raw");
const ROW_SERVICE = grafanaVariable('__data.fields["service_name"]');
const BROWSER_LINK = grafanaVariable('__data.fields["browser_link"]');

export const SPAN_CALLS_METRIC = "traces_spanmetrics_calls_total";
export const SPAN_LATENCY_METRIC = "traces_spanmetrics_latency_bucket";
export const RESTARTS_METRIC = "kube_pod_container_status_restarts_total";
export const READY_REPLICAS_METRIC = "kube_deployment_status_replicas_ready";
export const AVAILABLE_REPLICAS_METRIC =
	"kube_deployment_status_replicas_available";
export const DESIRED_REPLICAS_METRIC = "kube_deployment_spec_replicas";
export const JOB_FAILED_METRIC = "kube_job_failed";
export const BUDSTIKKA_LAG_METRIC =
	"kafka_consumer_fetch_manager_records_lag_max";
export const KAFKA_CONSUMER_LAST_POLL_METRIC =
	"kafka_consumer_last_poll_seconds_ago";
export const KAFKA_CONSUMER_GROUP_TOPIC_LAG_METRIC =
	"kafka_consumergroup_group_topic_sum_lag";
export const DESERIALIZATION_ERROR_METRIC =
	"syfo_oppfolgingsplan_backend_sykmelding_deserialization_error_total";
export const TEXAS_ERRORS_METRIC = "texas_handler_errors_total";

export const serviceInvestigationDataLink = (
	service: string,
	panel?: 36 | 37 | 44 | 46 | 50,
) =>
	`/d/${CONTROL_ROOM_UID}?orgId=1&from=${FROM}&to=${TO}&dtab=${encodeURIComponent(SERVICE_TAB_TITLE.replaceAll(" ", "-"))}&var-service=${service}${panel ? `&viewPanel=panel-${panel}` : ""}`;

const configuredBrowserSurfaces = controlRoomBrowserSurfaces.filter(
	({ currentImplementation }) => currentImplementation.state === "configured",
);

// Include a row even when Faro returns no series. The three negative values are
// inventory states; only Loki supplies an observed event count (zero or higher).
export const browserScopeByServiceQuery = controlRoomApplications
	.map(({ id, runtime }) => {
		const surface = controlRoomBrowserSurfaces.find(
			({ runtimeRef }) => runtimeRef === id,
		);
		const configured = surface?.currentImplementation.state === "configured";
		const state = configured ? -1 : surface ? -2 : -3;
		// Grafana URI-encodes the whole interpolated field when rendering the link.
		const href = configured
			? decodeURI(serviceInvestigationDataLink(runtime.name, 50))
			: BROWSER_RUNBOOK_URL;
		return `label_replace(label_replace(vector(${state}), "service_name", "${runtime.name}", "", ".*"), "browser_link", "${href}", "", ".*")`;
	})
	.join(" or ");

const expectedApplicationVector = (
	applications: typeof controlRoomApplications,
) =>
	applications
		.map(({ runtime, criticality, lifecycle, role }) => {
			const labels = [
				["service_name", runtime.name],
				["criticality", criticality],
				["lifecycle", lifecycleLabel(lifecycle)],
				["role", role],
			] as const;
			return labels.reduce(
				(expression, [label, value]) =>
					`label_replace(${expression}, "${label}", "${value}", "", ".*")`,
				"vector(1)",
			);
		})
		.join(" or ");

const allExpectedApplicationVector = expectedApplicationVector(
	controlRoomApplications,
);
const serverExpectedApplicationVector = expectedApplicationVector(
	controlRoomServerApplications,
);

export const expectedScopeVectorQuery = allExpectedApplicationVector;
export const expectedServerScopeVectorQuery = serverExpectedApplicationVector;

const spanSelector = (serviceMatcher: string) =>
	[
		'service_namespace="team-esyfo"',
		'k8s_cluster_name="prod"',
		serviceMatcher,
		'span_kind="SPAN_KIND_SERVER"',
	].join(", ");

const fleetSpanSelector = spanSelector(
	`service_name=~"${FLEET_SERVICE_REGEX}"`,
);
const selectedSpanSelector = spanSelector(`service_name="${SERVICE_VARIABLE}"`);
const fleetErrorSpanSelector = `${fleetSpanSelector}, status_code="STATUS_CODE_ERROR"`;
const selectedErrorSpanSelector = `${selectedSpanSelector}, status_code="STATUS_CODE_ERROR"`;

const kubeSelector = (serviceMatcher: string) =>
	['namespace="team-esyfo"', 'k8s_cluster_name="prod"', serviceMatcher].join(
		", ",
	);

const fleetKubeContainerSelector = kubeSelector(
	`container=~"${FLEET_SERVICE_REGEX}"`,
);
const selectedKubeContainerSelector = kubeSelector(
	`container="${SERVICE_VARIABLE}"`,
);
const fleetKubeDeploymentSelector = kubeSelector(
	`deployment=~"${FLEET_SERVICE_REGEX}"`,
);
const selectedKubeDeploymentSelector = kubeSelector(
	`deployment="${SERVICE_VARIABLE}"`,
);

const selectedRequestRate = `sum(rate(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}[$__rate_interval]))`;
const selectedErrorRate = `sum(rate(${SPAN_CALLS_METRIC}{${selectedErrorSpanSelector}}[$__rate_interval]))`;

export const requestCountQuery = `sum(increase(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}[$__range]))`;
export const httpErrorCountQuery = `(sum(increase(${SPAN_CALLS_METRIC}{${selectedErrorSpanSelector}}[$__range])) or on() (sum(increase(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}[$__range])) * 0)) and on() (sum(increase(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}[$__range])) > 0)`;
export const httpErrorRatioQuery = `(100 * ((${selectedErrorRate} or on() (${selectedRequestRate} * 0)) / ${selectedRequestRate})) and on() (${selectedRequestRate} > 0)`;
export const p95LatencyQuery = `(histogram_quantile(0.95, sum by (le) (rate(${SPAN_LATENCY_METRIC}{${selectedSpanSelector}}[$__rate_interval])))) and on() (${selectedRequestRate} > 0)`;

const fleetRequestsByService = `sum by (service_name) (increase(${SPAN_CALLS_METRIC}{${fleetSpanSelector}}[$__range]))`;
const fleetOtelErrorsByService = `sum by (service_name) (increase(${SPAN_CALLS_METRIC}{${fleetErrorSpanSelector}}[$__range]))`;

export const requestsByServiceQuery = fleetRequestsByService;
export const otelErrorsByServiceQuery = `((${fleetOtelErrorsByService}) or on(service_name) ((${fleetRequestsByService}) * 0)) and on(service_name) ((${fleetRequestsByService}) > 0)`;
export const fleetOtelErrorCountQuery = `sum(${otelErrorsByServiceQuery})`;

const fleetRuntimeSelector = `{service_namespace="team-esyfo", k8s_cluster_name="prod", service_name=~"${FLEET_SERVICE_REGEX}"}`;
const selectedRuntimeSelector = `{service_namespace="team-esyfo", k8s_cluster_name="prod", service_name="${SERVICE_VARIABLE}"}`;

export const runtimeErrorCountQuery = `sum(count_over_time(${selectedRuntimeSelector}
${runtimeErrorPipeline}
[$__range]))`;

export const runtimeErrorsByServiceQuery = `sum by (service_name) (count_over_time(${fleetRuntimeSelector}
${runtimeErrorPipeline}
[$__range]))`;
export const fleetRuntimeErrorCountQuery = `sum(${runtimeErrorsByServiceQuery})`;

// Samme utvalg som TexasUpstreamFailuresAcrossApps i nais/alerts/texas.yaml.
const texasUpstreamFailureSelector = `${TEXAS_ERRORS_METRIC}{app="texas", k8s_cluster_name="prod", downstream_app_namespace="team-esyfo", error_kind="UpstreamFailure"}`;
export const texasUpstreamFailuresByServiceQuery = `sum by (service_name, identity_provider) (label_replace(increase(${texasUpstreamFailureSelector}[$__rate_interval]), "service_name", "$1", "downstream_app_name", "(.*)"))`;
// Texas logger retries uten URL ved HTTP-feil fra upstream, så panelet kan ikke avgrenses per identitetstilbyder.
export const texasRetriesByServiceQuery = `sum by (service_name) (count_over_time(${fleetRuntimeSelector}
|= "retrying upstream request"
| k8s_container_name="texas"
[$__auto]))`;

const fleetRestartsByContainer = `sum by (container) (max by (pod, container) (increase(${RESTARTS_METRIC}{${fleetKubeContainerSelector}}[$__range])))`;
export const restartsByServiceQuery = `sum by (service_name) (label_replace(${fleetRestartsByContainer}, "service_name", "$1", "container", "(.*)"))`;
export const restartCountQuery = `sum(max by (pod, container) (increase(${RESTARTS_METRIC}{${selectedKubeContainerSelector}}[$__range])))`;
export const fleetRestartCountQuery = `sum(${restartsByServiceQuery})`;

export const podRestartsQuery = `max by (pod, container) (increase(${RESTARTS_METRIC}{${selectedKubeContainerSelector}}[$__range]))`;
// A reason observed during the period may describe an earlier termination.
const observedPodTerminationReasons = `max by (pod, container, reason) (max_over_time(kube_pod_container_status_last_terminated_reason{${selectedKubeContainerSelector}}[$__range])) == 1`;
export const podTerminationReasonQuery = `(${observedPodTerminationReasons}) or on(pod, container) label_replace(0 * (${podRestartsQuery}) + 1, "reason", "Ikke registrert", "", ".*")`;

// Select the exporter with the newest termination, then take its exit code.
// Choosing the highest historical exit code could pair an old 143 with a new 137.
const latestPodTerminationSeries = `topk by (pod, container) (1, last_over_time(kube_pod_container_status_last_terminated_timestamp{${selectedKubeContainerSelector}}[$__range]) > 0)`;
const latestPodTerminationSeconds = `max by (pod, container) (${latestPodTerminationSeries})`;
export const podTerminationTimestampQuery = `1000 * (${latestPodTerminationSeconds})`;
export const podTerminationExitCodeQuery = `max by (pod, container) (last_over_time(kube_pod_container_status_last_terminated_exitcode{${selectedKubeContainerSelector}}[$__range]) and (${latestPodTerminationSeries}))`;
export const podTerminationInPeriodQuery = `(${latestPodTerminationSeconds}) >= bool (${FROM} / 1000)`;

const readyByDeployment = (selector: string) =>
	`max by (deployment) (${READY_REPLICAS_METRIC}{${selector}})`;
const desiredByDeployment = (selector: string) =>
	`max by (deployment) (${DESIRED_REPLICAS_METRIC}{${selector}})`;
const fleetReady = readyByDeployment(fleetKubeDeploymentSelector);
const fleetDesired = desiredByDeployment(fleetKubeDeploymentSelector);
const selectedReady = readyByDeployment(selectedKubeDeploymentSelector);
const selectedDesired = desiredByDeployment(selectedKubeDeploymentSelector);
const guardedFleetReadyRatio = `(100 * ${fleetReady} / ${fleetDesired}) and on(deployment) (${fleetDesired} > 0)`;
const guardedSelectedReadyRatio = `(100 * ${selectedReady} / ${selectedDesired}) and on(deployment) (${selectedDesired} > 0)`;

export const lowestReadyRatioQuery = `min(${guardedFleetReadyRatio})`;
export const readyRatioByServiceQuery = `max by (service_name) (label_replace(${guardedFleetReadyRatio}, "service_name", "$1", "deployment", "(.*)"))`;
export const selectedReadyRatioQuery = guardedSelectedReadyRatio;

const currentSpanSeriesByService = `max by (service_name) (timestamp(${SPAN_CALLS_METRIC}{${fleetSpanSelector}}))`;
const recentSpanSeriesByService = `max by (service_name) (max_over_time(timestamp(${SPAN_CALLS_METRIC}{${fleetSpanSelector}})[30m:]))`;

export const telemetryStateByServiceQuery = `((0 * (${expectedServerScopeVectorQuery})) and on(service_name) (${currentSpanSeriesByService})) or (((1 * (${expectedServerScopeVectorQuery})) and on(service_name) (${recentSpanSeriesByService})) unless on(service_name) (${currentSpanSeriesByService})) or ((2 * (${expectedServerScopeVectorQuery})) unless on(service_name) (${recentSpanSeriesByService})) or ((3 * (${expectedScopeVectorQuery})) unless on(service_name) (${expectedServerScopeVectorQuery}))`;

export const requestRateByServiceQuery = `sum by (service_name) (rate(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}[$__rate_interval]))`;
const selectedErrorRateByService = `sum by (service_name) (rate(${SPAN_CALLS_METRIC}{${selectedErrorSpanSelector}}[$__rate_interval]))`;
export const errorRatioByServiceQuery = `(100 * ((${selectedErrorRateByService} or on(service_name) (${requestRateByServiceQuery} * 0)) / ${requestRateByServiceQuery})) and on(service_name) (${requestRateByServiceQuery} > 0)`;
export const p95ByServiceQuery = `(histogram_quantile(0.95, sum by (service_name, le) (rate(${SPAN_LATENCY_METRIC}{${selectedSpanSelector}}[$__rate_interval])))) and on(service_name) (${requestRateByServiceQuery} > 0)`;
export const telemetryAgeByServiceQuery = `time() - max by (service_name) (timestamp(${SPAN_CALLS_METRIC}{${selectedSpanSelector}}))`;

export const jobFailureQuery = `max(max_over_time(${JOB_FAILED_METRIC}{namespace="team-esyfo", k8s_cluster_name="prod", job_name=~"esyfovarsel-job.*", condition="true"}[$__range]))`;
export const budstikkaLagQuery = `max by (topic) (${BUDSTIKKA_LAG_METRIC}{app="syfo-budstikka", namespace="team-esyfo", k8s_cluster_name="prod", topic="team-esyfo.budstikka.v1"})`;
export const sykmeldingConsumerPollAgeByPodQuery = `max by (pod) (${KAFKA_CONSUMER_LAST_POLL_METRIC}{app="syfo-oppfolgingsplan-backend", namespace="team-esyfo", k8s_cluster_name="prod"})`;
export const sykmeldingConsumerCommittedLagQuery = `max(${KAFKA_CONSUMER_GROUP_TOPIC_LAG_METRIC}{namespace="nais-system", k8s_cluster_name="prod", group="syfo-oppfolgingsplan-backend-sykmeldingsperiode-v2", topic="teamsykmelding.syfo-sendt-sykmelding"})`;
export const deserializationRateQuery = `sum(rate(${DESERIALIZATION_ERROR_METRIC}{namespace="team-esyfo", k8s_cluster_name="prod"}[$__rate_interval]))`;
export const motebehovAvailableRatioQuery = `(100 * max by (deployment) (${AVAILABLE_REPLICAS_METRIC}{namespace="team-esyfo", k8s_cluster_name="prod", deployment="syfomotebehov"}) / max by (deployment) (${DESIRED_REPLICAS_METRIC}{namespace="team-esyfo", k8s_cluster_name="prod", deployment="syfomotebehov"})) and on(deployment) (max by (deployment) (${DESIRED_REPLICAS_METRIC}{namespace="team-esyfo", k8s_cluster_name="prod", deployment="syfomotebehov"}) > 0)`;

const dinesykmeldteRoutePattern =
	"^GET /[(]authenticate tokenx[)]/api/(minesykmeldte|virksomheter)$";
const dinesykmeldteSpanSelector = `${spanSelector('service_name="dinesykmeldte-backend"')}, span_name=~"${dinesykmeldteRoutePattern}"`;
const dinesykmeldteRateByOperation = (series: string) =>
	`sum by (operation) (label_replace((${series}), "operation", "$1", "span_name", "${dinesykmeldteRoutePattern}"))`;
const dinesykmeldteRate = (extraSelector = "") =>
	dinesykmeldteRateByOperation(
		`rate(${SPAN_CALLS_METRIC}{${dinesykmeldteSpanSelector}${extraSelector}}[$__rate_interval])`,
	);
const withOutcome = (rate: string, outcome: string) =>
	`label_replace((${rate}), "outcome", "${outcome}", "", ".*")`;

export const dinesykmeldteTrafficRateQuery = [
	withOutcome(dinesykmeldteRate(), "attempt"),
	withOutcome(
		dinesykmeldteRate(
			', http_response_status_code=~"2..", status_code!="STATUS_CODE_ERROR"',
		),
		"good",
	),
].join(" or ");

export const dinesykmeldteDeviationRateQuery = [
	withOutcome(
		dinesykmeldteRate(
			', http_response_status_code=~"4..", status_code!="STATUS_CODE_ERROR"',
		),
		"http_4xx",
	),
	withOutcome(
		dinesykmeldteRateByOperation(
			`rate(${SPAN_CALLS_METRIC}{${dinesykmeldteSpanSelector}, status_code="STATUS_CODE_ERROR"}[$__rate_interval]) or rate(${SPAN_CALLS_METRIC}{${dinesykmeldteSpanSelector}, http_response_status_code=~"5.."}[$__rate_interval])`,
		),
		"technical_failure",
	),
	withOutcome(
		dinesykmeldteRate(
			', status_code!="STATUS_CODE_ERROR", http_response_status_code!~"[245].."',
		),
		"unclassified",
	),
].join(" or ");

export const dinesykmeldteOutcomeRateQuery = `${dinesykmeldteTrafficRateQuery} or ${dinesykmeldteDeviationRateQuery}`;

export const errorDashboardDataLink = (service: string) =>
	`/d/team-esyfo-feiloversikt/team-esyfo-feiloversikt?orgId=1&from=${FROM}&to=${TO}&var-runtime_environment=prod&var-app=${service}`;

export const serviceLogsLink = (service: string, pod?: string) =>
	`${serviceInvestigationDataLink(service, 46)}&var-${serviceLogScope}=${pod === undefined ? "Alle%20podder" : `Pod%20${pod}`}`;

const servicePanelLink = (
	title: string,
	service: string,
	panel?: 36 | 37 | 44 | 50,
) => ({
	...dataLink(title, serviceInvestigationDataLink(service, panel)),
	targetBlank: false,
});

const traceLinks = (service: string) => [
	dataLink("Traces i NAIS APM", apmDataLink(service, "prod", "traces")),
];
const diagnosticLinks = (runbook: string, issue: string) => [
	dataLink("Tjenestens runbook", runbook),
	dataLink("Målegrunnlag", issue),
];

type PanelQuery = Record<string, unknown>;
type PanelLink = ReturnType<typeof dataLink>;

const tableColumnWidths = (widths: Record<string, number>) =>
	Object.entries(widths).map(([name, width]) => ({
		matcher: { id: "byName", options: name },
		properties: [{ id: "custom.width", value: width }],
	}));

const prometheusQuery = (
	refId: string,
	expr: string,
	queryType: "instant" | "range",
	legendFormat = "",
	format?: "table",
): PanelQuery => ({
	kind: "PanelQuery",
	spec: {
		hidden: false,
		query: {
			datasource: { name: MIMIR_DATASOURCE_UID },
			group: "prometheus",
			kind: "DataQuery",
			spec: {
				editorMode: "code",
				exemplar: queryType === "range",
				expr,
				...(format ? { format } : {}),
				instant: queryType === "instant",
				interval: "",
				legendFormat,
				range: queryType === "range",
			},
			version: "v0",
		},
		refId,
	},
});

const lokiQuery = (
	refId: string,
	expr: string,
	queryType: "instant" | "range" = "instant",
	legendFormat?: string,
): PanelQuery => ({
	kind: "PanelQuery",
	spec: {
		hidden: false,
		query: {
			datasource: { name: LOKI_DATASOURCE_UID },
			group: "loki",
			kind: "DataQuery",
			spec: {
				direction: "backward",
				editorMode: "code",
				expr,
				...(legendFormat ? { legendFormat } : {}),
				queryType,
			},
			version: "v0",
		},
		refId,
	},
});

const queryGroup = (
	queries: PanelQuery[],
	transformations: Array<Record<string, unknown>> = [],
) => ({
	kind: "QueryGroup",
	spec: { queries, queryOptions: {}, transformations },
});

// Each service gets one slim navigation row, including when its profile has no traces.
const serviceNavigationGroups = [
	{ id: 47, hasTraces: true, hasBrowser: false },
	{ id: 48, hasTraces: false, hasBrowser: false },
	{ id: 51, hasTraces: true, hasBrowser: true },
	{ id: 52, hasTraces: false, hasBrowser: true },
].map((group) => ({
	...group,
	applications: controlRoomApplications.filter((app) =>
		controlRoomTraceApplications.includes(app) === group.hasTraces &&
		configuredBrowserSurfaces.some(({ runtimeRef }) => runtimeRef === app.id) === group.hasBrowser
	),
})).filter(({ applications }) => applications.length > 0);

const serviceNavigationPanel = (id: number, hasTraces: boolean, hasBrowser: boolean) => {
	const links = [`[Åpne NAIS APM](${apmDataLink(SERVICE_VARIABLE)})`];
	if (hasTraces) {
		links.push(`[Se alle traces](${apmDataLink(SERVICE_VARIABLE, "prod", "traces")})`);
	}
	if (hasBrowser) {
		links.push(`[Åpne NAIS Issues](${apmDataLink(SERVICE_VARIABLE, "prod", "issues")})`);
	}
	return {
		kind: "Panel",
		spec: {
			id,
			title: "",
			description: "",
			transparent: true,
			links: [],
			data: queryGroup([]),
			vizConfig: {
				kind: "VizConfig",
				group: "text",
				version: GRAFANA_VERSION,
				spec: {
					options: { mode: "markdown", content: links.join(" &nbsp;·&nbsp; ") },
					fieldConfig: { defaults: {}, overrides: [] },
				},
			},
		},
	};
};

type Threshold = { color: string; value: number };
type ValueMapping = {
	type: "value";
	options: Record<string, { color?: string; text: string }>;
};

const statPanel = ({
	id,
	title,
	description,
	query,
	unit,
	thresholds,
	colorMode = "value",
	decimals,
	links = [],
	mappings = [],
	dataLinks = [],
	noValue = "Ukjent",
}: {
	id: number;
	title: string;
	description: string;
	query: PanelQuery;
	unit: string;
	thresholds: Threshold[];
	colorMode?: "none" | "value";
	decimals?: number;
	links?: PanelLink[];
	mappings?: ValueMapping[];
	dataLinks?: PanelLink[];
	noValue?: string;
}) => ({
	kind: "Panel",
	spec: {
		data: queryGroup([query]),
		description,
		id,
		links,
		title,
		vizConfig: {
			group: "stat",
			kind: "VizConfig",
			spec: {
				fieldConfig: {
					defaults: {
						...(decimals === undefined ? {} : { decimals }),
						...(dataLinks.length ? { links: dataLinks } : {}),
						...(mappings.length === 0 ? {} : { mappings }),
						noValue,
						thresholds: { mode: "absolute", steps: thresholds },
						unit,
					},
					overrides: [],
				},
				options: {
					colorMode,
					graphMode: "none",
					justifyMode: "center",
					orientation: "auto",
					percentChangeColorMode: "standard",
					reduceOptions: {
						calcs: ["lastNotNull"],
						fields: "",
						values: false,
					},
					showPercentChange: false,
					text: { valueSize: 32 },
					textMode: "auto",
					wideLayout: true,
				},
			},
			version: GRAFANA_VERSION,
		},
	},
});

const timeSeriesPanel = ({
	id,
	title,
	description,
	query,
	unit,
	thresholds,
	links = [],
	fieldLinks,
	overrides = [],
}: {
	id: number;
	title: string;
	description: string;
	query: PanelQuery;
	unit: string;
	thresholds: Threshold[];
	links?: PanelLink[];
	fieldLinks?: PanelLink[];
	overrides?: Array<Record<string, unknown>>;
}) => ({
	kind: "Panel",
	spec: {
		data: queryGroup([query]),
		description: `${description} Last* under grafen er siste observerte verdi i tidsrommet, ikke nødvendigvis en oppdatert måling.`,
		id,
		links,
		title,
		vizConfig: {
			group: "timeseries",
			kind: "VizConfig",
			spec: {
				fieldConfig: {
					defaults: {
						color: { mode: "palette-classic" },
						custom: {
							axisBorderShow: false,
							axisCenteredZero: false,
							axisColorMode: "text",
							axisLabel: "",
							axisPlacement: "auto",
							...(unit === "percent"
								? { axisSoftMin: 0, axisSoftMax: 100 }
								: {}),
							barAlignment: 0,
							barWidthFactor: 0.6,
							drawStyle: "line",
							fillOpacity: 8,
							gradientMode: "none",
							hideFrom: { legend: false, tooltip: false, viz: false },
							insertNulls: false,
							lineInterpolation: "linear",
							lineWidth: 1,
							pointSize: 5,
							scaleDistribution: { type: "linear" },
							showPoints: "never",
							spanNulls: false,
							stacking: { group: "A", mode: "none" },
							thresholdsStyle: { mode: "off" },
						},
						...(fieldLinks?.length ? { links: fieldLinks } : {}),
						noValue: "Ukjent",
						thresholds: { mode: "absolute", steps: thresholds },
						unit,
					},
					overrides,
				},
				options: {
					legend: {
						calcs: ["lastNotNull", "max"],
						displayMode: "table",
						placement: "bottom",
						showLegend: true,
					},
					tooltip: { hideZeros: false, mode: "multi", sort: "desc" },
				},
			},
			version: GRAFANA_VERSION,
		},
	},
});

const mergeTableFrames = {
	group: "merge",
	kind: "Transformation",
	spec: { options: {} },
};

const fleetTablePanel = () => {
	const fields = {
		service_name: "Tjeneste",
		"Value #Requests": "Kall",
		"Value #OTel-feil": "Feilmarkerte kall",
		Serverloggfeil: "Serverloggfeil",
		Nettleserfeil: "Nettleserfeil",
		"Value #Restarts": "Omstarter",
		"Value #Klare replikaer": "Klare replikaer",
		"Value #Telemetry": "HTTP-målinger",
	};
	const fieldOrder = Object.fromEntries(
		Object.keys(fields).map((field, index) => [field, index]),
	);
	const deviationFields: Array<[string, Threshold[]]> = [
		[
			"Value #OTel-feil",
			[
				{ color: "gray", value: 0 },
				{ color: "red", value: 1 },
			],
		],
		[
			"Serverloggfeil",
			[
				{ color: "gray", value: 0 },
				{ color: "red", value: 1 },
			],
		],
		["Nettleserfeil", deviationThresholds],
		[
			"Value #Restarts",
			[
				{ color: "gray", value: 0 },
				{ color: "yellow", value: 1 },
			],
		],
	];
	return {
		kind: "Panel",
		spec: {
			data: queryGroup(
				[
					prometheusQuery(
						"Telemetry",
						telemetryStateByServiceQuery,
						"instant",
						"",
						"table",
					),
					prometheusQuery(
						"Requests",
						requestsByServiceQuery,
						"instant",
						"",
						"table",
					),
					prometheusQuery(
						"OTel-feil",
						otelErrorsByServiceQuery,
						"instant",
						"",
						"table",
					),
					lokiQuery("Runtimefeil", runtimeErrorsByServiceQuery),
					lokiQuery("Faro", browserErrorsByServiceQuery),
					prometheusQuery(
						"Nettleserdekning",
						browserScopeByServiceQuery,
						"instant",
						"",
						"table",
					),
					prometheusQuery(
						"Restarts",
						restartsByServiceQuery,
						"instant",
						"",
						"table",
					),
					prometheusQuery(
						"Klare replikaer",
						readyRatioByServiceQuery,
						"instant",
						"",
						"table",
					),
				],
				[
					mergeTableFrames,
					// Preserve a null column when Loki returns no field, never a zero count.
					{
						group: "calculateField",
						kind: "Transformation",
						spec: {
							options: {
								mode: "reduceRow",
								timeSeries: false,
								reduce: {
									include: ["Value #Runtimefeil"],
									reducer: "lastNotNull",
								},
								alias: fields.Serverloggfeil,
								replaceFields: false,
							},
						},
					},
					{
						kind: "Transformation",
						group: "calculateField",
						spec: {
							options: {
								mode: "reduceRow",
								timeSeries: false,
								replaceFields: false,
								reduce: {
									include: ["Value #Nettleserdekning", "Value #Faro"],
									reducer: "max",
								},
								alias: fields.Nettleserfeil,
							},
						},
					},
					{
						group: "organize",
						kind: "Transformation",
						spec: {
							options: {
								excludeByName: {
									"Value #Runtimefeil": true,
									"Value #Faro": true,
									"Value #Nettleserdekning": true,
									Time: true,
									__control_room_scope: true,
									criticality: true,
									lifecycle: true,
									role: true,
									container: true,
									deployment: true,
								},
								includeByName: {},
								indexByName: fieldOrder,
								renameByName: fields,
							},
						},
					},
				],
			),
			description:
				"Alle operative produksjonstjenester fra inventaret, også når målinger mangler. Kall, logghendelser og omstarter gjelder valgt tidsrom. Replikaer og HTTP-målinger er tilstand ved periodens slutt. HTTP-målinger viser tilstedeværelse av måleserier, ikke siste kall. Ingen nyere data kan skyldes lite trafikk eller manglende innsamling; det påviser ikke en feil. Bakgrunnstjenester har ikke HTTP-kontrakt. Manglende tall er ukjent, ikke null. Tellere vises avrundet; Prometheus-estimater er ikke en eksakt hendelseslogg. Tjenestenavnet åpner driftsbildet. Klikk et tall for serverhendelser, nettleserens feilgrupper, traces eller avslutningsårsaker. Nettleserfeil teller Faro-unntak med bekreftet produksjonsmiljø. Nettlesertallet åpner feilgruppene for tjenesten. Ingen treff gjelder søket i valgt tidsrom. Ved en spørringsfeil er signalet ukjent.",
			id: 10,
			links: [dataLink("HTTP/runtime-runbook", RUNTIME_RUNBOOK_URL)],
			title: "Tjenester i produksjon",
			vizConfig: {
				group: "table",
				kind: "VizConfig",
				spec: {
					fieldConfig: {
						defaults: {
							custom: {
								align: "auto",
								cellOptions: { type: "auto" },
								footer: { reducers: [] },
								inspect: false,
								minWidth: 80,
								wrapHeaderText: true,
								wrapText: true,
							},
							noValue: "—",
							decimals: 0,
						},
						overrides: [
							{
								matcher: { id: "byName", options: fields.service_name },
								properties: [
									{
										id: "links",
										value: [servicePanelLink("Undersøk tjenesten", ROW_VALUE)],
									},
								],
							},
							{
								matcher: { id: "byName", options: "browser_link" },
								properties: [{ id: "custom.hideFrom.viz", value: true }],
							},
							{
								matcher: { id: "byName", options: fields.Serverloggfeil },
								properties: [
									{ id: "noValue", value: "Ingen treff" },
									{
										id: "links",
										value: [
											servicePanelLink("Vis serverhendelser", ROW_SERVICE, 44),
										],
									},
								],
							},
							{
								matcher: { id: "byName", options: fields.Nettleserfeil },
								properties: [
									{
										id: "mappings",
										value: [
											{
												type: "value",
												options: {
													"-1": { text: "Ingen treff", color: "gray" },
													"-2": { text: "Mangler måling", color: "gray" },
													"-3": { text: "Ingen flate", color: "gray" },
												},
											},
										],
									},
									{
										id: "links",
										value: [{ ...dataLink("Undersøk nettleserfeil", BROWSER_LINK), targetBlank: false }],
									},
								],
							},
							{
								matcher: { id: "byName", options: fields["Value #OTel-feil"] },
								properties: [
									{
										id: "links",
										value: [
											dataLink(
												"Traces med feilmarkerte serverkall",
												errorTraceDataLink(ROW_SERVICE),
											),
										],
									},
								],
							},
							{
								matcher: { id: "byName", options: fields["Value #Restarts"] },
								properties: [
									{
										id: "links",
										value: [
											servicePanelLink(
												"Vis podder og avslutningsårsaker",
												ROW_SERVICE,
												36,
											),
										],
									},
								],
							},
							{
								matcher: { id: "byName", options: fields["Value #Telemetry"] },
								properties: [
									{
										id: "mappings",
										value: [
											{
												options: {
													"0": { color: "blue", text: "Nyere data" },
													"1": { color: "gray", text: "Sett siste 30 min" },
													"2": { color: "gray", text: "Ingen nyere data" },
													"3": { color: "text", text: "Bakgrunnstjeneste" },
												},
												type: "value",
											},
										],
									},
									{
										id: "custom.cellOptions",
										value: { type: "color-text" },
									},
								],
							},
							...deviationFields.map(([field, steps]) => ({
								matcher: {
									id: "byName",
									options: fields[field as keyof typeof fields],
								},
								properties: [
									{ id: "thresholds", value: { mode: "absolute", steps } },
									{
										id: "custom.cellOptions",
										value: { type: "color-text" },
									},
								],
							})),
							{
								matcher: {
									id: "byName",
									options: fields["Value #Klare replikaer"],
								},
								properties: [
									{
										id: "links",
										value: [
											servicePanelLink(
												"Vis replikaer over tid",
												ROW_SERVICE,
												37,
											),
										],
									},
									{ id: "unit", value: "percent" },
									{
										id: "mappings",
										value: [
											{
												type: "special",
												options: {
													match: "null",
													result: { text: "—", color: "gray" },
												},
											},
										],
									},
									{
										id: "thresholds",
										value: {
											mode: "absolute",
											steps: readyThresholds,
										},
									},
									{
										id: "custom.cellOptions",
										value: { type: "color-text" },
									},
								],
							},
							...tableColumnWidths({
								[fields.service_name]: 280,
								[fields["Value #Telemetry"]]: 160,
							}),
						],
					},
					options: {
						cellHeight: "sm",
						enablePagination: false,
						showHeader: true,
						sortBy: [
							{ desc: true, displayName: fields.Serverloggfeil },
							{ desc: false, displayName: "Klare replikaer" },
							{ desc: true, displayName: fields["Value #OTel-feil"] },
							{ desc: true, displayName: fields["Value #Restarts"] },
						],
					},
				},
				version: GRAFANA_VERSION,
			},
		},
	};
};

const podDiagnosticsPanel = () => ({
	kind: "Panel",
	spec: {
		id: 36,
		title: "Omstarter og registrerte avslutningsårsaker",
		description:
			"Estimerte restarts i valgt tidsrom, også fra erstattede podder. Registrerte årsaker er historiske observasjoner, ikke årsak til alle restarts eller nødvendigvis siste avslutning. Siste avslutning og exit-kode kommer fra den sist registrerte avslutningen; tidsstatus markerer om den er eldre enn valgt tidsrom. 137 alene beviser ikke OOM; bruk OOMKilled og minnemålinger. Ukjent betyr at målingen mangler. Klikk podnavnet for podlogger i valgt tidsrom. I NAIS Backend åpner du Runtime — process resources → Container Resources for gjennomsnittlig CPU- og minnebruk for tjenestens containere.",
		links: [
			dataLink(
				"CPU og minne · NAIS Backend",
				apmDataLink(SERVICE_VARIABLE, "prod", "backend"),
			),
		],
		data: queryGroup(
			[
				prometheusQuery("Restarts", podRestartsQuery, "instant", "", "table"),
				prometheusQuery(
					"Avsluttet",
					podTerminationTimestampQuery,
					"instant",
					"",
					"table",
				),
				prometheusQuery(
					"Exit",
					podTerminationExitCodeQuery,
					"instant",
					"",
					"table",
				),
				prometheusQuery(
					"Tidsstatus",
					podTerminationInPeriodQuery,
					"instant",
					"",
					"table",
				),
				prometheusQuery(
					"Årsaker",
					podTerminationReasonQuery,
					"instant",
					"",
					"table",
				),
			],
			[
				mergeTableFrames,
				{
					kind: "Transformation",
					group: "groupBy",
					spec: {
						options: {
							fields: {
								pod: { operation: "groupby", aggregations: [] },
								"Value #Restarts": {
									operation: "aggregate",
									aggregations: ["max"],
								},
								"Value #Avsluttet": {
									operation: "aggregate",
									aggregations: ["max"],
								},
								"Value #Exit": {
									operation: "aggregate",
									aggregations: ["max"],
								},
								"Value #Tidsstatus": {
									operation: "aggregate",
									aggregations: ["max"],
								},
								reason: {
									operation: "aggregate",
									aggregations: ["uniqueValues"],
								},
							},
						},
					},
				},
				{
					kind: "Transformation",
					group: "organize",
					spec: {
						options: {
							excludeByName: {
								Time: true,
								container: true,
								"Value #Årsaker": true,
							},
							indexByName: {
								pod: 0,
								"Value #Restarts (max)": 1,
								"reason (uniqueValues)": 2,
								"Value #Avsluttet (max)": 3,
								"Value #Exit (max)": 4,
								"Value #Tidsstatus (max)": 5,
							},
							renameByName: {
								pod: "Pod",
								"Value #Restarts (max)": "Omstarter",
								"reason (uniqueValues)": "Registrerte årsaker",
								"Value #Avsluttet (max)": "Siste avslutning",
								"Value #Exit (max)": "Exit-kode",
								"Value #Tidsstatus (max)": "Tidsrom",
							},
						},
					},
				},
			],
		),
		vizConfig: {
			kind: "VizConfig",
			group: "table",
			version: GRAFANA_VERSION,
			spec: {
				fieldConfig: {
					defaults: {
						noValue: "Ukjent",
						decimals: 0,
						custom: { cellOptions: { type: "auto" }, inspect: false },
					},
					overrides: [
						{
							matcher: { id: "byName", options: "Siste avslutning" },
							properties: [{ id: "unit", value: "dateTimeAsIso" }],
						},
						{
							matcher: { id: "byName", options: "Tidsrom" },
							properties: [
								{
									id: "mappings",
									value: [
										{
											type: "value",
											options: {
												"0": { text: "Før valgt tidsrom" },
												"1": { text: "I valgt tidsrom" },
											},
										},
									],
								},
							],
						},
						{
							matcher: { id: "byName", options: "Pod" },
							properties: [
								{ id: "custom.wrapText", value: true },
								{
									id: "links",
									value: [
										dataLink(
											"Podlogger · valgt tidsrom",
											serviceLogsLink(SERVICE_VARIABLE, ROW_VALUE),
										),
									],
								},
							],
						},
						...tableColumnWidths({
							Pod: 300,
							Omstarter: 100,
							"Registrerte årsaker": 155,
							"Siste avslutning": 165,
							"Exit-kode": 75,
							Tidsrom: 150,
						}),
					],
				},
				options: {
					showHeader: true,
					cellHeight: "sm",
					maxRowHeight: 72,
					enablePagination: false,
					sortBy: [{ displayName: "Omstarter", desc: true }],
				},
			},
		},
	},
});

const deviationThresholds: Threshold[] = [
	{ color: "gray", value: 0 },
	{ color: "red", value: 1 },
];
// Readiness is an instantaneous signal, not proof of an incident or its duration.
const readyThresholds: Threshold[] = [
	{ color: "yellow", value: 0 },
	{ color: "green", value: 100 },
];
const neutralThresholds: Threshold[] = [{ color: "blue", value: 0 }];
const attentionThresholds: Threshold[] = [
	{ color: "gray", value: 0 },
	{ color: "yellow", value: 1 },
];
const pollAgeThresholds: Threshold[] = [
	{ color: "blue", value: 0 },
	{ color: "yellow", value: 60 },
	{ color: "red", value: 300 },
];

const selectedService = "meroppfolging-backend";
const selectedServiceText =
	controlRoomApplicationOptions.find(({ value }) => value === selectedService)
		?.text ?? selectedService;
const serviceVariable = {
	kind: "CustomVariable",
	spec: {
		allowCustomValue: false,
		current: { text: selectedServiceText, value: selectedService },
		description:
			"Velger tjeneste bare i denne fanen. Oversikten over produksjonstjenester endres ikke.",
		hide: "dontHide",
		includeAll: false,
		label: "Tjeneste",
		multi: false,
		name: "service",
		options: [],
		query: controlRoomApplicationOptions
			.map(({ text, value }) => `${text} : ${value}`)
			.join(","),
		skipUrlSync: false,
		valuesFormat: "csv",
	},
};
// Rows and auto-grid panels inherit the tab-local service variable.
const serviceCondition = (
	operator: "equals" | "matches",
	value: string,
	variable = "service",
) => ({
	kind: "ConditionalRenderingGroup",
	spec: {
		visibility: "show",
		condition: "and",
		items: [
			{
				kind: "ConditionalRenderingVariable",
				spec: { variable, operator, value },
			},
		],
	},
});
const configuredBrowserCondition = serviceCondition(
	"matches",
	`^(${configuredBrowserSurfaces.map(({ browserIdentity }) => browserIdentity.serviceName).join("|")})$`,
);
const errorCardsLayout = {
	kind: "AutoGridLayout",
	spec: {
		maxColumnCount: 3,
		columnWidthMode: "narrow",
		rowHeightMode: "custom",
		rowHeight: 106,
		items: [
			{
				kind: "AutoGridLayoutItem",
				spec: { element: { kind: "ElementReference", name: "panel-15" } },
			},
			{
				kind: "AutoGridLayoutItem",
				spec: {
					element: { kind: "ElementReference", name: "panel-40" },
					conditionalRendering: configuredBrowserCondition,
				},
			},
			{
				kind: "AutoGridLayoutItem",
				spec: {
					element: { kind: "ElementReference", name: "panel-49" },
					conditionalRendering: serviceCondition("equals", meroppfolgingBrowserService),
				},
			},
		],
	},
};
const detailSection = (
	title: string,
	content: ReturnType<typeof layoutItem>[] | typeof errorCardsLayout,
	condition?: ReturnType<typeof serviceCondition>,
) => ({
	kind: "RowsLayoutRow",
	spec: {
		title,
		collapse: false,
		hideHeader: true,
		layout: Array.isArray(content) ? { kind: "GridLayout", spec: { items: content } } : content,
		...(condition ? { conditionalRendering: condition } : {}),
	},
});
const dashboardLink = (title: string, url: string) => ({
	title,
	tooltip: "",
	type: "link",
	url,
	targetBlank: true,
	icon: "external link",
	tags: [],
	asDropdown: false,
	includeVars: false,
	keepTime: false,
});

const dinesykmeldteOutcomeLabels = {
	attempt: "Alle kall",
	good: "Vellykkede svar",
	http_4xx: "HTTP 4xx",
	technical_failure: "Feilmarkerte svar",
	unclassified: "Øvrig eller ukjent status",
};
const dinesykmeldteSeriesOverrides = (
	outcomes: Array<keyof typeof dinesykmeldteOutcomeLabels>,
) =>
	[
		["minesykmeldte", "Sykmeldte"],
		["virksomheter", "Virksomheter"],
	].flatMap(([operation, label]) =>
		outcomes.map((outcome) => ({
			matcher: { id: "byName", options: `${operation} · ${outcome}` },
			properties: [
				{
					id: "displayName",
					value: `${label} · ${dinesykmeldteOutcomeLabels[outcome]}`,
				},
			],
		})),
	);

export const buildControlRoomDashboard = (): GrafanaDashboardResource => withSourceVersion({
	apiVersion: "dashboard.grafana.app/v2",
	kind: "Dashboard",
	metadata: {
		annotations: { "grafana.app/folder": CONTROL_ROOM_FOLDER_UID },
		name: CONTROL_ROOM_UID,
	},
	spec: {
		annotations: [],
		cursorSync: "Off",
		description:
			"Produksjonsoversikt for Team eSyfo: observerte feil, omstarter, replikaer og måledata. Finn tjenesten og gå videre til APM, traces, feilgrupper eller logger.",
		editable: false,
		elements: {
			...Object.fromEntries(
				serviceNavigationGroups.map(({ id, hasTraces, hasBrowser }) => [
					`panel-${id}`,
					serviceNavigationPanel(id, hasTraces, hasBrowser),
				]),
			),
			"panel-2": statPanel({
				id: 2,
				title: "Feilmarkerte kall",
				description:
					"Antall inngående SERVER-spans markert STATUS_CODE_ERROR i valgt tidsrom. Dette er OTel-feilstatus, ikke automatisk HTTP 5xx eller bevist brukerimpact. Null vises bare når kallmetrikker finnes. Manglende HTTP-målinger vises også per tjeneste.",
				query: prometheusQuery(
					"Feilmarkerte kall",
					fleetOtelErrorCountQuery,
					"instant",
				),
				unit: "short",
				thresholds: deviationThresholds,
				decimals: 0,
			}),
			"panel-32": statPanel({
				id: 32,
				title: "Serverloggfeil",
				description:
					"Logglinjer på error, critical eller fatal fra servere og inkluderte sidecarer i valgt tidsrom. Ingen treff gir ikke bevis for komplett logging.",
				query: lokiQuery("Serverloggfeil", fleetRuntimeErrorCountQuery),
				unit: "short",
				thresholds: deviationThresholds,
				decimals: 0,
				noValue: "Ingen treff",
				links: [
					dataLink("Feilgrupper for alle tjenester", errorDashboardDataLink("$__all")),
				],
			}),
			"panel-4": statPanel({
				id: 4,
				title: "Omstarter",
				description:
					"Estimert antall containeromstarter i valgt tidsrom. Gult betyr undersøk, ikke påvist nedetid. Vanlig pod-utskifting ved deploy eller skalering teller ikke. Manglende restartmetrikker blir ikke null. Historikk og registrerte avslutningsårsaker finnes under Undersøk en tjeneste.",
				query: prometheusQuery("Omstarter", fleetRestartCountQuery, "instant"),
				unit: "short",
				thresholds: attentionThresholds,
				decimals: 0,
			}),
			"panel-5": statPanel({
				id: 5,
				title: "Replikaer ved slutt",
				description:
					"Laveste observerte klare/ønskede replikaandel ved periodens slutt. Gult kan skyldes et kort fall ved deploy eller skalering; se utviklingen for tjenesten før du konkluderer. Manglende målinger og desired=0 gir ikke null eller grønt.",
				query: prometheusQuery(
					"Laveste andel klare replikaer",
					lowestReadyRatioQuery,
					"instant",
				),
				unit: "percent",
				thresholds: readyThresholds,
				decimals: 0,
			}),
			"panel-10": fleetTablePanel(),
			"panel-38": timeSeriesPanel({
				id: 38,
				title: "Texas · feilede tokenkall per identitetstilbyder",
				description:
					"Tokenkall fra Texas som feilet med nettverksfeil eller timeout etter alle forsøk, eller med uleselig svar, per app og identitetstilbyder (TokenX, Entra ID, Maskinporten og andre) og måleintervall. Appen fikk HTTP 500 fra Texas. HTTP-feil fra identitetstilbyderen telles som UpstreamOAuthError og er ikke med. Samme utvalg som varselet TexasUpstreamFailuresAcrossApps. Den første feilen i en pod kan mangle i grafen fordi increase() ikke ser første måling i en ny serie; varselet teller den. Varselet går først når minst tre apper har feil mot samme identitetstilbyder. Ingen data betyr ingen registrerte feil eller manglende måling.",
				query: prometheusQuery(
					"Feilede tokenkall",
					texasUpstreamFailuresByServiceQuery,
					"range",
					"{{service_name}} · {{identity_provider}}",
				),
				unit: "short",
				thresholds: neutralThresholds,
				links: [dataLink("Runbook", TEXAS_RUNBOOK_URL)],
			}),
			"panel-39": timeSeriesPanel({
				id: 39,
				title: "Texas · nye forsøk mot identitetstilbyder",
				description:
					"Logglinjer «retrying upstream request» fra Texas-sidecaren per app og måleintervall. Gjelder alle identitetstilbydere, fordi Texas ikke logger URL ved HTTP-feil fra upstream. Et nytt forsøk er ikke en feil for appen; neste forsøk kan ha lyktes. Bruk panelet som tidlig tegn og for å avgrense berørte apper.",
				query: lokiQuery(
					"Nye forsøk",
					texasRetriesByServiceQuery,
					"range",
					"{{service_name}}",
				),
				unit: "short",
				thresholds: neutralThresholds,
				links: [dataLink("Runbook", TEXAS_RUNBOOK_URL)],
			}),
			"panel-12": timeSeriesPanel({
				id: 12,
				title: "Kall per sekund",
				description:
					"Inbound SERVER-spans for valgt tjeneste. Bakgrunnstjenester vurderes med kø- og jobbsignaler, ikke HTTP-målinger.",
				query: prometheusQuery(
					"Kall per sekund",
					requestRateByServiceQuery,
					"range",
					"{{service_name}}",
				),
				unit: "reqps",
				thresholds: neutralThresholds,
				fieldLinks: traceLinks(SERVICE_VARIABLE),
			}),
			"panel-13": timeSeriesPanel({
				id: 13,
				title: "Andel feilmarkerte kall",
				description:
					"Andel inbound SERVER-spans med OTel-feilstatus STATUS_CODE_ERROR. Null vises bare med observert trafikk. Ingen trafikk eller manglende måling gir Ukjent; dette er ikke en vedtatt SLO-grense.",
				query: prometheusQuery(
					"Andel kall med feil",
					errorRatioByServiceQuery,
					"range",
					"{{service_name}}",
				),
				unit: "percent",
				thresholds: neutralThresholds,
				fieldLinks: traceLinks(SERVICE_VARIABLE),
			}),
			"panel-14": timeSeriesPanel({
				id: 14,
				title: "Svartid · 95-persentil",
				description:
					"95 prosent av observerte inbound SERVER-spans er raskere enn denne tiden. Gjelder bare valgt tjeneste, ikke hele flåten. Manglende trafikk gir Ukjent. Ingen generell SLO-grense.",
				query: prometheusQuery(
					"Svartid P95",
					p95ByServiceQuery,
					"range",
					"{{service_name}}",
				),
				unit: "s",
				thresholds: neutralThresholds,
				fieldLinks: traceLinks(SERVICE_VARIABLE),
			}),
			"panel-15": statPanel({
				id: 15,
				title: "Serverloggfeil",
				description:
					"Antall serverlogglinjer på error, critical eller fatal for tjenesten i valgt tidsrom. Klikk tallet for å lese hendelsene. Ingen treff gir ikke bevis for komplett logging.",
				query: lokiQuery("Serverloggfeil", runtimeErrorCountQuery),
				unit: "short",
				thresholds: deviationThresholds,
				decimals: 0,
				noValue: "Ingen treff",
				dataLinks: [
					servicePanelLink("Vis serverhendelser", SERVICE_VARIABLE, 44),
				],
				links: [
					dataLink("Les serverlogger", serviceLogsLink(SERVICE_VARIABLE)),
				],
			}),
			"panel-44": serviceErrorEventsPanel(),
			"panel-45": serviceRawEventPanel(),
			"panel-46": serviceLogsPanel(),
			"panel-40": statPanel({
				id: 40,
				title: "Nettleserfeil",
				description:
					"Antall Faro-unntak med bekreftet produksjonsmiljø i valgt tidsrom. Klikk tallet for feilgruppene rett nedenfor. Ingen treff kan også skyldes manglende nettlesertelemetri.",
				query: lokiQuery("Nettleserfeil", selectedBrowserErrorCountQuery),
				unit: "short",
				thresholds: deviationThresholds,
				decimals: 0,
				noValue: "Ingen treff",
				dataLinks: [
					servicePanelLink("Vis nettleserfeil", SERVICE_VARIABLE, 50),
				],
			}),
			"panel-50": tablePanel({
				id: 50,
				title: `Nettleserfeil i produksjon · ${SERVICE_VARIABLE}`,
				description: "Fordeling av hendelsene i nettleserkortet for valgt tidsrom. Les hendelser viser meldingene i én gruppe. I NAIS Issues kan du velge Browser for å se stacktraces og berørte økter.",
				refId: "Nettlesergrupper",
				expr: selectedBrowserGroupsQuery,
				renameByName: {},
				displayNames: {
					browser_group: "Feilgruppe",
					browser_type_display: "JavaScript-type",
					action: "Detaljer",
				},
				indexByName: { browser_group: 0, browser_type_display: 1, "Value #Nettlesergrupper": 2, action: 3 },
				actionLinks: [dataLink("Les hendelser", lokiExploreDataLink(selectedBrowserGroupMessagesQuery))],
				panelLinks: [dataLink("Åpne NAIS Issues", apmDataLink(SERVICE_VARIABLE, "prod", "issues"))],
				widths: { browser_type_display: 180, action: 132 },
			}),
			"panel-49": statPanel({
				id: 49,
				title: "Nettleserfeil · ukjent miljø",
				description:
					"Mer oppfølging sender nettleserhendelser uten team- og miljømetadata. Her vises Faro-unntak som ikke kan tilordnes et miljø. Produksjonstallet vises separat. Klikk tallet for å se feiltypene i valgt tidsrom.",
				query: lokiQuery("Ukjent miljø", meroppfolgingUnknownBrowserCountQuery),
				unit: "short",
				thresholds: neutralThresholds,
				decimals: 0,
				noValue: "Ingen treff",
				dataLinks: [
					dataLink(
						"Vis nettleserfeil med ukjent miljø",
						`/d/${ERROR_DASHBOARD_UID}?orgId=1&viewPanel=panel-5&var-browser_app=${meroppfolgingBrowserService}&var-browser_environment=ukjent&from=${FROM}&to=${TO}`,
					),
				],
			}),
			"panel-37": timeSeriesPanel({
				id: 37,
				title: "Klare replikaer over tid",
				description:
					"Andel klare av ønskede replikaer. Et kort fall kan skyldes deploy eller skalering; vedvarende mangel krever undersøkelse. Ikke en incident- eller deploydetektor. desired=0 og manglende målinger blir ikke null eller grønt.",
				query: prometheusQuery(
					"Klare replikaer",
					selectedReadyRatioQuery,
					"range",
					"{{deployment}}",
				),
				unit: "percent",
				thresholds: readyThresholds,
				fieldLinks: [
					servicePanelLink(
						"Vis podder og avslutningsårsaker",
						SERVICE_VARIABLE,
						36,
					),
				],
			}),
			"panel-36": podDiagnosticsPanel(),
			"panel-33": statPanel({
				id: 33,
				title: "Kafka · tid siden poll ved periodeslutt",
				description:
					"Ved periodens slutt: sekunder siden Kafka-klientens siste poll()-kall per pod i syfo-oppfolgingsplan-backend. Under 60 sekunder er nøytralt, 60–300 gult og minst 300 rødt. IKKE POLLET er verdien -1 før første poll, ikke bevis på feil under oppstart. Signalet beviser ikke null lag eller ende-til-ende-leveranse. No data er Ukjent.",
				query: prometheusQuery(
					"Tid siden poll",
					sykmeldingConsumerPollAgeByPodQuery,
					"instant",
					"{{pod}}",
				),
				unit: "s",
				thresholds: pollAgeThresholds,
				decimals: 0,
				mappings: [
					{
						options: { "-1": { color: "yellow", text: "Ikke pollet" } },
						type: "value",
					},
				],
				links: [
					dataLink("Køer og jobber", PIPELINE_RUNBOOK_URL),
				],
			}),
			"panel-34": statPanel({
				id: 34,
				title: "Sykmeldinger · kø ved periodeslutt",
				description:
					"Ved periodens slutt: samlet committed lag for consumer group syfo-oppfolgingsplan-backend-sykmeldingsperiode-v2 på teamsykmelding.syfo-sendt-sykmelding. Null betyr ingen observert transportbacklog ved siste scrape, ikke bevist korrekt behandling. Positiv lag kan være kortvarig. Manglende måling er Ukjent.",
				query: prometheusQuery(
					"Meldinger bak",
					sykmeldingConsumerCommittedLagQuery,
					"instant",
				),
				unit: "short",
				thresholds: neutralThresholds,
				decimals: 0,
				links: [
					dataLink("Køer og jobber", PIPELINE_RUNBOOK_URL),
				],
			}),
			"panel-25": timeSeriesPanel({
				id: 25,
				title: "budstikka.v1 · største partisjonslag",
				description:
					"Største observerte lag for en partisjon på team-esyfo.budstikka.v1, på tvers av Kafka-klienter. Ikke summen av meldinger bak, Budstikkas interne leveringskø eller bevis på at mottakeren har fått varselet. Kortvarig lag er ikke alene en driftsfeil.",
				query: prometheusQuery(
					"Meldinger bak",
					budstikkaLagQuery,
					"range",
					"{{topic}}",
				),
				unit: "short",
				thresholds: neutralThresholds,
				links: diagnosticLinks(
					BUDSTIKKA_RUNBOOK_URL,
					"https://github.com/navikt/team-esyfo/issues/219",
				),
				fieldLinks: diagnosticLinks(
					BUDSTIKKA_RUNBOOK_URL,
					"https://github.com/navikt/team-esyfo/issues/219",
				),
			}),
			"panel-26": timeSeriesPanel({
				id: 26,
				title: "Sykmeldinger · deserialiseringsfeil",
				description:
					"Observerte deserialiseringsfeil per sekund. Legacy-telleren skiller ikke terminalt avviste meldinger fra gjentatte forsøk. Bruk runbooken før restart eller ny behandling; ikke les dette som antall tapte meldinger.",
				query: prometheusQuery(
					"Deserialiseringsfeil",
					deserializationRateQuery,
					"range",
					"observerte deserialiseringsfeil",
				),
				unit: "ops",
				thresholds: neutralThresholds,
				links: diagnosticLinks(
					DESERIALIZATION_RUNBOOK_URL,
					"https://github.com/navikt/syfo-oppfolgingsplan-backend/issues/449",
				),
				fieldLinks: diagnosticLinks(
					DESERIALIZATION_RUNBOOK_URL,
					"https://github.com/navikt/syfo-oppfolgingsplan-backend/issues/449",
				),
			}),
			"panel-23": statPanel({
				id: 23,
				title: "esyfovarsel-job · feilet kjøring",
				description:
					"Den separate jobben esyfovarsel-job starter behandling i esyfovarsel. Viser om jobben hadde Kubernetes-tilstanden Failed=True i valgt tidsrom. 0 betyr ingen true-tilstand i observerte serier, ikke bevist vellykket eller forventet kjøring. Manglende Job-metrikk gir Ukjent.",
				query: prometheusQuery("Feilet kjøring", jobFailureQuery, "instant"),
				unit: "short",
				thresholds: deviationThresholds,
				decimals: 0,
				mappings: [
					{
						type: "value",
						options: {
							"0": { color: "gray", text: "Ingen observert" },
							"1": { color: "red", text: "Feilet kjøring" },
						},
					},
				],
				links: [
					dataLink("Jobbens logger", runtimeLogsDataLink("esyfovarsel-job")),
					dataLink("Køer og jobber", PIPELINE_RUNBOOK_URL),
				],
			}),
			"panel-30": timeSeriesPanel({
				id: 30,
				title: "Dine sykmeldte · kall og vellykkede svar",
				description:
					"Produksjonstrafikk på GET /api/minesykmeldte og GET /api/virksomheter. attempt viser alle observerte kall; good er 2xx uten OTel-feilstatus. Ingen trafikk er ikke bevist feil. Dette er diagnostikk, ikke en vedtatt SLI eller SLO.",
				query: prometheusQuery(
					"Kall og vellykkede svar",
					dinesykmeldteTrafficRateQuery,
					"range",
					"{{operation}} · {{outcome}}",
				),
				unit: "reqps",
				thresholds: neutralThresholds,
				fieldLinks: traceLinks("dinesykmeldte-backend"),
				overrides: dinesykmeldteSeriesOverrides(["attempt", "good"]),
			}),
			"panel-31": timeSeriesPanel({
				id: 31,
				title: "Dine sykmeldte · avvikende svar",
				description:
					"De samme to rutene: http_4xx er ikke kalt forventet, fordi tekniske introspeksjonsfeil kan maskeres som 401. technical_failure er 5xx eller OTel-feilstatus; unclassified dekker øvrige svar og manglende HTTP-status. Manglende serier blir ikke null.",
				query: prometheusQuery(
					"Avvikende svar",
					dinesykmeldteDeviationRateQuery,
					"range",
					"{{operation}} · {{outcome}}",
				),
				unit: "reqps",
				thresholds: neutralThresholds,
				links: [
					dataLink(
						"HTTP-utfall",
						"https://github.com/navikt/dinesykmeldte-backend/issues/729",
					),
				],
				fieldLinks: traceLinks("dinesykmeldte-backend"),
				overrides: dinesykmeldteSeriesOverrides([
					"http_4xx",
					"technical_failure",
					"unclassified",
				]),
			}),
			"panel-27": timeSeriesPanel({
				id: 27,
				title: "Møtebehov · tilgjengelige replikaer",
				description:
					"Available/desired for syfomotebehov. Available har Kubernetes' krav om minimumstid klar og er ikke det samme som ready. Et kort fall kan skyldes utrulling. desired=0 og manglende måling blir ikke null eller grønt.",
				query: prometheusQuery(
					"Tilgjengelige replikaer",
					motebehovAvailableRatioQuery,
					"range",
					"{{deployment}}",
				),
				unit: "percent",
				thresholds: readyThresholds,
				links: diagnosticLinks(
					MOTEBEHOV_RUNBOOK_URL,
					"https://github.com/navikt/syfomotebehov/issues/753",
				),
			}),
		},
		layout: {
			kind: "TabsLayout",
			spec: {
				tabs: [
					{
						kind: "TabsLayoutTab",
						spec: {
							title: "Oversikt",
							layout: {
								kind: "GridLayout",
								spec: {
									items: [
										layoutItem("panel-2", 0, 0, 6, 4),
										layoutItem("panel-32", 6, 0, 6, 4),
										layoutItem("panel-4", 12, 0, 6, 4),
										layoutItem("panel-5", 18, 0, 6, 4),
										layoutItem(
											"panel-10",
											0,
											4,
											24,
											controlRoomApplications.length + 2,
										),
										layoutItem(
											"panel-38",
											0,
											controlRoomApplications.length + 6,
											12,
											7,
										),
										layoutItem(
											"panel-39",
											12,
											controlRoomApplications.length + 6,
											12,
											7,
										),
									],
								},
							},
						},
					},
					{
						kind: "TabsLayoutTab",
						spec: {
							title: SERVICE_TAB_TITLE,
							variables: [serviceVariable, ...serviceRawEventVariables(), hiddenLogVariable(serviceLogScope)],
							layout: {
								kind: "RowsLayout",
								spec: {
									rows: [
										...serviceNavigationGroups.map(({ id, applications }) =>
											detailSection(
												"APM og traces",
												[layoutItem(`panel-${id}`, 0, 0, 24, 2)],
												serviceCondition("matches", applicationRegex(applications)),
											),
										),
										detailSection("Feil", errorCardsLayout),
										detailSection(
											"Nettleserhendelser",
											[layoutItem("panel-50", 0, 0, 24, 7)],
											configuredBrowserCondition,
										),
										detailSection("Serverhendelser", [
											layoutItem("panel-44", 0, 0, 24, 9),
										]),
										detailSection(
											"Original logghendelse",
											[layoutItem("panel-45", 0, 0, 24, 10)],
											serviceCondition(
												"matches",
												"^[0-9]{16,20}$",
												"raw_event_nanos",
											),
										),
										detailSection(
											"Serverlogger",
											[layoutItem("panel-46", 0, 0, 24, 10)],
											serviceCondition("matches", serviceLogScopePattern, serviceLogScope),
										),
										detailSection("Podder", [
											layoutItem("panel-36", 0, 0, 24, 9),
										]),
										detailSection(
											"HTTP",
											[
												layoutItem("panel-12", 0, 0, 8, 7),
												layoutItem("panel-13", 8, 0, 8, 7),
												layoutItem("panel-14", 16, 0, 8, 7),
											],
											serviceCondition(
												"matches",
												`^(${controlRoomServerApplications.map(({ runtime }) => runtime.name).join("|")})$`,
											),
										),
										detailSection("Runtime", [
											layoutItem("panel-37", 0, 0, 24, 7),
										]),
										detailSection(
											"Sykmeldinger",
											[
												layoutItem("panel-33", 0, 0, 12, 5),
												layoutItem("panel-34", 12, 0, 12, 5),
												layoutItem("panel-26", 0, 5, 24, 7),
											],
											serviceCondition(
												"equals",
												"syfo-oppfolgingsplan-backend",
											),
										),
										detailSection(
											"Budstikka",
											[layoutItem("panel-25", 0, 0, 24, 7)],
											serviceCondition("equals", "syfo-budstikka"),
										),
										detailSection(
											"Varslingsjobb",
											[layoutItem("panel-23", 0, 0, 24, 4)],
											serviceCondition("equals", "esyfovarsel"),
										),
										detailSection(
											"Dine sykmeldte",
											[
												layoutItem("panel-30", 0, 0, 12, 7),
												layoutItem("panel-31", 12, 0, 12, 7),
											],
											serviceCondition("equals", "dinesykmeldte-backend"),
										),
										detailSection(
											"Møtebehov",
											[layoutItem("panel-27", 0, 0, 24, 6)],
											serviceCondition("equals", "syfomotebehov"),
										),
									],
								},
							},
						},
					},
				],
			},
		},
		links: [
			dashboardLink(
				"Runbooks",
				"https://navikt.github.io/team-esyfo/utvikling/observability/runbooks/",
			),
			dashboardLink("Om målingene", CONTROL_ROOM_GUIDE_URL),
		],
		liveNow: false,
		preload: false,
		tags: ["team-esyfo", "control-room", "observability", "managed-as-code"],
		timeSettings: {
			autoRefresh: "2m",
			autoRefreshIntervals: ["30s", "1m", "2m", "5m", "15m", "30m", "1h"],
			fiscalYearStartMonth: 0,
			from: "now-1h",
			hideTimepicker: false,
			to: "now",
			timezone: "browser",
		},
		title: "Team eSyfo · Kontrollrom",
		variables: [],
	},
});

export const serializeControlRoomDashboard = () =>
	`${JSON.stringify(buildControlRoomDashboard(), null, 2)}\n`;

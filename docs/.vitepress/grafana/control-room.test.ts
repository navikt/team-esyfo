import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { runtimeInventory } from "../runtime/inventory.ts";
import { buildErrorDashboard } from "./error-drilldown.ts";
import { isCurrentLifecycle } from "../runtime/lifecycle.ts";
import {
	AVAILABLE_REPLICAS_METRIC,
	apmDataLink,
	BUDSTIKKA_LAG_METRIC,
	budstikkaLagQuery,
	browserScopeByServiceQuery,
	buildControlRoomDashboard,
	CONTROL_ROOM_FOLDER_UID,
	CONTROL_ROOM_UID,
	DESERIALIZATION_ERROR_METRIC,
	DESIRED_REPLICAS_METRIC,
	deserializationRateQuery,
	dinesykmeldteDeviationRateQuery,
	dinesykmeldteOutcomeRateQuery,
	dinesykmeldteTrafficRateQuery,
	errorDashboardDataLink,
	errorRatioByServiceQuery,
	expectedScopeVectorQuery,
	expectedServerScopeVectorQuery,
	fleetOtelErrorCountQuery,
	fleetRestartCountQuery,
	fleetRuntimeErrorCountQuery,
	httpErrorCountQuery,
	httpErrorRatioQuery,
	JOB_FAILED_METRIC,
	jobFailureQuery,
	KAFKA_CONSUMER_GROUP_TOPIC_LAG_METRIC,
	KAFKA_CONSUMER_LAST_POLL_METRIC,
	lowestReadyRatioQuery,
	motebehovAvailableRatioQuery,
	otelErrorsByServiceQuery,
	p95ByServiceQuery,
	p95LatencyQuery,
	podTerminationReasonQuery,
	READY_REPLICAS_METRIC,
	RESTARTS_METRIC,
	readyRatioByServiceQuery,
	requestCountQuery,
	requestRateByServiceQuery,
	requestsByServiceQuery,
	restartCountQuery,
	restartsByServiceQuery,
	runtimeErrorCountQuery,
	runtimeErrorsByServiceQuery,
	runtimeLogsDataLink,
	SERVICE_TAB_TITLE,
	SPAN_CALLS_METRIC,
	SPAN_LATENCY_METRIC,
	selectedReadyRatioQuery,
	serializeControlRoomDashboard,
	serviceInvestigationDataLink,
	serviceLogsLink,
	sykmeldingConsumerCommittedLagQuery,
	sykmeldingConsumerPollAgeByPodQuery,
	TEXAS_ERRORS_METRIC,
	telemetryAgeByServiceQuery,
	telemetryStateByServiceQuery,
	texasRetriesByServiceQuery,
	texasUpstreamFailuresByServiceQuery,
} from "./control-room.ts";
import {
	CONTROL_ROOM_BASELINE_AS_OF,
	controlRoomApplicationOptions,
	controlRoomApplicationRegex,
	controlRoomApplications,
	controlRoomBrowserSurfaces,
	controlRoomServerApplications,
	controlRoomSunsetApplications,
	controlRoomTraceApplications,
	DESERIALIZATION_RUNBOOK_URL,
	MOTEBEHOV_RUNBOOK_URL,
	PIPELINE_RUNBOOK_URL,
	RUNTIME_RUNBOOK_URL,
	TEXAS_RUNBOOK_URL,
} from "./control-room-scope.ts";
import {
	browserErrorsByServiceQuery,
	meroppfolgingUnknownBrowserCountQuery,
	selectedBrowserErrorCountQuery,
	selectedBrowserGroupsQuery,
} from "./control-room-logql.ts";
import {
	grafanaVariable,
	LOKI_DATASOURCE_UID,
	MIMIR_DATASOURCE_UID,
} from "./dashboard-kit.ts";

const objects = (value: unknown): Array<Record<string, unknown>> => {
	if (!value || typeof value !== "object") return [];
	if (Array.isArray(value)) return value.flatMap(objects);
	const record = value as Record<string, unknown>;
	return [record, ...Object.values(record).flatMap(objects)];
};
const values = (value: unknown, key: string): unknown[] =>
	objects(value)
		.filter((record) => key in record)
		.map((record) => record[key]);
const expressions = (value: unknown) => values(value, "expr") as string[];

type Item = {
	spec: {
		conditionalRendering?: never;
		element: { name: string };
		x: number;
		y: number;
		width: number;
		height: number;
	};
};
type Variable = {
	kind: string;
	spec: {
		name: string;
		label: string;
		query: string;
		current: { text: string; value: string };
		multi: boolean;
		includeAll: boolean;
		skipUrlSync: boolean;
	};
};
type Condition = {
	kind: string;
	spec: {
		visibility: string;
		condition: string;
		items: Array<{
			kind: string;
			spec: { variable: string; operator: string; value: string };
		}>;
	};
};
type AutoItem = {
	spec: { element: { name: string }; conditionalRendering?: Condition };
};
type Row = {
	kind: string;
	spec: {
		title: string;
		collapse: boolean;
		hideHeader: boolean;
		layout:
			| { kind: "GridLayout"; spec: { items: Item[] } }
			| { kind: "AutoGridLayout"; spec: { items: AutoItem[]; maxColumnCount: number } };
		variables?: Variable[];
		conditionalRendering?: Condition;
	};
};
type Tab = {
	kind: string;
	spec: {
		title: string;
		variables?: Variable[];
		layout: { kind: string; spec: { items?: Item[]; rows?: Row[] } };
	};
};
type Panel = {
	spec: {
		id: number;
		title: string;
		description: string;
		data: {
			spec: {
				queries: Array<{ spec: { refId: string } }>;
				transformations: Array<{
					group: string;
					spec: { options: Record<string, unknown> };
				}>;
			};
		};
		vizConfig: {
			group: string;
			spec: {
				fieldConfig: {
					defaults: Record<string, unknown>;
					overrides: Array<{
						matcher: { id: string; options: string };
						properties: Array<{ id: string; value: unknown }>;
					}>;
				};
				options: Record<string, unknown>;
			};
		};
	};
};
const panels = () =>
	buildControlRoomDashboard().spec.elements as Record<string, Panel>;
const tabs = () =>
	(
		buildControlRoomDashboard().spec.layout as {
			kind: string;
			spec: { tabs: Tab[] };
		}
	).spec.tabs;
const detailRows = () => {
	const rows = tabs()[1].spec.layout.spec.rows;
	assert.ok(rows);
	return rows;
};
const overviewItems = () => {
	const items = tabs()[0].spec.layout.spec.items;
	assert.ok(items);
	return items;
};
const selectedQueries = [
	requestCountQuery,
	httpErrorCountQuery,
	httpErrorRatioQuery,
	p95LatencyQuery,
	requestRateByServiceQuery,
	errorRatioByServiceQuery,
	p95ByServiceQuery,
	telemetryAgeByServiceQuery,
	runtimeErrorCountQuery,
	restartCountQuery,
	selectedReadyRatioQuery,
	podTerminationReasonQuery,
];
const fleetQueries = [
	fleetOtelErrorCountQuery,
	fleetRestartCountQuery,
	requestsByServiceQuery,
	otelErrorsByServiceQuery,
	runtimeErrorsByServiceQuery,
	restartsByServiceQuery,
	readyRatioByServiceQuery,
	telemetryStateByServiceQuery,
	lowestReadyRatioQuery,
	texasUpstreamFailuresByServiceQuery,
	texasRetriesByServiceQuery,
];

test("bevarer identitet, produksjon og verifiserte datakilder", () => {
	const dashboard = buildControlRoomDashboard();
	assert.equal(CONTROL_ROOM_UID, "team-esyfo-kontrollrom");
	assert.equal(CONTROL_ROOM_FOLDER_UID, "K-1b-N_4k");
	assert.equal(dashboard.metadata.name, CONTROL_ROOM_UID);
	assert.equal(
		dashboard.metadata.annotations["grafana.app/folder"],
		CONTROL_ROOM_FOLDER_UID,
	);
	assert.equal(dashboard.spec.title, "Team eSyfo · Kontrollrom");
	const queries = objects(dashboard).filter(({ kind }) => kind === "DataQuery");
	assert.ok(queries.length > 20);
	for (const query of queries) {
		const datasource = query.datasource as { name: string };
		const spec = query.spec as {
			expr: string;
			instant?: boolean;
			range?: boolean;
		};
		const browserQuery = [
			browserErrorsByServiceQuery,
			selectedBrowserErrorCountQuery,
			selectedBrowserGroupsQuery,
		].includes(spec.expr);
		const unknownBrowserQuery = spec.expr === meroppfolgingUnknownBrowserCountQuery;
		if (unknownBrowserQuery) {
			assert.match(spec.expr, /browser_environment="ukjent"/);
		} else if (browserQuery) {
			assert.match(spec.expr, /browser_environment="prod-gcp"/);
		} else if (spec.expr !== browserScopeByServiceQuery) {
			assert.match(spec.expr, /k8s_cluster_name="prod"/);
		}
		if (query.group === "prometheus") {
			assert.equal(datasource.name, MIMIR_DATASOURCE_UID);
			assert.equal(typeof spec.instant, "boolean");
			assert.equal(typeof spec.range, "boolean");
			assert.notEqual(spec.instant, spec.range);
		} else {
			assert.equal(query.group, "loki");
			assert.equal(datasource.name, LOKI_DATASOURCE_UID);
			if (!browserQuery && !unknownBrowserQuery)
				assert.match(spec.expr, /service_namespace="team-esyfo"/);
			assert.ok(!spec.expr.includes("$__rate_interval"));
		}
	}
});

test("holder alle operative produksjonstjenester synlige uten avviklede ressurser", () => {
	assert.equal(CONTROL_ROOM_BASELINE_AS_OF, "2026-08-28");
	assert.deepEqual(
		controlRoomApplications,
		runtimeInventory.applications.filter(
			({ lifecycle, runtime }) =>
				isCurrentLifecycle(lifecycle) && runtime.cluster === "prod-gcp",
		),
	);
	assert.equal(controlRoomApplications.length, 25);
	assert.equal(controlRoomServerApplications.length, 23);
	assert.ok(
		controlRoomServerApplications.some(
			({ runtime }) => runtime.name === "esyfo-pdfgen",
		),
	);
	assert.equal(controlRoomSunsetApplications.length, 0);
	for (const { runtime } of controlRoomApplications) {
		assert.ok(expectedScopeVectorQuery.includes(runtime.name));
		assert.ok(new RegExp(controlRoomApplicationRegex).test(runtime.name));
	}
	for (const retired of [
		"syfooppdfgen",
		"syfooppfolgingsplanservice",
		"syfooppfolgingsplanservice-redis",
		"syfooppfolgingsplanservice-redisexporter",
	]) {
		assert.ok(!expectedScopeVectorQuery.includes(retired));
		assert.ok(
			runtimeInventory.applications.some(
				({ runtime, lifecycle }) =>
					runtime.name === retired && lifecycle.state === "retired",
			),
		);
	}
	for (const excluded of [
		"dulting-studio",
		"syfojanitor-backend",
		"syfojanitor-frontend",
		"teamsykefravr",
	]) {
		assert.ok(!expectedScopeVectorQuery.includes(excluded));
	}
	for (const worker of ["esyfovarsel", "syfo-budstikka"]) {
		assert.ok(expectedScopeVectorQuery.includes(worker));
		assert.ok(!expectedServerScopeVectorQuery.includes(worker));
	}
});

test("har ingen globale filtre og avgrenser tjenestevelgeren til detaljfanen", () => {
	const dashboard = buildControlRoomDashboard();
	assert.deepEqual(dashboard.spec.variables, []);
	assert.ok(
		!serializeControlRoomDashboard().includes(grafanaVariable("scope:raw")),
	);
	const [overview, detail] = tabs();
	assert.equal(overview.spec.variables, undefined);
	assert.equal(detail.spec.title, SERVICE_TAB_TITLE);
	assert.equal(detail.spec.variables?.length, 5);
	const variable = detail.spec.variables?.[0];
	assert.equal(variable?.spec.name, "service");
	assert.equal(variable?.spec.label, "Tjeneste");
	assert.equal(variable?.spec.multi, false);
	assert.equal(variable?.spec.includeAll, false);
	assert.equal(variable?.spec.skipUrlSync, false);
	const options = variable?.spec.query.split(",").map((entry) => {
		const [text, value] = entry.split(" : ");
		assert.ok(text && value);
		return { text, value };
	});
	assert.deepEqual(options, controlRoomApplicationOptions);
	assert.ok(
		controlRoomApplicationOptions.some(
			(option) =>
				option.value === variable?.spec.current.value &&
				option.text === variable?.spec.current.text,
		),
	);
	assert.equal(
		objects(dashboard).filter(({ kind }) => kind === "CustomVariable").length,
		5,
	);
	for (const item of overviewItems())
		assert.ok(
			expressions(panels()[item.spec.element.name]).every(
				(q) => !/\$\{service:(raw|doublequote)\}/.test(q),
			),
		);
	for (const row of detailRows()) {
		assert.equal(row.spec.variables, undefined);
		const condition = row.spec.conditionalRendering?.spec.items[0].spec;
		for (const item of row.spec.layout.spec.items) {
			if (condition?.operator === "equals") continue;
			assert.ok(
				expressions(panels()[item.spec.element.name]).every((q) =>
					/\$\{service:(raw|doublequote)\}/.test(q),
				),
			);
		}
	}
	for (const expression of selectedQueries)
		assert.ok(expression.includes(grafanaVariable("service:raw")));
	for (const expression of fleetQueries) {
		assert.ok(!expression.includes(grafanaVariable("service:raw")));
		assert.ok(!expression.includes(grafanaVariable("scope:raw")));
	}
});

test("viser fire felles oversiktskort og tjenestetabellen som standard", () => {
	assert.equal(
		(buildControlRoomDashboard().spec.layout as { kind: string }).kind,
		"TabsLayout",
	);
	assert.deepEqual(
		tabs().map(({ spec }) => spec.title),
		["Oversikt", SERVICE_TAB_TITLE],
	);
	assert.deepEqual(
		overviewItems().map(({ spec }) => spec.element.name),
		[
			"panel-2",
			"panel-32",
			"panel-4",
			"panel-5",
			"panel-10",
			"panel-38",
			"panel-39",
		],
	);
	assert.equal(overviewItems()[4].spec.y, 4);
	for (const id of ["panel-2", "panel-32", "panel-4"]) {
		assert.equal(
			panels()[id].spec.vizConfig.spec.fieldConfig.defaults.unit,
			"short",
		);
	}
	for (const id of ["panel-3", "panel-6", "panel-7"])
		assert.equal(panels()[id], undefined);
	assert.ok(
		overviewItems().every(
			({ spec }) => panels()[spec.element.name].spec.vizConfig.group !== "text",
		),
	);
	const serialized = serializeControlRoomDashboard();
	for (const text of [
		"BLOCKED",
		"IKKE DEFINERT",
		"Pagerkandidater",
		"Kjente gap",
	])
		assert.ok(!serialized.includes(text));
});

const visibleForService = (condition: Condition | undefined, service: string) => {
	if (!condition) return true;
	assert.equal(condition.kind, "ConditionalRenderingGroup");
	assert.equal(condition.spec.visibility, "show");
	assert.equal(condition.spec.condition, "and");
	assert.equal(condition.spec.items.length, 1);
	const rule = condition.spec.items[0];
	if (["raw_event_nanos", "server_log_source"].includes(rule.spec.variable)) return false;
	assert.equal(rule.kind, "ConditionalRenderingVariable");
	assert.equal(rule.spec.variable, "service");
	assert.ok(["equals", "matches"].includes(rule.spec.operator));
	return rule.spec.operator === "equals"
		? service === rule.spec.value
		: new RegExp(rule.spec.value).test(service);
};

test("viser HTTP etter inventarkontrakt og særdiagnostikk bare for riktig eier", () => {
	const ownerPanels: Record<string, string[]> = {
		"syfo-oppfolgingsplan-backend": ["panel-33", "panel-34", "panel-26"],
		"syfo-budstikka": ["panel-25"],
		esyfovarsel: ["panel-23"],
		"dinesykmeldte-backend": ["panel-30", "panel-31"],
		syfomotebehov: ["panel-27"],
	};
	for (const { runtime } of controlRoomApplications) {
		const visible: string[] = [];
		for (const row of detailRows()) {
			assert.equal(row.spec.collapse, false);
			assert.equal(row.spec.hideHeader, true);
			if (!visibleForService(row.spec.conditionalRendering, runtime.name)) continue;
			for (const item of row.spec.layout.spec.items) {
				const condition = item.spec.conditionalRendering;
				if (visibleForService(condition, runtime.name)) visible.push(item.spec.element.name);
			}
		}
		const expectsHttp = controlRoomServerApplications.some(
			(app) => app.runtime.name === runtime.name,
		);
		assert.deepEqual(
			visible.sort(),
			[
				...detailRows()
					.filter(({ spec }) => spec.title === "APM og traces" && visibleForService(spec.conditionalRendering, runtime.name))
					.map(({ spec }) => spec.layout.spec.items[0].spec.element.name),
				"panel-15",
				"panel-37",
				"panel-36",
				"panel-44",
				...(controlRoomBrowserSurfaces.some(
					(s) =>
						s.browserIdentity.serviceName === runtime.name &&
						s.currentImplementation.state === "configured",
				)
					? ["panel-40", "panel-50"]
					: []),
				...(expectsHttp ? ["panel-12", "panel-13", "panel-14"] : []),
				...(runtime.name === "meroppfolging-frontend" ? ["panel-49"] : []),
				...(ownerPanels[runtime.name] ?? []),
			].sort(),
			runtime.name,
		);
	}
});

test("viser APM-oversikt og ufiltrert søk etter traces øverst for valgt produksjonstjeneste", () => {
	const rows = detailRows();
	assert.equal(rows[0].spec.title, "APM og traces");
	const navigation = rows.filter(({ spec }) => spec.title === "APM og traces");
	const traceNames = new Set(
		controlRoomTraceApplications.map(({ runtime }) => runtime.name),
	);
	for (const name of ["syfo-budstikka", "esyfovarsel", "esyfo-pdfgen"]) {
		assert.ok(traceNames.has(name));
	}
	for (const { runtime } of controlRoomApplications) {
		const selected = navigation.filter((row) =>
			visibleForService(row.spec.conditionalRendering, runtime.name),
		);
		assert.equal(selected.length, 1, runtime.name);
		const panel = panels()[selected[0].spec.layout.spec.items[0].spec.element.name].spec;
		assert.equal(panel.vizConfig.group, "text");
		assert.equal(panel.vizConfig.spec.options.mode, "markdown");
		assert.deepEqual(panel.data.spec.queries, []);
		const content = String(panel.vizConfig.spec.options.content)
			.replaceAll(grafanaVariable("service:raw"), runtime.name)
			.replaceAll(grafanaVariable("__from"), "1700000000000")
			.replaceAll(grafanaVariable("__to"), "1700003600000");
		const links = [...content.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
		const traces = traceNames.has(runtime.name);
		const browser = controlRoomBrowserSurfaces.some((s) =>
			s.browserIdentity.serviceName === runtime.name && s.currentImplementation.state === "configured"
		);
		assert.deepEqual(
			links.map(([, label]) => label),
			["Åpne NAIS APM", ...(traces ? ["Se alle traces"] : []), ...(browser ? ["Åpne NAIS Issues"] : [])],
		);
		for (const [, label, href] of links) {
			const url = new URL(href, "https://grafana.nav.cloud.nais.io");
			assert.equal(url.pathname, `/a/nais-apm-app/services/team-esyfo/${runtime.name}`);
			assert.deepEqual(Object.fromEntries(url.searchParams), {
				environment: "prod",
				tab: label === "Se alle traces" ? "traces" : label === "Åpne NAIS Issues" ? "issues" : "overview",
				from: "1700000000000",
				to: "1700003600000",
			});
		}
	}
});

test("åpner riktig detaljfane fra tjenestetabellen med samme tidsrom", () => {
	const url = new URL(
		serviceInvestigationDataLink("flaggskipet"),
		"https://grafana.test",
	);
	assert.equal(url.pathname, `/d/${CONTROL_ROOM_UID}`);
	assert.equal(url.searchParams.get("dtab"), "Undersøk-en-tjeneste");
	assert.equal(url.searchParams.get("var-service"), "flaggskipet");
	assert.equal(url.searchParams.get("from"), grafanaVariable("__from"));
	assert.equal(url.searchParams.get("to"), grafanaVariable("__to"));
	const serviceField = panels()[
		"panel-10"
	].spec.vizConfig.spec.fieldConfig.overrides.find(
		({ matcher }) => matcher.options === "Tjeneste",
	);
	const links = objects(serviceField).filter(
		({ url }) => typeof url === "string",
	);
	assert.equal(links.length, 1);
	assert.equal(links[0].title, "Undersøk tjenesten");
	assert.equal(links[0].targetBlank, false);
	assert.equal(
		links[0].url,
		serviceInvestigationDataLink(grafanaVariable("__value.raw")),
	);
});

test("åpner riktig signal fra hver målecelle og bevarer tjeneste og tidsrom", () => {
	const fleet = panels()["panel-10"].spec.vizConfig.spec.fieldConfig;
	const links = (name: string) =>
		fleet.overrides
			.filter(({ matcher }) => matcher.options === name)
			.flatMap(({ properties }) =>
				properties.filter(({ id }) => id === "links"),
			)
			.flatMap(({ value }) => objects(value).map(({ url }) => url));
	const service = grafanaVariable('__data.fields["service_name"]');
	assert.deepEqual(links("Serverloggfeil"), [
		serviceInvestigationDataLink(service, 44),
	]);
	assert.deepEqual(links("Omstarter"), [
		serviceInvestigationDataLink(service, 36),
	]);
	assert.deepEqual(links("Feilmarkerte kall"), [
		`${apmDataLink(service, "prod", "traces")}&traceStatus=error&traceSpanKind=SPAN_KIND_SERVER`,
	]);
	assert.deepEqual(links("Nettleserfeil"), [
		grafanaVariable('__data.fields["browser_link"]'),
	]);
	for (const {
		browserIdentity,
		currentImplementation,
	} of controlRoomBrowserSurfaces) {
		if (currentImplementation.state === "configured") {
			const canonical = serviceInvestigationDataLink(browserIdentity.serviceName, 50);
			const field = decodeURI(canonical);
			assert.ok(browserScopeByServiceQuery.includes(`"browser_link", "${field}"`));
			const rendered = new URL(encodeURI(field), "https://grafana.test");
			assert.equal(rendered.searchParams.get("dtab"), "Undersøk-en-tjeneste");
			assert.equal(rendered.searchParams.get("viewPanel"), "panel-50");
		}
	}
	for (const [field, panel] of [
		["Serverloggfeil", 44],
		["Omstarter", 36],
	] as const) {
		const url = new URL(
			String(links(field)[0]).replace(service, "syfo-oppfolgingsplan-frontend"),
			"https://grafana.test",
		);
		assert.equal(url.searchParams.get("viewPanel"), `panel-${panel}`);
		assert.equal(
			url.searchParams.get("var-service"),
			"syfo-oppfolgingsplan-frontend",
		);
		assert.equal(url.searchParams.get("from"), "${__from}");
		assert.equal(url.searchParams.get("to"), "${__to}");
	}
});

test("viser nettlesergrupper før serverfeil og åpner hendelser i riktig produksjonsutvalg", () => {
	const rows = detailRows().map(({ spec }) => spec.title);
	assert.equal(rows[rows.indexOf("Feil") + 1], "Nettleserhendelser");
	assert.equal(rows[rows.indexOf("Nettleserhendelser") + 1], "Serverhendelser");
	const card = panels()["panel-40"];
	const grouped = panels()["panel-50"];
	assert.deepEqual(values(card, "url"), [
		serviceInvestigationDataLink(grafanaVariable("service:raw"), 50),
	]);
	assert.deepEqual(expressions(grouped), [selectedBrowserGroupsQuery]);
	assert.ok(!selectedBrowserGroupsQuery.includes("topk("));
	const urls = values(grouped, "url") as string[];
	assert.ok(urls.includes(apmDataLink(grafanaVariable("service:raw"), "prod", "issues")));
	const drilldown = new URL(urls.find((url) => url.startsWith("/explore?"))!, "https://grafana.test");
	const pane = JSON.parse(drilldown.searchParams.get("panes")!).A;
	assert.deepEqual(pane.range, { from: "${__from}", to: "${__to}" });
	assert.match(pane.queries[0].expr, /browser_environment="prod-gcp"/);
	assert.match(pane.queries[0].expr, /line_format .*\.value/);
	assert.ok(pane.queries[0].expr.endsWith("| keep service_name"));
});

test("åpner Feiloversikts nettleserpanel med meroppfølging, ukjent miljø og samme tidsrom", () => {
	const card = panels()["panel-49"];
	assert.deepEqual(expressions(card), [meroppfolgingUnknownBrowserCountQuery]);
	const links = values(card, "url") as string[];
	assert.equal(links.length, 1);
	const url = new URL(links[0], "https://grafana.test");
	const target = buildErrorDashboard();
	assert.equal(url.pathname, `/d/${target.metadata.name}`);
	const panelName = url.searchParams.get("viewPanel")!;
	assert.ok(objects(target.spec.elements).some((entry) => panelName in entry));
	const row = objects(target.spec.layout).find(({ title }) => title === "Nettleserfeil · eget utvalg")!;
	assert.ok(objects(row.layout).some(({ name }) => name === panelName));
	for (const [variable, value] of [["browser_app", "meroppfolging-frontend"], ["browser_environment", "ukjent"]]) {
		assert.equal(url.searchParams.get(`var-${variable}`), value);
		const option = objects(row.variables).find(({ name }) => name === variable)!;
		assert.equal(option.skipUrlSync, false);
		assert.ok(String(option.query).split(",").some((item) => item.split(" : ").at(-1) === value));
	}
	assert.equal(url.searchParams.get("from"), grafanaVariable("__from"));
	assert.equal(url.searchParams.get("to"), grafanaVariable("__to"));
});

test("viser hele tjenestelisten uten sidebytte", () => {
	assert.equal(
		panels()["panel-10"].spec.vizConfig.spec.options.enablePagination,
		false,
	);
	assert.ok(overviewItems()[4].spec.height >= controlRoomApplications.length);
});

test("bruker korte korttitler uten å miste periode eller replikaandel", () => {
	const titles = {
		"panel-2": "Feilmarkerte kall",
		"panel-32": "Serverloggfeil",
		"panel-4": "Omstarter",
		"panel-5": "Replikaer ved slutt",
		"panel-15": "Serverloggfeil",
	};
	for (const [id, title] of Object.entries(titles)) {
		assert.equal(panels()[id].spec.title, title);
		assert.match(panels()[id].spec.description, /tidsrom|periodens slutt/);
	}
	assert.match(
		panels()["panel-5"].spec.description,
		/Laveste observerte klare\/ønskede replikaandel ved periodens slutt/,
	);
	for (const id of ["panel-2", "panel-4", "panel-5"]) {
		assert.deepEqual(values(panels()[id], "url"), []);
	}
	assert.ok(
		values(panels()["panel-32"], "url").includes(
			errorDashboardDataLink("$__all"),
		),
	);
	assert.ok(
		objects(buildControlRoomDashboard().spec.links).some(
			({ title }) => title === "Runbooks",
		),
	);
});

test("holder podtabellen lesbar innen vanlig laptopbredde", () => {
	const panel = panels()["panel-36"];
	const organize = panel.spec.data.spec.transformations.find(
		({ group }) => group === "organize",
	)?.spec.options as { renameByName: Record<string, string> };
	const widths = Object.values(organize.renameByName).map((name) => {
		const matches = panel.spec.vizConfig.spec.fieldConfig.overrides
			.filter(({ matcher }) => matcher.options === name)
			.flatMap(({ properties }) => properties)
			.filter(({ id }) => id === "custom.width");
		assert.equal(matches.length, 1, `eksplisitt bredde for ${name}`);
		assert.equal(typeof matches[0].value, "number");
		assert.ok(Number(matches[0].value) >= 70);
		return Number(matches[0].value);
	});
	assert.ok(widths.reduce((sum, width) => sum + width, 0) <= 960);
});

test("viser tellere uten desimaler i begge tabeller", () => {
	for (const id of ["panel-10", "panel-36"])
		assert.equal(panels()[id].spec.vizConfig.spec.fieldConfig.defaults.decimals, 0);
});

test("skiller alle tjenesters feil fra valgt tjenestes ressursdiagnostikk", () => {
	const dashboard = buildControlRoomDashboard();
	assert.equal(dashboard.spec.editable, false);
	assert.ok(!values(dashboard.spec.links, "url").some((url) =>
		String(url).includes("team-esyfo-feiloversikt")));
	const globalLink = objects(panels()["panel-32"]).find(
		({ title }) => title === "Feilgrupper for alle tjenester",
	);
	assert.ok(globalLink);
	assert.ok(typeof globalLink.url === "string");
	assert.ok(globalLink.url.includes("var-app=$__all"));
	assert.ok(globalLink.url.includes("var-runtime_environment=prod"));
	assert.ok(globalLink.url.includes(`from=${grafanaVariable("__from")}&to=${grafanaVariable("__to")}`));
	const resourceLink = objects(panels()["panel-36"]).find(
		({ title }) => title === "CPU og minne · NAIS Backend",
	);
	assert.ok(resourceLink);
	assert.match(panels()["panel-36"].spec.description, /Runtime — process resources → Container Resources/);
	assert.equal(
		resourceLink.url,
		apmDataLink(grafanaVariable("service:raw"), "prod", "backend"),
	);
	assert.ok(
		String(resourceLink.url).includes(
			`from=${grafanaVariable("__from")}&to=${grafanaVariable("__to")}`,
		),
	);
});

test("gir podnavn linjebryting og omstarter en lesbar overskrift", () => {
	const viz = panels()["panel-36"].spec.vizConfig.spec;
	const propertiesFor = (name: string) =>
		viz.fieldConfig.overrides
			.filter(({ matcher }) => matcher.options === name)
			.flatMap(({ properties }) => properties);
	assert.ok(
		propertiesFor("Pod").some(
			({ id, value }) => id === "custom.wrapText" && value === true,
		),
	);
	assert.ok(
		propertiesFor("Omstarter").some(
			({ id, value }) => id === "custom.width" && value === 100,
		),
	);
	assert.equal(viz.options.maxRowHeight, 72);
});

test("slanker tabellen uten å fjerne målegap eller lenker", () => {
	const panel = panels()["panel-10"];
	assert.equal(panel.spec.title, "Tjenester i produksjon");
	const { queries, transformations } = panel.spec.data.spec;
	const refIds = queries.map(({ spec }) => spec.refId);
	assert.deepEqual(refIds, [
		"Telemetry",
		"Requests",
		"OTel-feil",
		"Runtimefeil",
		"Faro",
		"Nettleserdekning",
		"Restarts",
		"Klare replikaer",
	]);
	assert.deepEqual(
		transformations.map(({ group }) => group),
		["merge", "calculateField", "calculateField", "organize"],
	);
	const organize = transformations[3].spec.options as {
		excludeByName: Record<string, boolean>;
		indexByName: Record<string, number>;
		renameByName: Record<string, string>;
	};
	assert.deepEqual(Object.values(organize.renameByName), [
		"Tjeneste",
		"Kall",
		"Feilmarkerte kall",
		"Serverloggfeil",
		"Nettleserfeil",
		"Omstarter",
		"Klare replikaer",
		"HTTP-målinger",
	]);
	for (const field of ["Time", "criticality", "lifecycle", "role"])
		assert.equal(organize.excludeByName[field], true);
	const names = Object.values(organize.renameByName);
	for (const { matcher } of panel.spec.vizConfig.spec.fieldConfig.overrides) {
		assert.equal(matcher.id, "byName");
		assert.ok(
			matcher.options === "browser_link" || names.includes(matcher.options),
			matcher.options,
		);
	}
	for (const field of [
		"service_name",
		"Serverloggfeil",
		"Nettleserfeil",
		...refIds
			.filter((id) => !["Runtimefeil", "Faro", "Nettleserdekning"].includes(id))
			.map((id) => `Value #${id}`),
	])
		assert.ok(field in organize.renameByName);
	const mapped = JSON.stringify(panel);
	for (const state of [
		"Nyere data",
		"Sett siste 30 min",
		"Ingen nyere data",
		"Bakgrunnstjeneste",
	])
		assert.ok(mapped.includes(state));
	assert.match(panel.spec.description, /ikke null/);
	assert.match(panel.spec.description, /gjelder valgt tidsrom/);
	assert.match(panel.spec.description, /tilstand ved periodens slutt/);
	assert.ok(
		(values(panel, "url") as string[]).some((url) =>
			url.includes(grafanaVariable("__value.raw")),
		),
	);
});

test("lar tallkolonnene fylle bredden uten å klemme tjenestenavn og HTTP-status", () => {
	const { fieldConfig } = panels()["panel-10"].spec.vizConfig.spec;
	const custom = fieldConfig.defaults.custom as Record<string, unknown>;
	assert.equal(custom.width, undefined);
	assert.equal(custom.minWidth, 80);
	assert.equal(custom.wrapHeaderText, true);
	assert.equal(custom.wrapText, true);
	const widths = fieldConfig.overrides.flatMap(({ matcher, properties }) =>
		properties
			.filter(({ id }) => id === "custom.width")
			.map(({ value }) => [matcher.options, value]),
	);
	assert.deepEqual(widths, [
		["Tjeneste", 280],
		["HTTP-målinger", 160],
	]);
});

test("beholder loggkolonnen med null når Loki-feltet mangler helt", () => {
	const panel = panels()["panel-10"];
	const transforms = panel.spec.data.spec.transformations;
	assert.deepEqual(transforms[1], {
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
				alias: "Serverloggfeil",
				replaceFields: false,
			},
		},
	});
	const organize = transforms[3].spec.options as {
		excludeByName: Record<string, boolean>;
		indexByName: Record<string, number>;
		renameByName: Record<string, string>;
	};
	assert.equal(organize.excludeByName["Value #Runtimefeil"], true);
	assert.equal(organize.indexByName.Serverloggfeil, 3);
	assert.equal(organize.renameByName.Serverloggfeil, "Serverloggfeil");
	assert.equal(organize.renameByName["Value #Runtimefeil"], undefined);
	assert.equal(panel.spec.vizConfig.spec.fieldConfig.defaults.noValue, "—");
	assert.ok(expressions(panel).includes(runtimeErrorsByServiceQuery));
	assert.ok(!runtimeErrorsByServiceQuery.includes("vector(0)"));
	assert.ok(!runtimeErrorsByServiceQuery.includes("* 0"));
});

test("viser samme nettleserkolonne for observerte hendelser og inventarets tre tomtilstander", () => {
	const panel = panels()["panel-10"];
	const browserColumn = panel.spec.vizConfig.spec.fieldConfig.overrides.find(
		({ matcher, properties }) =>
			matcher.options === "Nettleserfeil" &&
			properties.some(({ id }) => id === "mappings"),
	);
	const mappings = objects(browserColumn).find(
		({ type }) => type === "value",
	)?.options;
	assert.deepEqual(mappings, {
		"-1": { text: "Ingen treff", color: "gray" },
		"-2": { text: "Mangler måling", color: "gray" },
		"-3": { text: "Ingen flate", color: "gray" },
	});
	for (const [service, baseline] of [
		["syfo-oppfolgingsplan-frontend", -1],
		["lumi-dashboard", -1],
		["bro-frontend", -2],
		["esyfo-pdfgen", -3],
	]) {
		assert.ok(
			browserScopeByServiceQuery.includes(
				`vector(${baseline}), "service_name", "${service}"`,
			),
		);
	}
	const calculation = panel.spec.data.spec.transformations.find(
		({ spec }) => spec.options.alias === "Nettleserfeil",
	);
	assert.deepEqual(calculation?.spec.options.reduce, {
		include: ["Value #Nettleserdekning", "Value #Faro"],
		reducer: "max",
	});
});

test("forankrer måledekningen i HTTP-profilene og skiller stale fra manglende", () => {
	assert.match(telemetryStateByServiceQuery, /0 \*/);
	assert.match(telemetryStateByServiceQuery, /1 \*/);
	assert.match(telemetryStateByServiceQuery, /2 \*/);
	assert.match(telemetryStateByServiceQuery, /3 \*/);
	assert.match(telemetryStateByServiceQuery, /\[30m:\]/);
	assert.match(telemetryStateByServiceQuery, /unless on\(service_name\)/);
	assert.ok(!telemetryStateByServiceQuery.includes("or on() vector(0)"));
});

test("bevarer SERVER-spans og skiller OTel-feilstatus fra HTTP-status", () => {
	for (const query of [
		requestCountQuery,
		httpErrorCountQuery,
		httpErrorRatioQuery,
		p95LatencyQuery,
		requestRateByServiceQuery,
		errorRatioByServiceQuery,
		p95ByServiceQuery,
		requestsByServiceQuery,
		otelErrorsByServiceQuery,
	]) {
		assert.match(query, /service_namespace="team-esyfo"/);
		assert.match(query, /span_kind="SPAN_KIND_SERVER"/);
	}
	assert.ok(requestCountQuery.includes(SPAN_CALLS_METRIC));
	assert.ok(p95LatencyQuery.includes(SPAN_LATENCY_METRIC));
	assert.match(httpErrorCountQuery, /status_code="STATUS_CODE_ERROR"/);
	assert.match(
		panels()["panel-2"].spec.description,
		/ikke automatisk HTTP 5xx/,
	);
});

test("lager bare HTTP-null med observerte serier og trafikk", () => {
	for (const query of [
		httpErrorCountQuery,
		httpErrorRatioQuery,
		errorRatioByServiceQuery,
		p95LatencyQuery,
		p95ByServiceQuery,
	]) {
		assert.match(query, /and on\(/);
		assert.match(query, /> 0\)/);
		assert.ok(!query.includes("vector(0)"));
	}
	assert.ok(!fleetOtelErrorCountQuery.includes("vector(0)"));
	assert.ok(fleetOtelErrorCountQuery.includes(requestsByServiceQuery));
});

test("lar manglende readiness være ukjent i stedet for falsk null", () => {
	for (const query of [
		lowestReadyRatioQuery,
		readyRatioByServiceQuery,
		selectedReadyRatioQuery,
	]) {
		assert.ok(query.includes(READY_REPLICAS_METRIC));
		assert.ok(query.includes(DESIRED_REPLICAS_METRIC));
		assert.match(query, /> 0\)/);
		assert.ok(!query.includes("* 0"));
		assert.ok(!query.includes("or on(deployment)"));
	}
	assert.ok(motebehovAvailableRatioQuery.includes(AVAILABLE_REPLICAS_METRIC));
	assert.ok(!motebehovAvailableRatioQuery.includes(READY_REPLICAS_METRIC));
	assert.ok(!motebehovAvailableRatioQuery.includes("* 0"));
	for (const id of ["panel-5", "panel-37", "panel-27"]) {
		assert.ok(
			!JSON.stringify(panels()[id].spec.vizConfig).includes('"color":"red"'),
		);
	}
	assert.ok(
		!serializeControlRoomDashboard().includes("kube_deployment_created"),
	);
	const readiness = panels()[
		"panel-10"
	].spec.vizConfig.spec.fieldConfig.overrides.find(
		({ matcher }) => matcher.options === "Klare replikaer",
	);
	assert.deepEqual(
		readiness?.properties.find(({ id }) => id === "mappings")?.value,
		[
			{
				type: "special",
				options: { match: "null", result: { text: "—", color: "gray" } },
			},
		],
	);
});

test("bevarer dedupliserte restarts, observasjonsforankret null og nøytral historikk", () => {
	assert.ok(podTerminationReasonQuery.includes("max_over_time("));
	assert.ok(podTerminationReasonQuery.includes("[$__range]"));
	assert.ok(podTerminationReasonQuery.includes("Ikke registrert"));
	for (const query of [restartCountQuery, restartsByServiceQuery]) {
		assert.ok(query.includes(RESTARTS_METRIC));
		assert.match(query, /max by \(pod, container\)/);
		assert.match(query, /namespace="team-esyfo"/);
	}
	for (const query of [fleetRestartCountQuery]) {
		assert.ok(!query.includes("vector(0)"));
		assert.ok(query.startsWith("sum("));
	}
	const top = panels()["panel-4"];
	assert.ok(expressions(top)[0].includes("[$__range]"));
	assert.ok(!JSON.stringify(top.spec.vizConfig).includes('"color":"red"'));
	const diagnostic = panels()["panel-36"];
	const grouping = diagnostic.spec.data.spec.transformations.find(
		({ group }) => group === "groupBy",
	)?.spec.options;
	assert.deepEqual(grouping, {
		fields: {
			pod: { operation: "groupby", aggregations: [] },
			"Value #Restarts": { operation: "aggregate", aggregations: ["max"] },
			"Value #Avsluttet": { operation: "aggregate", aggregations: ["max"] },
			"Value #Exit": { operation: "aggregate", aggregations: ["max"] },
			"Value #Tidsstatus": { operation: "aggregate", aggregations: ["max"] },
			reason: { operation: "aggregate", aggregations: ["uniqueValues"] },
		},
	});
	assert.ok(expressions(diagnostic).some((q) => q.includes("[$__range]")));
	assert.ok(!expressions(diagnostic).some((q) => /\[(15m|24h)\]/.test(q)));
	assert.ok(
		expressions(diagnostic).some(
			(q) => q.includes("last_terminated_reason") && q.includes("== 1"),
		),
	);
	assert.ok(JSON.stringify(diagnostic).includes("last_terminated_timestamp"));
	assert.ok(JSON.stringify(diagnostic).includes("last_terminated_exitcode"));
	assert.match(diagnostic.spec.description, /ikke årsak til alle restarts/);
	assert.ok(
		!JSON.stringify(diagnostic.spec.vizConfig).includes('"color":"red"'),
	);
	assert.ok(
		(values(diagnostic, "url") as string[]).some((url) =>
			url === serviceLogsLink(grafanaVariable("service:raw"), grafanaVariable("__value.raw")),
		),
	);
});

test("åpner lesbare serverlogger eksplisitt for riktig tjeneste eller pod", () => {
	const service = grafanaVariable("service:raw");
	const url = new URL(serviceLogsLink(service), "https://grafana.test");
	assert.equal(url.searchParams.get("viewPanel"), "panel-46");
	assert.equal(url.searchParams.get("var-server_log_source"), "Alle podder");
	assert.equal(url.searchParams.get("var-service"), service);
	assert.equal(url.searchParams.get("from"), grafanaVariable("__from"));
	assert.equal(url.searchParams.get("to"), grafanaVariable("__to"));
	assert.ok(values(panels()["panel-15"], "url").includes(serviceLogsLink(service)));
	const rule = detailRows().find((row) =>
		row.spec.layout.spec.items.some(({ spec }) => spec.element.name === "panel-46")
	)?.spec.conditionalRendering?.spec.items[0].spec;
	assert.equal(rule?.variable, "server_log_source");
	assert.equal(rule?.operator, "matches");
	assert.ok(rule && !new RegExp(rule.value).test("") && !new RegExp(rule.value).test("Pod "));
	assert.ok(new RegExp(rule.value).test("Pod app-123"));
	const logs = panels()["panel-46"].spec.vizConfig;
	assert.equal(logs.group, "logs");
	assert.equal(logs.spec.options.prettifyLogMessage, true);
	assert.equal(logs.spec.options.wrapLogMessage, true);
});

test("viser heltall og beskriver fravær av HTTP-data uten feildiagnose", () => {
	assert.equal(
		panels()["panel-10"].spec.vizConfig.spec.fieldConfig.defaults.decimals,
		0,
	);
	const panel = JSON.stringify(panels()["panel-10"]);
	assert.ok(panel.includes("Ingen nyere data"));
	assert.ok(!panel.includes('"Forsinket"'));
	assert.ok(!panel.includes('"Mangler"'));
});

test("viser tomme loggsøk som ingen treff uten kunstig null", () => {
	for (const query of [
		runtimeErrorCountQuery,
		runtimeErrorsByServiceQuery,
		fleetRuntimeErrorCountQuery,
	]) {
		assert.ok(!query.includes("vector(0)"));
		assert.ok(!query.includes("* 0"));
		assert.match(query, /detected_level=~`\(\?i\)\(error\|critical\|fatal\)`/);
		assert.ok(query.includes('| x_isFrontend!="true"'));
		assert.ok(query.includes('| json forwarded_browser="x_isFrontend"'));
		assert.ok(query.includes('| forwarded_browser!="true"'));
	}
	for (const id of ["panel-32", "panel-15"]) {
		assert.equal(
			panels()[id].spec.vizConfig.spec.fieldConfig.defaults.noValue,
			"Ingen treff",
		);
		assert.match(panels()[id].spec.description, /ikke bevis/);
	}
	assert.ok(runtimeErrorsByServiceQuery.includes("[$__range]"));
});

test("holder smale API-avvisninger utenfor flåteoversikten", () => {
	assert.equal(panels()["panel-35"], undefined);
	assert.ok(!serializeControlRoomDashboard().includes("api_request_rejected"));
});

test("viser bare Failed=True som jobbfeil og beholder manglende måling", () => {
	assert.ok(jobFailureQuery.includes(JOB_FAILED_METRIC));
	assert.match(jobFailureQuery, /job_name=~"esyfovarsel-job\.\*"/);
	assert.match(jobFailureQuery, /condition="true"/);
	assert.ok(!jobFailureQuery.includes("vector(0)"));
	assert.equal(
		panels()["panel-23"].spec.vizConfig.spec.fieldConfig.defaults.noValue,
		"Ukjent",
	);
	assert.match(panels()["panel-23"].spec.description, /ikke bevist vellykket/);
});

test("bevarer avgrenset kødiagnostikk uten å love ende-til-ende-leveranse", () => {
	assert.ok(
		sykmeldingConsumerPollAgeByPodQuery.includes(
			KAFKA_CONSUMER_LAST_POLL_METRIC,
		),
	);
	assert.match(sykmeldingConsumerPollAgeByPodQuery, /max by \(pod\)/);
	assert.ok(!sykmeldingConsumerPollAgeByPodQuery.includes(">= 0"));
	assert.ok(!sykmeldingConsumerPollAgeByPodQuery.includes("vector(0)"));
	assert.ok(
		sykmeldingConsumerCommittedLagQuery.includes(
			KAFKA_CONSUMER_GROUP_TOPIC_LAG_METRIC,
		),
	);
	assert.match(
		sykmeldingConsumerCommittedLagQuery,
		/group="syfo-oppfolgingsplan-backend-sykmeldingsperiode-v2"/,
	);
	assert.match(
		sykmeldingConsumerCommittedLagQuery,
		/topic="teamsykmelding\.syfo-sendt-sykmelding"/,
	);
	assert.ok(budstikkaLagQuery.includes(BUDSTIKKA_LAG_METRIC));
	assert.ok(deserializationRateQuery.includes(DESERIALIZATION_ERROR_METRIC));
	assert.match(
		panels()["panel-33"].spec.description,
		/ikke null lag eller ende-til-ende-leveranse/,
	);
	assert.match(
		panels()["panel-34"].spec.description,
		/Positiv lag kan være kortvarig/,
	);
	assert.match(
		panels()["panel-26"].spec.description,
		/ikke terminalt avviste meldinger fra gjentatte forsøk/,
	);
});

test("holder Dine sykmeldte-utfall disjunkte uten å gjøre alle 4xx til driftsfeil", () => {
	for (const outcome of [
		"attempt",
		"good",
		"http_4xx",
		"technical_failure",
		"unclassified",
	])
		assert.ok(dinesykmeldteOutcomeRateQuery.includes(`"${outcome}"`));
	assert.match(
		dinesykmeldteTrafficRateQuery,
		/http_response_status_code=~"2\.\.", status_code!="STATUS_CODE_ERROR"/,
	);
	assert.match(
		dinesykmeldteDeviationRateQuery,
		/http_response_status_code=~"4\.\.", status_code!="STATUS_CODE_ERROR"/,
	);
	assert.match(
		dinesykmeldteDeviationRateQuery,
		/status_code!="STATUS_CODE_ERROR", http_response_status_code!~"\[245\]\.\."/,
	);
	assert.ok(!dinesykmeldteOutcomeRateQuery.includes("vector(0)"));
	assert.match(panels()["panel-31"].spec.description, /ikke kalt forventet/);
	assert.match(panels()["panel-30"].spec.description, /ikke en vedtatt SLI/);
	const displayNames = ["panel-30", "panel-31"].flatMap((id) =>
		panels()[id].spec.vizConfig.spec.fieldConfig.overrides.flatMap(
			({ properties }) =>
				properties
					.filter(({ id }) => id === "displayName")
					.map(({ value }) => value),
		),
	);
	for (const operation of ["Sykmeldte", "Virksomheter"]) {
		for (const outcome of [
			"Alle kall",
			"Vellykkede svar",
			"HTTP 4xx",
			"Feilmarkerte svar",
			"Øvrig eller ukjent status",
		]) {
			assert.ok(displayNames.includes(`${operation} · ${outcome}`));
		}
	}
});

test("gir nyttige APM-, trace-, logg-, feil- og runbooklenker", () => {
	for (const { spec } of Object.values(panels())) {
		assert.notDeepEqual(spec.vizConfig.spec.fieldConfig.defaults.links, [],
			`Grafana fjerner tomme datalenkelister fra ${spec.title} ved import`);
	}
	const rowValue = grafanaVariable("__value.raw");
	for (const link of [
		apmDataLink(rowValue),
		runtimeLogsDataLink(rowValue),
		errorDashboardDataLink(rowValue),
	])
		assert.ok(link.includes(rowValue));
	assert.match(apmDataLink(rowValue), /environment=prod/);
	assert.match(apmDataLink(rowValue), /from=\$\{__from\}/);
	assert.match(runtimeLogsDataLink(rowValue), /var-ds=PEA2100DC89AE9FE2/);
	assert.match(
		errorDashboardDataLink(rowValue),
		/var-runtime_environment=prod/,
	);
	const urls = values(buildControlRoomDashboard(), "url") as string[];
	for (const template of urls) {
		const parsed = new URL(
			template.replace(/\$\{[^}]+\}/g, "test-service"),
			"https://grafana.nav.cloud.nais.io",
		);
		assert.equal(parsed.protocol, "https:");
		assert.ok(
			["grafana.nav.cloud.nais.io", "github.com", "navikt.github.io"].includes(
				parsed.hostname,
			),
			template,
		);
	}
	for (const [url, fileName] of [
		[RUNTIME_RUNBOOK_URL, "http-runtime.md"],
		[PIPELINE_RUNBOOK_URL, "pipelines-og-jobber.md"],
		[MOTEBEHOV_RUNBOOK_URL, "syfomotebehov-tilgjengelighet.md"],
		[DESERIALIZATION_RUNBOOK_URL, "oppfolgingsplan-deserialisering.md"],
		[TEXAS_RUNBOOK_URL, "texas.md"],
	]) {
		assert.ok(urls.includes(url));
		assert.ok(
			existsSync(
				new URL(
					`../../utvikling/observability/runbooks/${fileName}`,
					import.meta.url,
				),
			),
		);
	}
	assert.ok(
		(values(panels()["panel-10"], "title") as string[]).includes(
			"Traces med feilmarkerte serverkall",
		),
	);
	const readinessLinks = values(panels()["panel-37"], "url") as string[];
	assert.ok(
		readinessLinks.some((url) => url.includes(grafanaVariable("service:raw"))),
	);
	assert.ok(
		readinessLinks.every((url) => !url.includes("__field.labels.service_name")),
	);
});

test("holder Faro og serverfeil adskilt og persondata utenfor ressursen", () => {
	const serialized = serializeControlRoomDashboard();
	for (const canary of [
		"12345678901",
		"alice@example.com",
		"550e8400-e29b-41d4-a716-446655440000",
		"request_body",
		"session_id",
	])
		assert.ok(!serialized.includes(canary));
	assert.deepEqual(
		expressions(buildControlRoomDashboard())
			.filter((expr) => expr.includes('kind="exception"'))
			.sort(),
		[browserErrorsByServiceQuery, selectedBrowserErrorCountQuery, selectedBrowserGroupsQuery, meroppfolgingUnknownBrowserCountQuery].sort(),
	);
	assert.ok(!panels()["panel-20"]);
	assert.ok(serialized.includes('"autoRefresh": "2m"'));
	assert.ok(serialized.includes('"from": "now-1h"'));
});

test("viser feil fra Texas per identitetstilbyder med samme utvalg som varselet og retries som støttesignal", () => {
	const alertRule = readFileSync(
		new URL("../../../nais/alerts/texas.yaml", import.meta.url),
		"utf8",
	);
	for (const matcher of [
		'app="texas"',
		'k8s_cluster_name="prod"',
		'downstream_app_namespace="team-esyfo"',
		'error_kind="UpstreamFailure"',
	]) {
		assert.ok(texasUpstreamFailuresByServiceQuery.includes(matcher), matcher);
		assert.ok(alertRule.includes(matcher), matcher);
	}
	assert.ok(!texasUpstreamFailuresByServiceQuery.includes("identity_provider="));
	assert.ok(alertRule.includes("count by (identity_provider)"));
	assert.ok(alertRule.includes(TEXAS_ERRORS_METRIC));
	assert.ok(texasUpstreamFailuresByServiceQuery.includes(TEXAS_ERRORS_METRIC));
	assert.match(
		texasUpstreamFailuresByServiceQuery,
		/"service_name", "\$1", "downstream_app_name"/,
	);
	assert.match(
		texasUpstreamFailuresByServiceQuery,
		/^sum by \(service_name, identity_provider\)/,
	);
	assert.match(texasRetriesByServiceQuery, /k8s_container_name="texas"/);
	assert.match(texasRetriesByServiceQuery, /\|= "retrying upstream request"/);
	assert.match(texasRetriesByServiceQuery, /\[\$__auto\]/);

	const [failures, retries] = overviewItems().slice(5);
	assert.equal(failures.spec.y, 4 + controlRoomApplications.length + 2);
	assert.equal(retries.spec.y, failures.spec.y);
	for (const id of ["panel-38", "panel-39"]) {
		const panel = panels()[id];
		assert.equal(panel.spec.vizConfig.group, "timeseries");
		assert.ok((values(panel, "url") as string[]).includes(TEXAS_RUNBOOK_URL));
	}
	assert.match(panels()["panel-38"].spec.description, /HTTP 500/);
	assert.match(panels()["panel-38"].spec.description, /HTTP-feil fra identitetstilbyderen/);
	assert.match(
		panels()["panel-39"].spec.description,
		/neste forsøk kan ha lyktes/,
	);
});

test("har unik, deterministisk fanelayout uten overlapp eller foreldreløse paneler", () => {
	const panelMap = panels();
	const navigationRows = detailRows().filter((row) => row.spec.title === "APM og traces");
	assert.equal(Object.keys(panelMap).length, 27 + navigationRows.length);
	const ids = Object.values(panelMap).map(({ spec }) => spec.id);
	assert.equal(new Set(ids).size, ids.length);
	const names: string[] = [];
	const grids = [overviewItems()];
	for (const row of detailRows()) {
		assert.equal(row.kind, "RowsLayoutRow");
		const layout = row.spec.layout;
		if (row.spec.title === "Feil") {
			assert.equal(layout.kind, "AutoGridLayout");
			assert.equal(layout.spec.maxColumnCount, 3);
			const cards = layout.spec.items.map(({ spec }) => spec.element.name);
			assert.deepEqual(cards, ["panel-15", "panel-40", "panel-49"]);
			names.push(...cards);
		} else {
			assert.equal(layout.kind, "GridLayout");
			grids.push(layout.spec.items);
		}
	}
	for (const items of grids) {
		for (let i = 0; i < items.length; i++) {
			const a = items[i].spec;
			names.push(a.element.name);
			assert.ok(a.width > 0 && a.height > 0 && a.x >= 0 && a.y >= 0);
			assert.ok(a.x + a.width <= 24);
			for (const other of items.slice(i + 1)) {
				const b = other.spec;
				assert.ok(
					a.x + a.width <= b.x ||
						b.x + b.width <= a.x ||
						a.y + a.height <= b.y ||
						b.y + b.height <= a.y,
					`${a.element.name}/${b.element.name}`,
				);
			}
		}
	}
	assert.deepEqual(names.sort(), Object.keys(panelMap).sort());
	assert.equal(
		serializeControlRoomDashboard(),
		serializeControlRoomDashboard(),
	);
});

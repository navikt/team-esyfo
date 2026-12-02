import assert from "node:assert/strict";
import { test } from "node:test";
import {
	serviceErrorEventsPanel,
	serviceErrorEventsQuery,
	serviceEventLogLink,
	serviceRawEventLink,
	serviceRawEventPanel,
	serviceRawEventVariables,
} from "./control-room-events.ts";
import { PROD_TEMPO_DATASOURCE_UID } from "./dashboard-kit.ts";
import { runtimeErrorPipeline } from "./runtime-logql.ts";

const eventRow: Record<string, string> = {
	service_name: "syfo-oppfolgingsplan-frontend",
	event_nanos: "1800000000000123456",
	event_from: "1799999999999",
	event_to: "1800000000001",
	event_pod: "pod-one",
	event_container: "-",
	safe_trace_id: "abcdef1234567890abcdef1234567890",
};
const pane = (link: string) => {
	const resolved = link.replace(
		/\$\{__data\.fields\["([^"]+)"\]\}/g,
		(_token, field) => {
			assert.ok(field in eventRow, `Missing row field ${field}`);
			return encodeURIComponent(eventRow[field]);
		},
	);
	const panes = new URL(resolved, "https://example.test").searchParams.get(
		"panes",
	);
	assert.ok(panes);
	return JSON.parse(panes).A;
};

test("standardpanelet viser meldingen direkte for samme serverutvalg som telleren", () => {
	const panel = serviceErrorEventsPanel().spec;
	assert.equal(panel.id, 44);
	assert.equal(
		panel.data.spec.queries[0].spec.query.spec.expr,
		serviceErrorEventsQuery,
	);
	assert.equal(panel.data.spec.queries[0].spec.query.spec.maxLines, 50);
	assert.ok(serviceErrorEventsQuery.includes(runtimeErrorPipeline));
	assert.match(
		serviceErrorEventsQuery,
		/service_name=\$\{service:doublequote\}/,
	);
	assert.match(serviceErrorEventsQuery, /log_message="message", log_msg="msg"/);
	assert.match(serviceErrorEventsQuery, /\.nested_exception \(\__line__\)/);
	const retainedFields = serviceErrorEventsQuery.split("| keep").at(-1);
	assert.ok(retainedFields);
	assert.doesNotMatch(
		retainedFields,
		/log_message|log_msg|nested_error|error_code|event_type|trace_id_extracted/,
	);
	assert.doesNotMatch(
		serviceErrorEventsQuery,
		/Feil uten oppgitt hendelsestype/,
	);
	assert.match(serviceErrorEventsQuery, /Kunne ikke lagre utkastet/);
	const overrides = panel.vizConfig.spec.fieldConfig.overrides;
	const properties = (name: string) =>
		overrides
			.filter((item) => item.matcher.options === name)
			.flatMap<{ id: string; value: unknown }>((item) => item.properties);
	assert.ok(
		properties("Line").some(
			(p) =>
				p.id === "custom.cellOptions" && Object(p.value).type === "markdown",
		),
	);
	assert.ok(
		properties("Line").some(
			(p) => p.id === "custom.styleField" && p.value === "message_style",
		),
	);
	assert.ok(
		properties("Line").some(
			(p) =>
				p.id === "custom.cellOptions" && Object(p.value).dynamicHeight === true,
		),
	);
	assert.ok(
		overrides.every((item) => item.matcher.options !== "message_action"),
	);
});

test("tomt Loki-resultat gir egen melding og lar trace-feltet stå tomt i rader uten trace-ID", () => {
	const panel = serviceErrorEventsPanel().spec;
	const fieldFilter = panel.data.spec.transformations.find(
		(item) => item.group === "filterFields",
	);
	const filter = fieldFilter?.spec as {
		options: { include: { options: { names: string[] } }; exclude: unknown };
	};
	assert.deepEqual(filter.options.exclude, {
		id: "byValue",
		options: { reducer: "countAll", value: 0 },
	});
	const names = filter.options.include.options.names;
	assert.ok(names.includes("Line") && names.includes("Time"));
	assert.ok(!names.includes("labels") && !names.includes("message_action"));
	assert.equal(
		panel.vizConfig.spec.fieldConfig.defaults.noValue,
		"Ingen serverfeil funnet i valgt tidsrom",
	);
	assert.ok(
		panel.vizConfig.spec.fieldConfig.overrides.some(
			(item) =>
				item.matcher.options === "trace_action" &&
				item.properties.some(
					(prop) => prop.id === "noValue" && prop.value === "",
				),
		),
	);
});

test("lesbar melding åpner bare valgt tidsstempel og Kuberneteskilde", () => {
	const message = pane(serviceEventLogLink());
	const expr = message.queries[0].expr;
	assert.equal(message.compact, true);
	assert.deepEqual(message.range, {
		from: eventRow.event_from,
		to: eventRow.event_to,
	});
	assert.ok(expr.includes(runtimeErrorPipeline));
	assert.ok(expr.includes(`service_name="${eventRow.service_name}"`));
	assert.ok(expr.includes(`event_nanos="${eventRow.event_nanos}"`));
	assert.ok(expr.includes('event_pod="pod-one" | event_container="-"'));
	assert.match(expr, /log_message="message", log_msg="msg"/);
});

test("formatert rålogg åpner Grafana for kilden og nanosekundet på valgt rad", () => {
	const href = serviceRawEventLink().replace(
		/\$\{__data\.fields\["([^"]+)"\]\}/g,
		(_token, field) => encodeURIComponent(eventRow[field]),
	);
	const url = new URL(href, "https://example.test");
	assert.equal(url.pathname, "/d/team-esyfo-kontrollrom");
	assert.equal(url.searchParams.get("dtab"), "Undersøk-en-tjeneste");
	assert.equal(url.searchParams.get("viewPanel"), "panel-45");
	assert.equal(url.searchParams.get("from"), eventRow.event_from);
	assert.equal(url.searchParams.get("to"), eventRow.event_to);
	assert.equal(url.searchParams.get("var-service"), eventRow.service_name);
	for (const { spec } of serviceRawEventVariables()) {
		assert.equal(spec.hide, "hideVariable");
		assert.equal(spec.current.value, "");
		assert.equal(
			url.searchParams.get(`var-${spec.name}`),
			eventRow[spec.name.slice("raw_".length)],
		);
	}
	const { data, vizConfig } = serviceRawEventPanel().spec;
	assert.equal(vizConfig.group, "logs");
	assert.equal(vizConfig.spec.options.prettifyLogMessage, true);
	assert.equal(vizConfig.spec.options.wrapLogMessage, true);
	const query = data.spec.queries[0].spec.query.spec.expr;
	assert.doesNotMatch(query, /line_format|:raw|:regex|=~"\$\{/);
	for (const source of [
		"raw_event_nanos",
		"raw_event_pod",
		"raw_event_container",
	]) {
		assert.ok(query.includes(`=\${${source}:doublequote}`));
	}
});

test("trace-lenken bruker radens validerte ID og produksjonens Tempo", () => {
	const overrides =
		serviceErrorEventsPanel().spec.vizConfig.spec.fieldConfig.overrides;
	const property = overrides.find(
		(item) =>
			item.matcher.options === "trace_action" &&
			item.properties.some((property) => property.id === "links"),
	);
	const link = property?.properties.find(
		(property) => property.id === "links",
	)?.value;
	assert.ok(Array.isArray(link));
	assert.equal(link[0].title, "Åpne trace");
	assert.match(
		serviceErrorEventsQuery,
		/trace_action=`{{ if \.safe_trace_id }}Åpne trace/,
	);
	const selected = pane(link[0].url);
	assert.equal(selected.datasource, PROD_TEMPO_DATASOURCE_UID);
	assert.equal(selected.queries[0].query, eventRow.safe_trace_id);
	assert.match(
		serviceErrorEventsQuery,
		/if ne \.safe_trace_id "00000000000000000000000000000000"/,
	);
});

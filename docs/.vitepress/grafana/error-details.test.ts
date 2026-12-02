import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildErrorDetailsDashboard,
	recentErrorSamplesQuery,
	selectedErrorGroupQuery,
	selectedErrorTracesQuery,
	serializeErrorDetailsDashboard,
} from "./error-details.ts";
import {
	runtimeEventContextDataLink,
	runtimeTraceLogsDataLink,
} from "./error-diagnostics.ts";
import { ERROR_DETAILS_UID, errorDetailsDataLink } from "./runtime-links.ts";

const pane = (link: string) =>
	JSON.parse(new URL(link, "https://grafana.test").searchParams.get("panes")!)
		.A;

test("første klikk bevarer den valgte feilgruppen uten å vise queryeditor", () => {
	const row = {
		service_name: "flaggskipet",
		container_display: "texas",
		error_type_display: "Ikke oppgitt av appen",
		error_code_display: "—",
		operation_display: "—",
		error_level: "fatal",
	};
	const link = errorDetailsDataLink()
		.replace(
			/\$\{__data.fields\["([^"]+)"\]\}/g,
			(_, field: keyof typeof row) => encodeURIComponent(row[field]),
		)
		.replace("${runtime_environment:raw}", "dev")
		.replace("${__from}", "1000")
		.replace("${__to}", "2000");
	const url = new URL(link, "https://grafana.test");
	assert.equal(url.pathname, `/d/${ERROR_DETAILS_UID}`);
	assert.equal(url.searchParams.get("var-event"), row.error_type_display);
	assert.equal(url.searchParams.get("var-code"), "—");
	assert.equal(url.searchParams.get("var-container"), "texas");
	assert.equal(url.searchParams.get("var-level"), "fatal");
	assert.equal(url.searchParams.get("var-runtime_environment"), "dev");
	assert.equal(url.searchParams.get("from"), "1000");
	assert.equal(url.searchParams.get("to"), "2000");
});

test("detaljqueryer siterer URL-verdier og beholder identitet og legacy-fallback", () => {
	const query = selectedErrorGroupQuery();
	for (const name of [
		"runtime_environment",
		"app",
		"container",
		"event",
		"code",
		"operation",
		"level",
	])
		assert.ok(query.includes(`\${${name}:doublequote}`));
	assert.doesNotMatch(query, /__data.fields|:raw|:regex/);
	assert.match(query, /Ikke oppgitt av appen/);
	assert.match(query, /nested_err_type/);
	assert.doesNotMatch(recentErrorSamplesQuery, /safe_trace_id!=/);
	assert.match(selectedErrorTracesQuery, /safe_trace_id!=""/);
	assert.match(
		recentErrorSamplesQuery,
		/\| line_format `{{ .error_details }}`/,
	);
	assert.match(recentErrorSamplesQuery, /context_from/);
});

test("hele forløpet følger samme trace på tvers av tjenester og loggnivå", () => {
	const state = pane(
		runtimeTraceLogsDataLink("abcdef0123456789abcdef0123456789"),
	);
	assert.equal(state.compact, true);
	assert.match(state.queries[0].expr, /service_namespace="team-esyfo"/);
	assert.doesNotMatch(
		state.queries[0].expr,
		/service_name=|detected_level|event_type|error_code/,
	);
	assert.match(state.queries[0].expr, /trace_id!=/);
	assert.match(state.queries[0].expr, /\{32\}/);
});

test("første loggvalg åpner meldingene fra valgt rad i både prod og dev", () => {
	const panels = JSON.parse(serializeErrorDetailsDashboard()).spec.elements;
	const overrides = panels["panel-2"].spec.vizConfig.spec.fieldConfig.overrides;
	const linksOf = (field: string): Array<{ title: string; url: string }> =>
		overrides
			.find(
				(override: { matcher: { options: string } }) =>
					override.matcher.options === field,
			)
			.properties.find((property: { id: string }) => property.id === "links")
			.value;
	const [first] = linksOf("action");
	assert.equal(first.title, "Les loggmelding");
	for (const env of ["prod", "dev"]) {
		const link = first.url
			.replace("${runtime_environment:raw}", env)
			.replaceAll(
				'${__data.fields["service_name"]}',
				"syfo-oppfolgingsplan-frontend",
			)
			.replaceAll('${__data.fields["event_nanos"]}', "1800000000000321456")
			.replaceAll('${__data.fields["event_pod"]}', "plan-pod")
			.replaceAll('${__data.fields["event_container"]}', "-")
			.replaceAll('${__data.fields["event_from"]}', "1799999999999")
			.replaceAll('${__data.fields["event_to"]}', "1800000000001");
		const state = pane(link);
		assert.deepEqual(state.range, {
			from: "1799999999999",
			to: "1800000000001",
		});
		const expr = state.queries[0].expr;
		assert.ok(expr.includes(`k8s_cluster_name="${env}"`));
		assert.match(
			expr,
			/event_nanos="1800000000000321456" \| event_pod="plan-pod" \| event_container="-"/,
		);
		assert.match(expr, /log_message="message", log_msg="msg"/);
		assert.doesNotMatch(expr, /\$\{/);
	}
	assert.deepEqual(
		linksOf("more_logs").map(({ title }) => title),
		["Tjenestelogger ±2 min", "Rålogger for gruppen"],
	);
	assert.match(recentErrorSamplesQuery, /Ingen diagnosefelt/);
	assert.doesNotMatch(recentErrorSamplesQuery, /se rålogger/);
});

test("uten trace finnes alle tjenestelogger rundt hendelsens tidspunkt", () => {
	const state = pane(
		runtimeEventContextDataLink()
			.replace('${__data.fields["service_name"]}', "flaggskipet")
			.replace('${__data.fields["context_from"]}', "1000")
			.replace('${__data.fields["context_to"]}', "241000"),
	);
	assert.deepEqual(state.range, { from: "1000", to: "241000" });
	assert.match(state.queries[0].expr, /service_name=/);
	assert.doesNotMatch(
		state.queries[0].expr,
		/detected_level|event_type|error_code/,
	);
	assert.equal(state.compact, true);
});

test("detaljvisningen viser konkrete hendelser og trace uten ekstra analysepaneler", () => {
	const dashboard = buildErrorDetailsDashboard();
	assert.equal(dashboard.metadata.name, ERROR_DETAILS_UID);
	const serialized = serializeErrorDetailsDashboard();
	assert.match(serialized, /"maxLines": 50/);
	assert.match(serialized, /Tekniske felt/);
	assert.doesNotMatch(
		serialized,
		/Tekniske utfall|diagnostic_state|failure_kind/,
	);
	assert.match(serialized, /Feil for denne tjenesten/);
	assert.match(serialized, /med og uten trace/);
	assert.match(serialized, /Logger med samme trace/);
	assert.match(serialized, /Rålogger for gruppen/);
	assert.equal(serialized, serializeErrorDetailsDashboard());
	const spec = dashboard.spec as {
		variables: Array<{
			spec: { name: string; multi?: boolean; hide?: string };
		}>;
	};
	assert.equal(
		spec.variables.find(({ spec }) => spec.name === "app")?.spec.multi,
		false,
	);
	for (const name of [
		"app",
		"container",
		"event",
		"code",
		"operation",
		"level",
	])
		assert.equal(
			spec.variables.find(({ spec }) => spec.name === name)?.spec.hide,
			"hideVariable",
		);
});

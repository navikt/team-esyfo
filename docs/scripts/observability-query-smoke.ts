import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { promisify } from "node:util";
import {
	buildControlRoomDashboard,
	fleetOtelErrorCountQuery,
	fleetRestartCountQuery,
	jobFailureQuery,
	lowestReadyRatioQuery,
	podTerminationReasonQuery,
	podTerminationTimestampQuery,
	podTerminationExitCodeQuery,
	podTerminationInPeriodQuery,
	readyRatioByServiceQuery,
	selectedReadyRatioQuery,
	serviceLogsLink,
} from "../.vitepress/grafana/control-room.ts";
import { browserErrorsByServiceQuery } from "../.vitepress/grafana/control-room-logql.ts";
import { serviceEventLogLink, serviceRawEventLink } from "../.vitepress/grafana/control-room-events.ts";
import {
	browserByTypeQuery,
	browserErrorGroupDataLink,
	runtimeByClassificationQuery,
	runtimeByServiceQuery,
	runtimeContractGapDataLink,
	runtimeContractGapQuery,
	runtimeErrorGroupDataLink,
	runtimeRejectionDataLink,
	runtimeRejectionsQuery,
	runtimeTrendQuery,
	tracedRuntimeErrorsQuery,
} from "../.vitepress/grafana/error-drilldown.ts";
import {
	selectedErrorGroupQuery,
	recentErrorSamplesQuery,
	selectedErrorTracesQuery,
} from "../.vitepress/grafana/error-details.ts";
import {
	runtimeTraceLogsDataLink,
	runtimeEventContextDataLink,
} from "../.vitepress/grafana/error-diagnostics.ts";
import {
	errorDetailsDataLink,
	runtimePodLogsDataLink,
} from "../.vitepress/grafana/runtime-links.ts";

// Only synthetic data is sent to the loopback-bound test container.
const exec = promisify(execFile);
const suffix = `${process.pid}-${randomBytes(4).toString("hex")}`;
const lokiContainer = `observability-query-check-${suffix}`;
const promtoolContainer = `observability-metric-check-${suffix}`;
const service = "flaggskipet";
const safeTrace = "1234567890abcdef1234567890abcdef";
const secondTrace = "abcdef1234567890abcdef1234567890";
const diagnosticTrace = "aaaaaaaa11111111bbbbbbbb22222222";
const diagnosticService = "dialogmote-frontend";
const planService = "syfo-oppfolgingsplan-frontend";
const messageFixtureService = "message-display-fixture";
const nextActionMessage = 'Failed to find Server Action "synthetic-action". This request might be from an older or newer deployment.';
const structuredFallback = JSON.stringify({ status: "unavailable", attempts: [1, 2] });
const longPlainMessage = "Synthetic error at startup. " + "A longer explanation continues here. ".repeat(18);
const multilineMessage = "First line\nSecond line\nThird line\nFourth line\nFifth line\nSixth line\nLast line";
const shortPinoMessage = 'Lagring mislyktes – tjenesten svarte "ufullstendig".';
const unicodeBoundaryMessage = "ø".repeat(399) + "😊";
const literalMarkup = 'Literal </details><b>example</b> & [mer](https://example.invalid) ![bilde](https://example.invalid)';
const exactNumericJson = '{"message":"Numeric precision","counter":9007199254740993,"counter":9007199254740994,"text":"[,{}:]"}';
const largeEvent = "Large event " + "x".repeat(8192);
const complexEvent = JSON.stringify({ message: "Many values", values: Array(300).fill(1) });
const deepEvent = "[".repeat(130) + "0" + "]".repeat(130);
const plainPunctuation = ",".repeat(300);
const messageFixtures = [
	{ raw: deepEvent, message: deepEvent, hasOriginal: false, separate: true },
	{ raw: plainPunctuation, message: plainPunctuation, hasOriginal: false },
	{ raw: literalMarkup, message: literalMarkup, hasOriginal: false },
	{ raw: JSON.stringify({ message: literalMarkup, context: { description: literalMarkup } }), message: literalMarkup, hasOriginal: true },
	{ raw: exactNumericJson, message: "Numeric precision", hasOriginal: true },
	{ raw: largeEvent, message: largeEvent, hasOriginal: false, truncated: true, separate: true },
	{ raw: complexEvent, message: "Many values", hasOriginal: false, separate: true },
	{ raw: nextActionMessage, message: nextActionMessage, hasOriginal: false },
	{ raw: JSON.stringify({ message: "Short message" }), message: "Short message", hasOriginal: false },
	{ raw: JSON.stringify({ msg: shortPinoMessage }), message: shortPinoMessage, hasOriginal: false },
	{
		raw: JSON.stringify({ message: "Outer message", msg: "Alternative", err: { message: "Inner message" } }),
		message: "Outer message", hasOriginal: true,
	},
	{ raw: JSON.stringify({ msg: "Retry failed", attempt: 2 }), message: "Retry failed", hasOriginal: true },
	{ raw: JSON.stringify({ err: { message: "Only nested message" } }), message: "Only nested message", hasOriginal: false },
	{
		raw: JSON.stringify({ err: { message: "Nested error", stack: "Synthetic stack canary" } }),
		message: "Nested error", hasOriginal: true,
	},
	{
		raw: JSON.stringify({ exception: { message: "Nested exception", detail: "Synthetic detail canary" } }),
		message: "Nested exception", hasOriginal: true,
	},
	{ raw: structuredFallback, message: structuredFallback, hasOriginal: false },
	{ raw: unicodeBoundaryMessage, message: unicodeBoundaryMessage, hasOriginal: false },
	{ raw: JSON.stringify({ message: multilineMessage }), message: multilineMessage, hasOriginal: true, truncated: true },
	{ raw: longPlainMessage, message: longPlainMessage, hasOriginal: true, truncated: true },
	{ raw: multilineMessage, message: multilineMessage, hasOriginal: true, truncated: true },
];
// Decode only the fixed formatter vocabulary. A source tag that escapes the
// formatter or an unexpected active element fails the smoke.
function readEventCell(markup: string) {
	assert.doesNotMatch(markup, /[\r\n]/, "The log cannot start a new Markdown block");
	const cell = /^<div><div>(.*?)<\/div>(?:<details><summary>Vis hele logghendelsen<\/summary><div style="font-family:monospace">(.*?)<\/div><\/details>)?<\/div>$/.exec(markup);
	assert.ok(cell, "Expected an immediately visible preview and optional in-row disclosure");
	const text = (html: string) => {
		const escaped = html.replaceAll('<span style="display:block;padding-left:1em">', "")
			.replaceAll("</span>", "").replaceAll("<br>", "\n");
		assert.doesNotMatch(escaped, /[<>]/, "Source markup must remain literal text");
		return escaped.replaceAll("&lt;", "<").replaceAll("&gt;", ">")
			.replaceAll("&#34;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");
	};
	return { preview: text(cell[1]), full: cell[2] === undefined ? undefined : text(cell[2]) };
}
const diagnosticFixtures = [
	{
		upstream: "dinesykmeldte-backend",
		upstream_status: 404,
		exception_type: "ResponseException",
		cause_type: "NotFoundException",
	},
	{
		upstream: "dinesykmeldte-backend",
		cause_type: "UnknownHostException",
		trace_id: diagnosticTrace,
	},
	{
		upstream: "database",
		exception_type: "SQLTransientConnectionException",
		cause_type: "SocketTimeoutException",
		sql_state: "08001",
		task_name: "no.nav.syfo.task.UpdateTask",
	},
	{
		upstream: "alice@example.com",
		cause_type: "12345678901",
		upstream_status: "bad value",
		sql_state: "private value",
		task_name: "alice@example.com",
	},
	{
		upstream: "dinesykmeldte-backend",
		exception_type: "TypeError",
		cause_type: "TypeError",
	},
	{},
];
const renderDetail = (query: string, overrides: Record<string, string> = {}) => {
	const values: Record<string, string> = {
		runtime_environment: "prod",
		app: diagnosticService,
		container: ".*",
		event: "dinesykmeldte_fetch_failed",
		code: "UPSTREAM_HTTP_ERROR",
		operation: "fetch_sykmeldt",
		level: "error",
		...overrides,
	};
	return query.replace(/\$\{([^:]+):doublequote\}/g, (_, name: string) =>
		JSON.stringify(values[name]),
	);
};
const runtimeLabels = {
	service_namespace: "team-esyfo",
	service_name: service,
	k8s_cluster_name: "prod",
	k8s_container_name: service,
	detected_level: "error",
};
const canonicalError = {
	event_type: "fixture_failed",
	error_code: "DEPENDENCY_UNAVAILABLE",
	operation: "fetch_record",
	upstream_status: 503,
	trace_id: safeTrace,
	message: "Synthetic message that must not enter summary tables",
	err: {
		type: "Error",
		message: "Synthetic dependency explanation",
		stack: "Synthetic safe stack",
		cause: { code: "ETIMEDOUT" },
	},
	errors: [
		{
			message: "Synthetic GraphQL diagnostic",
			extensions: { code: "INVALID_ARGUMENT" },
		},
	],
};
const systemDenial =
	"System user does not have access to nav_syfo_oppgi-narmesteleder resource";
type Fixture = {
	labels?: Record<string, string>;
	fields?: Record<string, unknown>;
	line?: string;
};
const fixtures: Fixture[] = [
	{},
	{ labels: { detected_level: "ERROR" } },
	{
		labels: { detected_level: "critical" },
		fields: {
			event_type: undefined,
			exception_type: "IllegalStateException",
			error_code: "500",
			trace_id: secondTrace,
		},
	},
	{
		labels: { detected_level: "FATAL" },
		line: "Synthetic fatal runtime failure",
	},
	{
		fields: {
			event_type: "invalid event type",
			error_code: "invalid code",
			operation: "invalid operation",
			trace_id: "invalid trace",
		},
	},
	{
		fields: {
			event_type: "zero_trace_failed",
			trace_id: "00000000000000000000000000000000",
		},
	},
	{ line: "{malformed synthetic JSON" },
	{
		fields: {
			event_type: undefined,
			error: { type: "NestedError" },
			error_code: 123,
			upstream_status: "invalid status",
			trace_id: secondTrace,
		},
	},
	{
		labels: { detected_level: "warn" },
		fields: {
			event_type: "api_request_rejected",
			rejection_reason: "INVALID_INPUT",
		},
	},
	{
		labels: { detected_level: "WARNING" },
		fields: {
			event_type: "api_request_rejected",
			rejection_reason: "invalid reason",
		},
	},
	{
		labels: { detected_level: "warn" },
		fields: {
			event_type: "api_request_rejected",
			rejection_reason: "UNSPECIFIED",
		},
	},
	{
		labels: { detected_level: "warn" },
		fields: { event_type: "api_request_rejected" },
	},
	// Unrelated levels, forwarded browser logs, sidecars and other scopes stay out.
	{ labels: { detected_level: "info" } },
	{ labels: { detected_level: "warn" } },
	{ labels: { detected_level: "warn" }, line: "api_request_rejected" },
	{ fields: { x_isFrontend: true } },
	{ labels: { x_isFrontend: "true" } },
	{
		labels: { kind: "log", detected_level: "warn" },
		fields: { event_type: "api_request_rejected" },
	},
	{ labels: { k8s_container_name: "cloudsql-proxy" } },
	{ labels: { k8s_cluster_name: "dev" } },
	{ labels: { service_namespace: "another-team" } },
	{ labels: { service_name: "another-service" } },
];
const browserFixtures = [
	'app_namespace="team-esyfo" app_environment="prod-gcp" type="TypeError"',
	'app_namespace="team-esyfo" app_environment="dev-gcp" type="TypeError"',
	'app_namespace="team-esyfo" type="TypeError"',
	'app_namespace="team-esyfo" app_environment="prod-gcp" type="UnboundedFixtureType"',
	'app_namespace="another-team" app_environment="prod-gcp" type="TypeError"',
	'app_environment="prod-gcp" type="TypeError"',
	'app_namespace="team-esyfo" app_environment="invalid" type="TypeError"',
	'malformed="unterminated synthetic line',
];

const browserMessageService = "dinesykmeldte";
const browserMessageFixtures = [
	' type="Error" value="Script error."',
	' type="TypeError" value="Failed to fetch"',
	' type="TypeError" value="Load failed"',
	' type="UnhandledRejection" value="Non-Error promise rejection: synthetic private@example.test"',
	' type="UnhandledRejection" value="Non-Error promise rejection captured with value: different fixture"',
	' type="UnhandledRejection" value=Other',
	' type="TypeError" value="caller with quoted value=\\"Script error.\\""',
	' type="Error" value="Different problem" context="nested value=\\"Failed to fetch\\""',
	' type="private@example.test" value="https://example.test/private/path"',
	' type="TypeError"',
];

type Vector = { metric: Record<string, string>; value: [number, string] };
type Stream = { stream: Record<string, string>; values: [string, string][] };
const total = (rows: Vector[]) =>
	rows.reduce((sum, row) => sum + Number(row.value[1]), 0);
const renderQuery = (query: string, app = service) =>
	query
		.replaceAll("${app:regex}", app)
		.replaceAll("${runtime_environment:regex}", "prod")
		.replaceAll("${browser_app:regex}", "dialogmote-frontend")
		.replaceAll("${service:raw}", app)
		.replaceAll("${service:doublequote}", JSON.stringify(app))
		.replaceAll("$__auto", "1h")
		.replaceAll("$__range", "1h");

async function waitForLoki(url: string) {
	for (let attempt = 0; attempt < 120; attempt++) {
		try {
			const response = await fetch(`${url}/ready`, {
				signal: AbortSignal.timeout(2000),
			});
			if (response.ok) return;
		} catch {
			// The local container is still starting.
		}
		await pause(500);
	}
	throw new Error("Local Loki did not become ready");
}

async function checkLogQueries(url: string) {
	const now = Date.now();
	const planEventTime = BigInt(now - 60000) * 1000000n;
	const planStream = {
		...runtimeLabels,
		service_name: planService,
		k8s_container_name: undefined,
	};
	const push = await fetch(`${url}/loki/api/v1/push`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			streams: [
				...["esyfo-narmesteleder", "texas", "texas-extra", ""].map(
					(container, index) => ({
						stream: {
							...runtimeLabels,
							service_name: "esyfo-narmesteleder",
							k8s_container_name: undefined,
						},
						values: [[
							String(BigInt(now - 95000 - index * 1000) * 1000000n),
							JSON.stringify({ message: "Synthetic source failure" }),
							container ? { k8s_container_name: container } : {},
						]],
					}),
				),
				{
					stream: { ...runtimeLabels, service_name: diagnosticService },
					values: diagnosticFixtures.map((fields, index) => [
						String(BigInt(now - 90000 - index * 1000) * 1000000n),
						JSON.stringify({
							event_type: "dinesykmeldte_fetch_failed",
							error_code: "UPSTREAM_HTTP_ERROR",
							operation: "fetch_sykmeldt",
							message:
								"Synthetic private payload alice@example.com 12345678901",
							...fields,
						}),
					]),
				},
				{
					stream: {
						...runtimeLabels,
						service_name: "dinesykmeldte-backend",
						detected_level: "info",
					},
					values: [
						[
							String(BigInt(now - 91000) * 1000000n),
							JSON.stringify({
								event_type: "lookup_completed",
								trace_id: diagnosticTrace,
							}),
						],
					],
				},
				...["esyfo-narmesteleder", "wrong-denial-service"].map((app) => ({
					stream: {
						...runtimeLabels,
						service_name: app,
						k8s_container_name: app,
						detected_level: "warn",
					},
					values: [
						[
							String(BigInt(now - 60000) * 1000000n),
							`Unhandled API exception\nForbiddenException: ${systemDenial}`,
						],
						[
							String(BigInt(now - 30000) * 1000000n),
							JSON.stringify({
								event_type: "api_request_rejected",
								rejection_reason: "INVALID_INPUT",
								message: systemDenial,
							}),
						],
					],
				})),
				{
					stream: {
						service_namespace: "team-esyfo",
						service_name: "pod-link-fixture",
						k8s_cluster_name: "prod",
					},
					values: [
						[
							String(BigInt(now - 60000) * 1000000n),
							"Synthetic previous container startup",
							{ k8s_pod_name: "old-pod" },
						],
						[
							String(BigInt(now - 30000) * 1000000n),
							"Synthetic replacement startup",
							{ k8s_pod_name: "replacement-pod" },
						],
					],
				},
				...["error", "warn"].map((level) => ({
					stream: {
						...runtimeLabels,
						service_name: "syfo-dokumentporten",
						detected_level: level,
					},
					values: [20, 21, 22]
						.map((minutes) => [
							String(BigInt(now - minutes * 60000) * 1000000n),
							JSON.stringify({
								...canonicalError,
								event_type:
									level === "warn" ? "api_request_rejected" : "fixture_failed",
							}),
						])
						.reverse(),
				})),
				...fixtures.map(({ labels, fields, line }, index) => ({
					stream: { ...runtimeLabels, ...labels },
					values: [
						[
							String(BigInt(now - 120000) * 1000000n + BigInt(index)),
							line ?? JSON.stringify({ ...canonicalError, ...fields }),
						],
					],
				})),
				{
					stream: { ...runtimeLabels, service_name: "trace-subset-fixture" },
					values: [
						safeTrace,
						undefined,
						"00000000000000000000000000000000",
						"invalid",
					].map((trace_id, index) => [
						String(BigInt(now - 120000) * 1000000n + BigInt(index)),
						JSON.stringify({ ...canonicalError, trace_id }),
					]),
				},
				{
					stream: { ...runtimeLabels, service_name: "details-fixture" },
					values: [
						{ event_type: "details_missing", trace_id: safeTrace },
						{
							event_type: "http_status_only",
							upstream_status: 503,
							trace_id: safeTrace,
						},
					].map((fields, index) => [
						String(BigInt(now - 120000) * 1000000n + BigInt(index)),
						JSON.stringify(fields),
					]),
				},
				{
					// Same service, cluster, namespace and severity as runtime. Only kind
					// identifies this Faro source; its app_environment is inside logfmt.
					stream: {
						...runtimeLabels,
						k8s_container_name: undefined,
						kind: "exception",
						service_name: diagnosticService,
					},
					values: browserFixtures.map((line, index) => [
						String(BigInt(now - 120000) * 1000000n + BigInt(index)),
						line,
					]),
				},
				{
					stream: { kind: "exception", service_name: browserMessageService },
					values: browserMessageFixtures.map((fields, index) => [
						String(BigInt(now - 120000) * 1000000n + BigInt(index)),
						'app_namespace="team-esyfo" app_environment="prod-gcp"' + fields,
					]),
				},
				{
					stream: { kind: "exception", service_name: "meroppfolging-frontend" },
					values: [
						'app_version="production" type="TypeError"',
						'app_version="development" type="TypeError"',
						'app_namespace="team-esyfo" app_environment="dev-gcp" type="TypeError"',
						'app_namespace="another-team" type="TypeError"',
					].map((line, index) => [
						String(BigInt(now - 120000) * 1000000n + BigInt(index)), line,
					]),
				},
				...[
					{ service_name: diagnosticService, kind: "log" },
					{ service_name: service, kind: "exception" },
				].map((labels) => ({
					stream: { ...runtimeLabels, ...labels, k8s_container_name: undefined },
					values: [[String(BigInt(now - 90000) * 1000000n), browserFixtures[0]]],
				})),
				{
					stream: { ...runtimeLabels, service_name: messageFixtureService, k8s_container_name: messageFixtureService },
					values: messageFixtures.map(({ raw }, index) => [
						String(planEventTime + BigInt(index)),
						raw,
					]),
				},
				{
					stream: planStream,
					values: [
						[
							String(planEventTime),
							JSON.stringify({
								event_type: "oppfolgingsplan_utkast_save_failed",
								upstream_status: 503,
								trace_id: safeTrace,
								message: "Synthetic private detail alice@example.com",
							}),
							{ k8s_container_name: planService, k8s_pod_name: "plan-pod" },
						],
						[String(planEventTime + 1n), "Synthetic unstructured failure"],
						[String(planEventTime + 2n), "Synthetic second failure"],
					],
				},
				{
					stream: { ...planStream, kind: "exception" },
					values: Array.from({ length: 73 }, (_, index) => [
						String(planEventTime + BigInt(index)),
						`${browserFixtures[0]} value="Script error."`,
					]),
				},
				{
					stream: { ...planStream, detected_level: "info" },
					values: [
						{ msg: "Plan read" },
						{ err: { message: "Connection lost" } },
						{ exception: { message: "Retry scheduled" } },
						{ state: "healthy" },
						{ x_isFrontend: true, message: "Forwarded from browser" },
					].map((body, index) => [
						String(planEventTime - 1000000000n + BigInt(index)),
						JSON.stringify(body),
						{ k8s_pod_name: "other-pod" },
					]),
				},
				{
					stream: { ...planStream, detected_level: "warn" },
					values: [
						[String(planEventTime - 2000000000n), "Plain text\nwith newline", { k8s_pod_name: "plan-pod" }],
					],
				},
			],
		}),
		signal: AbortSignal.timeout(10000),
	});
	assert.equal(push.status, 204, await push.text());
	const request = async (query: string, app = service, logs = false) => {
		const params = new URLSearchParams({ query: renderQuery(query, app) });
		if (logs) {
			params.set("start", String((now - 3600000) / 1000));
			params.set("end", String(now / 1000));
			params.set("limit", "100");
		} else {
			params.set("time", String(now / 1000));
		}
		const response = await fetch(
			`${url}/loki/api/v1/${logs ? "query_range" : "query"}?${params}`,
			{ signal: AbortSignal.timeout(10000) },
		);
		const body = await response.text();
		assert.equal(response.status, 200, body);
		return JSON.parse(body).data.result;
	};
	const controlPanels = buildControlRoomDashboard().spec.elements as Record<
		string,
		{
			spec: {
				data: {
					spec: {
						queries: Array<{ spec: { query: { spec: { expr: string } } } }>;
					};
				};
			};
		}
	>;
	const panelQuery = (id: number) =>
		controlPanels[`panel-${id}`].spec.data.spec.queries[0].spec.query.spec.expr;
	for (const [id, shortCount] of [["panel-32", 21]] as const) {
		const query =
			controlPanels[id].spec.data.spec.queries[0].spec.query.spec.expr;
		const total = (rows: Vector[]) =>
			rows.reduce((sum, row) => sum + Number(row.value[1]), 0);
		assert.equal(
			total(await request(query.replaceAll("$__range", "5m"))),
			shortCount,
		);
		assert.equal(
			total(await request(query.replaceAll("$__range", "1h"))),
			shortCount + 3,
		);
	}
	// Link fields have no text-changing Grafana mappings. Their query labels are
	// therefore the same strings that a person sees and follows in the table.
	const checkRowLinks = async (rows: Vector[], link: string) => {
		const records: Record<string, unknown>[] = [];
		for (const { metric, value } of rows) {
			const materialized = link
				.replace(/\$\{__data\.fields\["([^"]+)"\]\}/g, (_match, field) => {
					assert.equal(
						typeof metric[field],
						"string",
						`Missing link field ${field}`,
					);
					return encodeURIComponent(metric[field]);
				})
				.replaceAll("${runtime_environment:regex}", "prod")
				.replaceAll("${__from}", String(now - 3600000))
				.replaceAll("${__to}", String(now));
			assert.ok(
				!materialized.includes("${"),
				"All row-link variables are resolved",
			);
			const state = JSON.parse(
				new URL(materialized, "https://grafana.example.test").searchParams.get(
					"panes",
				) ?? "{}",
			).A;
			assert.deepEqual(state.range, {
				from: String(now - 3600000),
				to: String(now),
			});
			const logs: Stream[] = await request(
				state.queries[0].expr,
				service,
				true,
			);
			assert.equal(
				logs.reduce((count, { values }) => count + values.length, 0),
				Number(value[1]),
				`The log link must find every counted event for ${JSON.stringify(metric)}`,
			);
			for (const { stream, values } of logs) {
				assert.ok(
					!Object.keys(stream).some(
						(field) => field.startsWith("safe_") || field.endsWith("_display"),
					),
					"Explore must not expose derived query helpers",
				);
				for (const [, line] of values) {
					if (line.includes('"event_type":"fixture_failed"')) {
						const record = JSON.parse(line);
						records.push(record);
						assert.equal(
							record.message,
							canonicalError.message,
							"Original diagnostic message survives helper cleanup",
						);
						if (metric.service_name !== "trace-subset-fixture") {
							assert.equal(record.trace_id, safeTrace);
						}
						assert.deepEqual(
							record.err,
							canonicalError.err,
							"Native err, stack and cause survive helper cleanup",
						);
						assert.deepEqual(
							record.errors,
							canonicalError.errors,
							"GraphQL diagnostics survive helper cleanup",
						);
					}
				}
			}
		}
		return records;
	};
	const errors: Vector[] = await request(runtimeByClassificationQuery);
	const diagnosticGroups: Vector[] = await request(
		runtimeByClassificationQuery,
		diagnosticService,
	);
	assert.equal(
		diagnosticGroups.length,
		1,
		"Different technical causes retain the same stable group",
	);
	assert.equal(total(diagnosticGroups), 6);
	const samples: Stream[] = await request(
		renderDetail(recentErrorSamplesQuery),
		service,
		true,
	);
	assert.equal(
		samples.flatMap(({ values }) => values).length,
		6,
		"Every event remains visible, including missing trace and missing technical fields",
	);
	const details = samples.flatMap(({ values }) =>
		values.map(([, line]) => line),
	);
	assert.ok(
		details.includes(
			"dinesykmeldte-backend · HTTP 404 · ResponseException · Årsakstype: NotFoundException",
		),
		"Status must not hide either exception type",
	);
	assert.ok(
		details.includes(
			"dinesykmeldte-backend · Årsakstype: UnknownHostException",
		),
	);
	assert.ok(
		details.includes(
			"database · SQLTransientConnectionException · Årsakstype: SocketTimeoutException · SQLState 08001 · Jobb: no.nav.syfo.task.UpdateTask",
		),
		"Show the original SQLState without a derived database category",
	);
	assert.ok(
		details.includes("dinesykmeldte-backend · TypeError"),
		"Do not repeat an identical exception and cause type",
	);
	assert.equal(
		details.filter((line) => line === "Ingen diagnosefelt").length,
		2,
	);
	await checkRowLinks(
		[{ metric: samples[0].stream, value: diagnosticGroups[0].value }],
		runtimeErrorGroupDataLink(),
	);
	assert.doesNotMatch(
		JSON.stringify(samples),
		/alice@example|12345678901|Synthetic private/,
	);
	for (const { stream, values } of samples) {
		const time = Number(BigInt(values[0][0]) / 1000000n);
		assert.ok(Math.abs(Number(stream.context_from) - (time - 120000)) < 1000);
		assert.ok(Math.abs(Number(stream.context_to) - (time + 120000)) < 1000);
	}
	const selectedTraces: Stream[] = await request(
		renderDetail(selectedErrorTracesQuery),
		service,
		true,
	);
	assert.equal(selectedTraces.flatMap(({ values }) => values).length, 1);
	const decodeLink = (link: string) =>
		JSON.parse(
			new URL(
				link.replaceAll("${runtime_environment:raw}", "prod"),
				"https://grafana.test",
			).searchParams.get("panes")!,
		).A;
	const rowLink = (link: string, stream: Record<string, string>) => link.replace(
		/\$\{__data.fields\["([^"]+)"\]\}/g,
		(_, field: string) => {
			assert.ok(stream[field], `Required event link field ${field}`);
			return encodeURIComponent(stream[field]);
		},
	);
	for (const { stream, values } of samples) {
		const link = rowLink(serviceEventLogLink("${runtime_environment:raw}"), stream);
		const expr = decodeLink(link).queries[0].expr;
		const match: Stream[] = await request(expr, diagnosticService, true);
		assert.deepEqual(match.flatMap(({ values }) => values), [
			[values[0][0], "Synthetic private payload alice@example.com 12345678901"],
		], "A bookmarked error group opens the selected log message");
	}
	const serverEvents: Stream[] = await request(
		panelQuery(44), planService, true,
	);
	const rawPanelQuery = (params: URLSearchParams) =>
		panelQuery(45).replace(/\$\{(\w+):doublequote\}/g, (_, name: string) =>
			JSON.stringify(params.get(`var-${name}`) ?? ""),
		);
	const selectedLogs = async (href: string) => {
		const params = new URL(href, "https://grafana.test").searchParams;
		const query = panelQuery(46).replaceAll(
			"${server_log_source:doublequote}", JSON.stringify(params.get("var-server_log_source") ?? ""),
		);
		const rows: Stream[] = await request(query, params.get("var-service")!, true);
		return rows.flatMap(({ values }) => values.map(([, line]) => line)).sort();
	};
	const planPodLogs = ["Plain text\nwith newline", "Synthetic private detail alice@example.com"];
	const otherPodLogs = ["Plan read", "Connection lost", "Retry scheduled", '{"state":"healthy"}'];
	const allPlanLogs = [
		...planPodLogs, ...otherPodLogs, "Synthetic unstructured failure", "Synthetic second failure",
	];
	assert.deepEqual(await selectedLogs(serviceLogsLink(planService)), allPlanLogs.sort());
	assert.deepEqual(await selectedLogs(serviceLogsLink(planService, "plan-pod")), planPodLogs.sort());
	assert.deepEqual(await selectedLogs(serviceLogsLink(planService, "other-pod")), otherPodLogs.sort());
	assert.deepEqual(await selectedLogs(serviceLogsLink(planService, "")), []);
	assert.deepEqual(await selectedLogs(`/?var-service=${planService}`), []);
	// The line is the requested message. Free text must never become a Loki
	// label or data-link parameter, including for unstructured and nested errors.
	const checkMessageLabels = (labels: Record<string, string>) => {
		for (const field of Object.keys(labels)) {
			assert.ok([
				"service_name", "event_summary", "event_nanos", "event_from", "event_to",
				"event_pod", "event_container", "safe_trace_id", "trace_action", "original_action",
				"message_style",
			].includes(field), `Unexpected label in the server-event table: ${field}`);
		}
		assert.deepEqual(JSON.parse(labels.message_style), { whiteSpace: "pre-wrap", overflowWrap: "anywhere" });
		assert.doesNotMatch(JSON.stringify(labels), /alice@example|Synthetic|Short message|Nested (error|exception)|Failed to find Server Action/);
	};
	assert.equal(serverEvents.length, 3, "Faro exceptions in the same millisecond do not appear in server rows");
	for (const { stream, values } of serverEvents) {
		checkMessageLabels(stream);
		assert.equal(values.length, 1);
		const [eventTime, markup] = values[0];
		const { preview: message, full } = readEventCell(markup);
		assert.equal(stream.event_nanos, eventTime);
		const known = stream.event_container === planService;
		assert.equal(stream.event_summary, known ? "Kunne ikke lagre utkastet · HTTP 503" : undefined);
		assert.equal(stream.safe_trace_id || "", known ? safeTrace : "");
		assert.equal(stream.trace_action, known ? "Åpne trace" : undefined);
		assert.equal(stream.original_action, undefined);
		if (!known) {
			assert.equal(full, undefined);
			assert.match(message, /^Synthetic (unstructured|second) failure$/);
			continue;
		}
		assert.equal(message, "Synthetic private detail alice@example.com");
		assert.equal(JSON.parse(full!).message, message);
		const rawUrl = new URL(rowLink(serviceRawEventLink(), stream), "https://grafana.test");
		assert.equal(rawUrl.searchParams.get("viewPanel"), "panel-45");
		const eventMillis = Number(BigInt(eventTime) / 1000000n);
		assert.ok(Number(rawUrl.searchParams.get("from")) <= eventMillis);
		assert.ok(Number(rawUrl.searchParams.get("to")) > eventMillis);
		const clicked: Stream[] = await request(rawPanelQuery(rawUrl.searchParams), planService, true);
		const matches = clicked.flatMap(({ values }) => values);
		assert.equal(matches.length, 1, "The original excludes other nanoseconds in the same millisecond");
		assert.equal(matches[0][0], eventTime);
		assert.equal(JSON.parse(matches[0][1]).message, message);
		rawUrl.searchParams.delete("var-raw_event_nanos");
		assert.deepEqual(await request(rawPanelQuery(rawUrl.searchParams), planService, true), [],
			"Missing timestamp must not open a service-wide raw log");
	}
	const inlineMessages: Stream[] = await request(panelQuery(44), messageFixtureService, true);
	const byTimestamp = new Map(inlineMessages.flatMap(({ stream, values }) => {
		checkMessageLabels(stream);
		return values.map(([time, message]) => [time, { message, stream }] as const);
	}));
	assert.equal(byTimestamp.size, messageFixtures.length);
	for (const [index, fixture] of messageFixtures.entries()) {
		const time = String(planEventTime + BigInt(index));
		const row = byTimestamp.get(time);
		assert.ok(row, `Missing inline message at ${time}`);
		const { preview, full } = readEventCell(row.message);
		if (fixture.truncated) {
			const firstSixLines = fixture.message.split("\n", 6).join("\n");
			assert.equal(preview, Array.from(firstSixLines).slice(0, 400).join("") + "…");
		} else if (fixture.raw === structuredFallback) {
			assert.deepEqual(JSON.parse(preview), JSON.parse(fixture.raw));
		} else {
			assert.equal(preview, fixture.message);
		}
		assert.equal(row.stream.event_summary, undefined);
		assert.equal(row.stream.trace_action, undefined);
		assert.equal(row.stream.original_action, fixture.separate ? "Åpne hele logghendelsen" : undefined);
		if (fixture.hasOriginal) {
			assert.ok(full, `Missing inline detail for fixture ${index}`);
			if (fixture.raw.startsWith("{")) {
				assert.deepEqual(JSON.parse(full), JSON.parse(fixture.raw));
			} else {
				assert.equal(full, fixture.raw);
			}
			if (fixture.raw === exactNumericJson) {
				assert.match(full, /"counter": 9007199254740993,\s*"counter": 9007199254740994/);
			}
		} else {
			assert.equal(full, undefined);
		}
		if (fixture.separate) {
			assert.ok(row.message.length < 1000, "Large or complex source must stay out of the table payload");
			const url = new URL(rowLink(serviceRawEventLink(), row.stream), "https://grafana.test");
			const original: Stream[] = await request(rawPanelQuery(url.searchParams), messageFixtureService, true);
			assert.deepEqual(original.flatMap(({ values }) => values), [[time, fixture.raw]]);
		}
	}
	const tracePane = decodeLink(runtimeTraceLogsDataLink(diagnosticTrace));
	const correlated: Stream[] = await request(
		tracePane.queries[0].expr,
		service,
		true,
	);
	assert.deepEqual(
		new Set(correlated.map(({ stream }) => stream.service_name)),
		new Set([diagnosticService, "dinesykmeldte-backend"]),
	);
	for (const invalid of ["", "00000000000000000000000000000000"])
		assert.deepEqual(
			await request(
				decodeLink(runtimeTraceLogsDataLink(invalid)).queries[0].expr,
				service,
				true,
			),
			[],
		);
	const contextPane = decodeLink(
		runtimeEventContextDataLink().replace(
			/\$\{__data.fields\["([^"]+)"\]\}/g,
			(_, field: string) => encodeURIComponent(samples[0].stream[field]),
		),
	);
	assert.equal(
		Number(contextPane.range.to) - Number(contextPane.range.from),
		240000,
	);
	assert.doesNotMatch(contextPane.queries[0].expr, /detected_level|event_type/);
	assert.equal(
		(
			await request(
				renderDetail(selectedErrorGroupQuery()).replace(
					'error_level="error"',
					'error_level="fatal"',
				),
				service,
				true,
			)
		).length,
		0,
		"The selected severity is exact",
	);
	assert.equal(
		total(errors),
		8,
		"Only the eight eligible runtime errors count",
	);
	assert.deepEqual(
		[...new Set(errors.map(({ metric }) => metric.error_level))].sort(),
		["critical", "error", "fatal"],
	);
	const canonical = errors.find(
		({ metric }) => metric.error_type_display === "fixture_failed",
	);
	assert.equal(
		Number(canonical?.value[1]),
		2,
		"Case-insensitive levels share a signature",
	);
	assert.equal(canonical?.metric.error_code_display, "DEPENDENCY_UNAVAILABLE");
	assert.equal(canonical?.metric.operation_display, "fetch_record");
	assert.equal(
		canonical?.metric.error_details,
		"DEPENDENCY_UNAVAILABLE · fetch_record",
	);
	assert.ok(
		errors.some(
			({ metric }) => metric.error_type_display === "IllegalStateException",
		),
	);
	assert.equal(
		errors.find(({ metric }) => metric.error_level === "fatal")?.metric
			.error_details,
		"FATAL",
		"Severity without code or operation has no trailing separator",
	);
	const emptyDetails: Vector[] = await request(
		runtimeByClassificationQuery,
		"details-fixture",
	);
	assert.equal(total(emptyDetails), 2);
	assert.ok(
		emptyDetails.every(({ metric }) => !metric.error_details),
		"Absent details remain empty, not a separator or synthetic value",
	);
	const detailsTraces: Stream[] = await request(
		tracedRuntimeErrorsQuery,
		"details-fixture",
		true,
	);
	assert.equal(detailsTraces.flatMap(({ values }) => values).length, 2);
	assert.equal(
		detailsTraces.find(
			({ stream }) => stream.error_type_display === "http_status_only",
		)?.stream.error_details,
		"HTTP 503",
		"Upstream status without other details has no leading separator",
	);
	assert.equal(
		detailsTraces.find(
			({ stream }) => stream.error_type_display === "details_missing",
		)?.stream.error_details ?? "",
		"",
		"Trace records without details remain empty",
	);
	assert.ok(
		errors.some(({ metric }) => metric.error_type_display === "NestedError"),
	);
	assert.ok(
		errors.some(
			({ metric }) =>
				metric.error_level === "fatal" &&
				metric.error_type_display === "Ikke oppgitt av appen",
		),
	);
	assert.doesNotMatch(
		JSON.stringify(errors),
		/invalid event type|invalid code|invalid operation|Synthetic message/,
	);
	await checkRowLinks(errors, runtimeErrorGroupDataLink());
	await checkRowLinks(
		errors.filter(
			({ metric }) => metric.error_type_display === "fixture_failed",
		),
		runtimeErrorGroupDataLink(true),
	);
	const mixedTraces: Vector[] = await request(
		runtimeByClassificationQuery,
		"trace-subset-fixture",
	);
	assert.equal(total(mixedTraces), 4);
	const mixedRecords = await checkRowLinks(
		mixedTraces,
		runtimeErrorGroupDataLink(),
	);
	assert.deepEqual(
		new Set(mixedRecords.map(({ trace_id }) => trace_id)),
		new Set([
			safeTrace,
			undefined,
			"00000000000000000000000000000000",
			"invalid",
		]),
		"The normal log link preserves every original trace field, including missing or invalid IDs",
	);
	const tracedRecords = await checkRowLinks(
		mixedTraces.map(({ metric, value }) => ({
			metric,
			value: [value[0], "1"],
		})),
		runtimeErrorGroupDataLink(true),
	);
	assert.deepEqual(
		tracedRecords.map(({ trace_id }) => trace_id),
		[safeTrace],
		"The trace action opens only the valid non-zero trace subset of the same group",
	);
	const sourceGroups: Vector[] = await request(
		runtimeByClassificationQuery,
		"esyfo-narmesteleder",
	);
	assert.equal(
		sourceGroups.length, 4,
		"Identical app and sidecar events remain separate groups",
	);
	assert.equal(total(sourceGroups), 4);
	assert.equal(
		total(await request(runtimeByServiceQuery, "esyfo-narmesteleder")), 4,
		"Sidecar errors still count",
	);
	await checkRowLinks(sourceGroups, runtimeErrorGroupDataLink());
	for (const { metric } of sourceGroups) {
		const link = errorDetailsDataLink().replace(
			/\$\{__data.fields\["([^"]+)"\]\}/g,
			(_, field: string) => encodeURIComponent(metric[field]),
		);
		const params = new URL(link, "https://grafana.test").searchParams;
		const selected = {
			app: params.get("var-app")!,
			container: params.get("var-container")!,
			event: params.get("var-event")!,
			code: params.get("var-code")!,
			operation: params.get("var-operation")!,
			level: params.get("var-level")!,
		};
		const logs: Stream[] = await request(
			renderDetail(recentErrorSamplesQuery, selected), service, true,
		);
		assert.equal(
			logs.flatMap(({ values }) => values).length, 1,
			"Detail link preserves exact source, including texas vs texas-extra",
		);
		assert.equal(logs[0].stream.container_display, metric.container_display);
	}
	const legacy: Stream[] = await request(
		renderDetail(selectedErrorGroupQuery(), {
			app: "esyfo-narmesteleder", event: "Ikke oppgitt av appen",
			code: "—", operation: "—",
		}), service, true,
	);
	assert.equal(
		legacy.flatMap(({ values }) => values).length, 4,
		"Old links without a container still find every source",
	);
	const sourceGaps: Vector[] = await request(
		runtimeContractGapQuery, "esyfo-narmesteleder",
	);
	assert.equal(
		total(sourceGaps), 3,
		"Texas is not an app contract gap; missing and other sources remain visible",
	);
	await checkRowLinks(sourceGaps, runtimeContractGapDataLink());

	const contractGaps: Vector[] = await request(runtimeContractGapQuery);
	assert.equal(total(contractGaps), 5);
	await checkRowLinks(contractGaps, runtimeContractGapDataLink());
	assert.equal(total(await request(runtimeByServiceQuery)), 8);
	assert.ok(
		Math.abs(total(await request(runtimeTrendQuery)) - 8 / 60) < 1e-9,
		"The trend is errors per minute, not a zoom-dependent count",
	);

	const rejections: Vector[] = await request(runtimeRejectionsQuery);
	assert.equal(
		total(rejections),
		4,
		"Only structured WARN/Warning API rejections count",
	);
	assert.deepEqual(
		rejections.map(({ metric }) => metric.rejection_reason_display).sort(),
		["INVALID_INPUT", "Årsak ikke oppgitt"],
	);
	assert.ok(
		rejections.every(
			({ metric }) =>
				metric.error_details === "DEPENDENCY_UNAVAILABLE · fetch_record",
		),
		"API rejection details retain code and operation without changing group counts",
	);
	await checkRowLinks(rejections, runtimeRejectionDataLink());
	const systemRejections: Vector[] = await request(
		runtimeRejectionsQuery,
		"esyfo-narmesteleder",
	);
	assert.equal(
		total(systemRejections),
		2,
		"Legacy denial and canonical event count once each",
	);
	assert.deepEqual(
		systemRejections
			.map(({ metric }) => metric.rejection_reason_display)
			.sort(),
		["INVALID_INPUT", "Systembrukertilgang ikke innvilget"],
	);
	await checkRowLinks(systemRejections, runtimeRejectionDataLink());
	assert.equal(
		total(await request(runtimeRejectionsQuery, "wrong-denial-service")),
		1,
		"Legacy phrase must not classify another service; canonical event still counts",
	);
	const traces: Stream[] = await request(
		tracedRuntimeErrorsQuery,
		service,
		true,
	);
	assert.equal(
		traces.reduce((count, { values }) => count + values.length, 0),
		4,
	);
	assert.ok(
		traces.some(({ stream }) => stream.error_details.startsWith("CRITICAL")),
		"Trace details retain severity, not only code and operation",
	);
	assert.deepEqual(
		[...new Set(traces.map(({ stream }) => stream.safe_trace_id))].sort(),
		[safeTrace, secondTrace].sort(),
	);
	assert.doesNotMatch(
		JSON.stringify(traces),
		/Synthetic message|invalid status|invalid trace|00000000000000000000000000000000/,
	);
	assert.ok(
		traces.some(({ stream }) => stream.upstream_status_display === "503"),
	);
	assert.ok(
		traces.some(({ stream }) => stream.upstream_status_display === "—"),
	);
	for (const query of [
		runtimeTrendQuery,
		runtimeByServiceQuery,
		runtimeByClassificationQuery,
		runtimeRejectionsQuery,
		runtimeContractGapQuery,
	]) {
		assert.deepEqual(
			await request(query, "absent-fixture-service"),
			[],
			"Missing log evidence must not become a synthetic zero",
		);
	}
	assert.deepEqual(
		await request(tracedRuntimeErrorsQuery, "absent-fixture-service", true),
		[],
	);
	const browser = async (environment: string): Promise<Vector[]> =>
		request(
			browserByTypeQuery.replaceAll("${browser_environment:raw}", environment),
		);
	assert.equal(total(await browser("prod-gcp")), 2);
	const meroppfolging = "meroppfolging-frontend";
	const unknownFromCard = await request(panelQuery(49), meroppfolging);
	const browserLinkTarget = browserByTypeQuery
		.replaceAll("${browser_environment:raw}", "ukjent")
		.replaceAll("${browser_app:regex}", meroppfolging);
	assert.equal(total(unknownFromCard), 2, "Both version-only events have unknown environment");
	assert.equal(total(unknownFromCard), total(await request(browserLinkTarget)));
	assert.deepEqual(await request(panelQuery(40), meroppfolging), [], "No verified production event");
	assert.deepEqual(await request(panelQuery(49), diagnosticService), [], "Wrong service cannot open the unknown card");
	const browserPanel = buildControlRoomDashboard().spec.elements as Record<string, {
		spec: { vizConfig: { spec: { fieldConfig: { overrides: Array<{ properties: Array<{ id: string; value: unknown }> }> } } } };
	}>;
	const groupLink = browserPanel["panel-50"].spec.vizConfig.spec.fieldConfig.overrides
		.flatMap(({ properties }) => properties)
		.find(({ id }) => id === "links")!.value as Array<{ url: string }>;
	const groupPane = JSON.parse(new URL(groupLink[0].url, "https://grafana.test").searchParams.get("panes")!).A;
	const groups: Vector[] = await request(panelQuery(50), browserMessageService);
	assert.equal(total(groups), browserMessageFixtures.length);
	assert.equal(total(groups), total(await request(panelQuery(40), browserMessageService)));
	assert.deepEqual(await request(panelQuery(50), service), []);
	assert.deepEqual(await request(panelQuery(50), meroppfolging), []);
	for (const { metric, value } of groups) {
		assert.deepEqual(Object.keys(metric).sort(), ["action", "browser_group", "browser_type_display"]);
		assert.doesNotMatch(JSON.stringify(metric), /private|https:|synthetic/);
		const expr = groupPane.queries[0].expr
			.replaceAll('${__data.fields.browser_group}', metric.browser_group)
			.replaceAll('${__data.fields.browser_type_display}', metric.browser_type_display);
		const hits: Stream[] = await request(expr, browserMessageService, true);
		const lines = hits.flatMap(({ values }) => values.map(([, line]) => line));
		assert.equal(lines.length, Number(value[1]), metric.browser_group);
		assert.ok(lines.every((line) => !line.includes('app_namespace=')));
		if (metric.browser_group === "Skriptfeil uten kildedetaljer") assert.deepEqual(lines, ["Script error."]);
		if (metric.browser_group === "Nettleseren kunne ikke hente ressursen") assert.deepEqual(lines, ["Failed to fetch"]);
		if (metric.browser_group === "Innlasting mislyktes") assert.deepEqual(lines, ["Load failed"]);
	}
	assert.deepEqual(Object.fromEntries(groups.map(({ metric, value }) => [metric.browser_group, Number(value[1])])), {
		"Skriptfeil uten kildedetaljer": 1, "Nettleseren kunne ikke hente ressursen": 1,
		"Innlasting mislyktes": 1, "Promise avvist uten Error-objekt": 2,
		"Ubehandlet avvisning av en Promise": 1, "Typefeil i JavaScript": 2,
		"JavaScript-feil uten kjent signatur": 1, "Ukjent feiltype": 1,
	});
	const fleetBrowser: Vector[] = await request(browserErrorsByServiceQuery);
	const selectedBrowserErrorCountQuery = panelQuery(40);
	assert.deepEqual(
		Object.fromEntries(
			fleetBrowser.map(({ metric, value }) => [metric.service_name, value[1]]),
		),
		{ [diagnosticService]: "2", [planService]: "73", [browserMessageService]: String(browserMessageFixtures.length) },
		"Fleet counts only verified prod exceptions for configured browser identities",
	);
	assert.equal(
		total(await request(selectedBrowserErrorCountQuery, diagnosticService)),
		total(await browser("prod-gcp")),
		"The selected browser count and its prod drilldown cover the same events",
	);
	assert.deepEqual(
		await request(selectedBrowserErrorCountQuery, service), [],
		"A runtime name without a configured browser identity cannot claim Faro data",
	);
	assert.equal(total(await request(selectedBrowserErrorCountQuery, planService)), 73);
	assert.equal(total(await request(panelQuery(15), planService)), 3);
	assert.equal(total(await request(runtimeByServiceQuery, planService)), 3,
		"Server counts exclude all 73 Faro exceptions but retain log lines with no container or pod",
	);
	assert.equal(total(await browser("dev-gcp")), 1);
	assert.equal(total(await browser("ukjent")), 4);
	const browserRows = await browser("prod-gcp|dev-gcp|ukjent");
	assert.equal(total(browserRows), 7);
	assert.deepEqual(
		[
			...new Set(
				browserRows.map(({ metric }) => metric.browser_environment_display),
			),
		].sort(),
		["Produksjon", "Test", "Ukjent"],
	);
	await checkRowLinks(browserRows, browserErrorGroupDataLink());
	for (const { metric } of browserRows) {
		const apm = new URL(
			metric.browser_apm_path,
			"https://grafana.example.test",
		);
		assert.equal(
			apm.pathname,
			"/a/nais-apm-app/services/team-esyfo/dialogmote-frontend",
		);
		assert.equal(apm.searchParams.get("tab"), "frontend");
		assert.equal(
			apm.searchParams.get("environment"),
			(
				{ Produksjon: "prod", Test: "dev", Ukjent: null } as Record<
					string,
					string | null
				>
			)[metric.browser_environment_display],
		);
	}
	assert.ok(
		(await browser("prod-gcp")).some(
			({ metric }) => metric.browser_type_display === "Annen / ikke oppgitt",
		),
	);
	assert.deepEqual(await browser("absent-environment"), []);
	const podLink = new URL(
		runtimePodLogsDataLink("pod-link-fixture", "old-pod"),
		"https://grafana.example.test",
	);
	const podQuery = JSON.parse(podLink.searchParams.get("panes")!).A.queries[0]
		.expr;
	const podLogs: Stream[] = await request(podQuery, service, true);
	assert.equal(
		podLogs.flatMap(({ values }) => values).length,
		1,
		"Pod link must find structured metadata, excluding the replacement pod",
	);
	assert.equal(podLogs[0].values[0][1], "Synthetic previous container startup");
	console.log(
		"Loki: levels, signatures, exclusions, rejections, traces, browser environments, row-to-log parity, pod metadata links and empty results passed",
	);
}

type Sample = { labels: string; value: number };
type InputSeries = { series: string; values: string };
const kubeLabels = `namespace="team-esyfo",k8s_cluster_name="prod",deployment="${service}"`;
const series = (name: string, labels: string, value: number): InputSeries => ({
	series: `${name}{${labels}}`,
	values: `${value}+0x10`,
});
const expressionTest = (expr: string, samples: Sample[]) => ({
	expr: renderQuery(expr),
	eval_time: "10m",
	exp_samples: samples,
});

async function checkMetricQueries(directory: string) {
	const readyCases = [
		{
			name: "Half the desired pods are ready",
			ready: 1,
			desired: 2,
			ratio: 50,
		},
		{ name: "Observed zero ready pods", ready: 0, desired: 2, ratio: 0 },
		{ name: "Missing ready is unknown", desired: 2 },
		{ name: "Scaled to zero is not an outage", ready: 0, desired: 0 },
		{ name: "Missing desired is unknown", ready: 1 },
		{ name: "Missing all deployment data is unknown" },
	];
	const readiness = readyCases.map(({ name, ready, desired, ratio }) => ({
		name,
		interval: "1m",
		input_series: [
			...(ready === undefined
				? []
				: [series("kube_deployment_status_replicas_ready", kubeLabels, ready)]),
			...(desired === undefined
				? []
				: [series("kube_deployment_spec_replicas", kubeLabels, desired)]),
		],
		promql_expr_test: [
			expressionTest(
				selectedReadyRatioQuery,
				ratio === undefined
					? []
					: [{ labels: `{deployment="${service}"}`, value: ratio }],
			),
			expressionTest(
				readyRatioByServiceQuery,
				ratio === undefined
					? []
					: [{ labels: `{service_name="${service}"}`, value: ratio }],
			),
			expressionTest(
				lowestReadyRatioQuery,
				ratio === undefined ? [] : [{ labels: "{}", value: ratio }],
			),
		],
	}));
	const jobLabels =
		'namespace="team-esyfo",k8s_cluster_name="prod",job_name="esyfovarsel-job-fixture"';
	const jobCases = [
		{ name: "Observed failed job", failed: 1, notFailed: 0, expected: 1 },
		{
			name: "False condition is not failure",
			failed: 0,
			notFailed: 1,
			expected: 0,
		},
		{
			name: "Unknown condition is not a failure",
			failed: 0,
			unknown: 1,
			expected: 0,
		},
		{ name: "Missing true condition is unknown", notFailed: 1 },
		{ name: "Missing job series is unknown" },
	].map(({ name, failed, notFailed, unknown, expected }) => ({
		name,
		interval: "1m",
		input_series: [
			...(failed === undefined
				? []
				: [series("kube_job_failed", `${jobLabels},condition="true"`, failed)]),
			...(notFailed === undefined
				? []
				: [
						series(
							"kube_job_failed",
							`${jobLabels},condition="false"`,
							notFailed,
						),
					]),
			...(unknown === undefined
				? []
				: [
						series(
							"kube_job_failed",
							`${jobLabels},condition="unknown"`,
							unknown,
						),
					]),
		],
		promql_expr_test: [
			expressionTest(
				jobFailureQuery,
				expected === undefined ? [] : [{ labels: "{}", value: expected }],
			),
		],
	}));
	const fleetCases = [
		{ name: "Missing counters stay unknown" },
		{
			name: "No traffic stays unknown; observed restart counter stays zero",
			values: "0+0x10",
			expected: 0,
		},
		{
			name: "Multiple events on one service are counted as events",
			values: "0+1x10",
			expected: 10,
		},
	].map(({ name, values, expected }) => ({
		name,
		interval: "1m",
		input_series:
			values === undefined
				? []
				: [
						{
							series: `traces_spanmetrics_calls_total{service_namespace="team-esyfo",k8s_cluster_name="prod",service_name="${service}",span_kind="SPAN_KIND_SERVER",status_code="STATUS_CODE_ERROR"}`,
							values,
						},
						{
							series: `kube_pod_container_status_restarts_total{namespace="team-esyfo",k8s_cluster_name="prod",container="${service}",pod="${service}-fixture"}`,
							values,
						},
					],
		promql_expr_test: [fleetOtelErrorCountQuery, fleetRestartCountQuery].map(
			(query) =>
				expressionTest(
					query,
					expected === undefined ||
						(query === fleetOtelErrorCountQuery && expected === 0)
						? []
						: [{ labels: "{}", value: expected }],
				),
		),
	}));
	const successfulTraffic = {
		name: "Observed successful traffic without error series gives zero errors",
		interval: "1m",
		input_series: [
			{
				series: `traces_spanmetrics_calls_total{service_namespace="team-esyfo",k8s_cluster_name="prod",service_name="${service}",span_kind="SPAN_KIND_SERVER",status_code="STATUS_CODE_UNSET"}`,
				values: "0+1x10",
			},
		],
		promql_expr_test: [
			expressionTest(fleetOtelErrorCountQuery, [{ labels: "{}", value: 0 }]),
		],
	};
	const historicalRestarts = {
		name: "Selected hour includes older restarts; duplicates and replacement pods do not inflate totals",
		interval: "1m",
		input_series: [
			...["a", "b"].map((instance) => ({
				series: `kube_pod_container_status_restarts_total{namespace="team-esyfo",k8s_cluster_name="prod",container="${service}",pod="old",instance="${instance}"}`,
				values: "0+0x19 2+0x40",
			})),
			{
				series: `kube_pod_container_status_restarts_total{namespace="team-esyfo",k8s_cluster_name="prod",container="${service}",pod="replacement"}`,
				values: "_x30 0+0x29",
			},
		],
		promql_expr_test: ["5m", "15m", "1h"].map((window) => ({
			expr: fleetRestartCountQuery.replaceAll("$__range", window),
			eval_time: "60m",
			exp_samples: [{ labels: "{}", value: window === "1h" ? 2 : 0 }],
		})),
	};
	const reasonLabels = `namespace="team-esyfo",k8s_cluster_name="prod",container="${service}"`;
	const reasonCases = [
		{
			name: "An absent pod retains all historically observed reasons without duplicate exporters",
			input_series: [
				{
					series: `kube_pod_container_status_restarts_total{${reasonLabels},pod="old"}`,
					values: "0+0x19 5+0x10 stale _x29",
				},
				...["a", "b"].flatMap((instance) =>
					["Error", "OOMKilled"].map((reason) => ({
						series: `kube_pod_container_status_last_terminated_reason{${reasonLabels},pod="old",instance="${instance}",reason="${reason}"}`,
						values: "_x20 1+0x10 stale _x28",
					})),
				),
			],
			expected: ["Error", "OOMKilled"].map((reason) => ({
				labels: `{container="${service}",pod="old",reason="${reason}"}`,
				value: 1,
			})),
		},
		{
			name: "A measured pod without a reason is explicitly unknown",
			input_series: [
				{
					series: `kube_pod_container_status_restarts_total{${reasonLabels},pod="old"}`,
					values: "0+0x60",
				},
			],
			expected: [
				{
					labels: `{container="${service}",pod="old",reason="Ikke registrert"}`,
					value: 1,
				},
			],
		},
		{
			name: "Missing metrics do not invent pods or reasons",
			input_series: [],
			expected: [],
		},
	].map(({ name, input_series, expected }) => ({
		name,
		input_series,
		interval: "1m",
		promql_expr_test: [
			{
				expr: renderQuery(podTerminationReasonQuery),
				eval_time: "60m",
				exp_samples: expected,
			},
		],
	}));
	await writeFile(
		join(directory, "metrics.test.yml"),
		JSON.stringify({
			evaluation_interval: "1m",
			tests: [
				...readiness,
				...jobCases,
				...fleetCases,
				successfulTraffic,
				historicalRestarts,
				...reasonCases,
				{
					name: "Latest exit code follows the newest termination, not the largest historical code",
					interval: "1m",
					input_series: [
						...[
							{ instance: "old-exporter", time: 1200, code: 143 },
							{ instance: "new-exporter", time: 1800, code: 137 },
						].flatMap(({ instance, time, code }) => [
							{
								series: `kube_pod_container_status_last_terminated_timestamp{${reasonLabels},pod="old",instance="${instance}"}`,
								values: `${time}+0x30 stale _x29`,
							},
							{
								series: `kube_pod_container_status_last_terminated_exitcode{${reasonLabels},pod="old",instance="${instance}"}`,
								values: `${code}+0x30 stale _x29`,
							},
						]),
					],
					promql_expr_test: [
						{ query: podTerminationTimestampQuery, expected: 1800000 },
						{ query: podTerminationExitCodeQuery, expected: 137 },
						{
							query: podTerminationInPeriodQuery.replaceAll("${__from}", "0"),
							expected: 1,
						},
						{
							query: podTerminationInPeriodQuery.replaceAll(
								"${__from}",
								"2400000",
							),
							expected: 0,
						},
					].map(({ query, expected }) => ({
						expr: renderQuery(query),
						eval_time: "60m",
						exp_samples: [
							{ labels: `{container="${service}",pod="old"}`, value: expected },
						],
					})),
				},
				{
					name: "Missing termination data remains unknown",
					interval: "1m",
					input_series: [],
					promql_expr_test: [
						podTerminationTimestampQuery,
						podTerminationExitCodeQuery,
						podTerminationInPeriodQuery.replaceAll("${__from}", "0"),
					].map((query) => ({
						expr: renderQuery(query),
						eval_time: "60m",
						exp_samples: [],
					})),
				},
			],
		}),
	);
	const { stdout } = await exec("docker", [
		"run",
		"--rm",
		"--name",
		promtoolContainer,
		"--user",
		`${process.getuid?.() ?? 65534}:${process.getgid?.() ?? 65534}`,
		"--network",
		"none",
		"--read-only",
		"--tmpfs",
		"/tmp:rw,mode=1777",
		"--mount",
		`type=bind,source=${directory},target=/checks,readonly`,
		"--entrypoint",
		"/bin/promtool",
		"prom/prometheus:v3.13.1",
		"test",
		"rules",
		"/checks/metrics.test.yml",
	]);
	console.log(stdout.trim());
	console.log(
		"PromQL: readiness, job conditions and observed/absent fleet counters passed",
	);
}

const directory = await mkdtemp(join(tmpdir(), "observability-query-check-"));
let lokiStarted = false;
try {
	assert.match(
		process.env.DOCKER_HOST ?? "unix://",
		/^unix:\/\//,
		"Only a local Docker socket is allowed",
	);
	const { stdout: host } = await exec("docker", [
		"context",
		"inspect",
		"--format",
		"{{.Endpoints.docker.Host}}",
	]);
	assert.match(
		host.trim(),
		/^unix:\/\//,
		"Only a local Docker context is allowed",
	);
	await exec("docker", [
		"run",
		"--detach",
		"--name",
		lokiContainer,
		"--tmpfs",
		"/loki:rw,uid=10001,gid=10001",
		"--publish",
		"127.0.0.1::3100",
		"grafana/loki:3.6.0",
		"-config.file=/etc/loki/local-config.yaml",
	]);
	lokiStarted = true;
	const { stdout: binding } = await exec("docker", [
		"port",
		lokiContainer,
		"3100/tcp",
	]);
	assert.match(binding.trim(), /^127\.0\.0\.1:\d+$/);
	const url = `http://${binding.trim()}`;
	await waitForLoki(url);
	await checkLogQueries(url);
	await checkMetricQueries(directory);
	if (process.argv.includes("--preview")) {
		console.log(`LOKI_PREVIEW_URL=${url}`);
		console.log("Synthetic fixtures remain available until SIGINT or SIGTERM.");
		await new Promise<void>((resolve) => {
			const keepAlive = setInterval(() => undefined, 60000);
			const stop = () => {
				clearInterval(keepAlive);
				process.off("SIGINT", stop);
				process.off("SIGTERM", stop);
				resolve();
			};
			process.once("SIGINT", stop);
			process.once("SIGTERM", stop);
		});
	}
} finally {
	const cleanup = await Promise.allSettled([
		...(lokiStarted ? [exec("docker", ["rm", "--force", lokiContainer])] : []),
		exec("docker", ["rm", "--force", promtoolContainer]).catch(() => undefined),
	]);
	await rm(directory, { recursive: true, force: true });
	for (const result of cleanup) {
		if (result.status === "rejected") throw result.reason;
	}
}

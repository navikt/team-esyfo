import assert from "node:assert/strict";
import { test } from "node:test";
import {
	AID_TP2_DASHBOARD_UID,
	AID_TP2_DOCS_URL,
	type buildAidTiltakspakke2Dashboard,
	categories,
	serializeAidTiltakspakke2Dashboard,
} from "./aid-tiltakspakke-2.ts";
import {
	TP2_DIALOGMOTE_ELEMENTER,
	TP2_STEGOVERSIKT_FANER,
	TP2_STEGOVERSIKT_LENKER,
	tp2DialogmoteOpenedQuery,
	tp2MeldBehovSentQuery,
	tp2ReachQuery,
	tp2StegoversiktTabsQuery,
} from "./aid-tiltakspakke-2-queries.ts";

const dashboard = () =>
	JSON.parse(serializeAidTiltakspakke2Dashboard()) as ReturnType<
		typeof buildAidTiltakspakke2Dashboard
	>;
const panels = () => Object.values(dashboard().spec.elements);
const exprs = () =>
	panels().flatMap((p) =>
		p.spec.data.spec.queries.map((q) => q.spec.query.spec.expr),
	);

test("lives at its own address in the team folder and keeps tiltakspakke 1", () => {
	const d = dashboard();
	assert.equal(d.metadata.name, AID_TP2_DASHBOARD_UID);
	assert.notEqual(d.metadata.name, "aufd2lm");
	assert.equal(d.metadata.annotations["grafana.app/folder"], "K-1b-N_4k");
	assert.equal(d.spec.links[0].url, AID_TP2_DOCS_URL);
	assert.deepEqual(d.spec.variables, []);
});

test("every query is production-only and scoped to the TP2 contracts", () => {
	for (const expr of exprs()) {
		assert.doesNotMatch(expr, /\$\{env|\$\{environment|dev-gcp|vector\(0\)/);
		assert.match(expr, /app_environment="prod-gcp"/);
		assert.match(expr, /app_namespace="team-esyfo"/);
		assert.match(expr, /event_data_schema_version="1"/);
		assert.match(expr, /event_name="aid_(dialogmote|stegoversikt)"/);
		assert.doesNotMatch(expr, /page_url|session_id|user/);
	}
});

test("group comparisons only include the two experiment arms", () => {
	assert.match(tp2MeldBehovSentQuery, /\| gruppe=~"tiltak\|kontroll"/);
	assert.match(tp2MeldBehovSentQuery, /hendelse="sendt"/);
	assert.match(tp2ReachQuery, /hendelse="vist" \| gruppe="tiltak"/);
	assert.match(tp2ReachQuery, /\nor\n/);
});

test("closed category filters match the producer contracts and the labels", () => {
	const allowed = (query: string, field: string) =>
		query.match(new RegExp(`${field}=~"([^"]+)"`))?.[1].split("|");
	assert.deepEqual(allowed(tp2StegoversiktTabsQuery, "fane"), [
		...TP2_STEGOVERSIKT_FANER,
	]);
	assert.deepEqual(allowed(tp2DialogmoteOpenedQuery, "event_data_element"), [
		...TP2_DIALOGMOTE_ELEMENTER,
	]);
	const labelled = (field: keyof typeof categories) =>
		categories[field].map(([value]) => value);
	assert.deepEqual(labelled("fane"), [...TP2_STEGOVERSIKT_FANER]);
	assert.deepEqual(labelled("lenke"), [...TP2_STEGOVERSIKT_LENKER]);
	assert.deepEqual(labelled("element"), [...TP2_DIALOGMOTE_ELEMENTER]);
});

test("every panel explains that counts are events, not people or effect", () => {
	for (const panel of panels()) {
		assert.match(panel.spec.description, /ikke unike personer/);
		assert.match(panel.spec.description, /ikke effekt/);
		assert.equal(
			panel.spec.vizConfig.spec.fieldConfig.defaults.noValue,
			"Ingen registreringer",
		);
	}
});

test("bar gauges turn the category label into one horizontal bar each", () => {
	for (const panel of panels().filter(
		(p) => p.spec.vizConfig.group === "bargauge",
	)) {
		const [transformation] = panel.spec.data.spec.transformations;
		assert.equal(transformation.group, "rowsToFields");
		assert.equal(panel.spec.data.spec.queries[0].spec.refId, "A");
		const legend = panel.spec.data.spec.queries[0].spec.query.spec.legendFormat;
		const field = legend.slice(2, -2);
		assert.deepEqual(
			("mappings" in transformation.spec.options
				? transformation.spec.options.mappings
				: []
			).map((mapping) => mapping.fieldName),
			[field, "Value #A", "Time"],
		);
		assert.match(
			panel.spec.data.spec.queries[0].spec.query.spec.expr,
			new RegExp(`sum by \\(${field}\\)`),
		);
		assert.equal(panel.spec.vizConfig.spec.options.orientation, "horizontal");
	}
});

test("rows are laid out without overlap inside a 24-column grid", () => {
	const rows = dashboard().spec.layout.spec.rows;
	const used = new Set<string>();
	for (const row of rows) {
		const cells = new Set<string>();
		for (const { spec } of row.spec.layout.spec.items) {
			assert.ok(spec.x + spec.width <= 24);
			used.add(spec.element.name);
			for (let x = spec.x; x < spec.x + spec.width; x++)
				for (let y = spec.y; y < spec.y + spec.height; y++) {
					assert.ok(!cells.has(`${x},${y}`), `${spec.element.name} overlaps`);
					cells.add(`${x},${y}`);
				}
		}
	}
	assert.deepEqual(
		[...used].sort(),
		Object.keys(dashboard().spec.elements).sort(),
	);
});

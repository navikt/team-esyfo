import {
	tp2DialogmoteContentDetailsQuery,
	tp2DialogmoteLinksQuery,
	tp2DialogmoteOpenedQuery,
	tp2MeldBehovSentQuery,
	tp2MeldBehovSentTrendQuery,
	tp2MeldBehovViewsQuery,
	tp2ReachQuery,
	tp2ReachTrendQuery,
	tp2StegoversiktLinksQuery,
	tp2StegoversiktTabsQuery,
	tp2StegoversiktVisibilityQuery,
} from "./aid-tiltakspakke-2-queries.ts";
import {
	GRAFANA_VERSION,
	type GrafanaDashboardResource,
	LOKI_DATASOURCE_UID,
	layoutItem,
	TEAM_ESYFO_DASHBOARD_FOLDER_UID,
} from "./dashboard-kit.ts";

export const AID_TP2_DASHBOARD_UID = "aid-tiltakspakke-2";
export const AID_TP2_DOCS_URL =
	"https://navikt.github.io/team-esyfo/aid/tiltakspakke-2-dashboard";

type Category = readonly [value: string, label: string, color?: string];

export const categories = {
	flate: [
		["stegoversikt", "Stegoversikten i Dine sykmeldte", "purple"],
		["oversikt_arbeidsgiver", "Dialogmøtesiden · arbeidsgiver", "blue"],
		["oversikt_sykmeldt", "Dialogmøtesiden · sykmeldt", "green"],
		["meld_behov_arbeidsgiver", "«Meld behov» · arbeidsgiver", "yellow"],
	],
	gruppe: [
		["tiltak", "Tiltaksgruppen", "blue"],
		["kontroll", "Kontrollgruppen", "orange"],
	],
	fane: [
		["hold_kontakten", "Hold kontakten"],
		["oppfolgingsplan", "Oppfølgingsplan"],
		["dialogmote_1", "Dialogmøte 1"],
	],
	lenke: [
		["tilrettelegging", "Tilrettelegging"],
		["samtalestotte", "Samtalestøtte"],
		["oppfolgingsplan", "Oppfølgingsplan"],
		["slik_dialogmote_1", "Slik foregår dialogmøte 1"],
		["om_dialogmote", "Om dialogmøter"],
		["videre_oppfolging", "Videre oppfølging"],
		["kontakt_nav", "Kontakt Nav"],
	],
	hendelse: [
		["vist", "Vist på skjermen"],
		["skjul", "Lukket av brukeren"],
		["vis", "Åpnet av brukeren"],
		["aapnet", "Seksjon åpnet"],
		["lenke", "Lenke klikket"],
	],
	element: [
		["forberede", "Slik forbereder du deg"],
		["hvem_med", "Hvem andre kan være med"],
		["bidrag", "Hva du bidrar med"],
		["etter_mote", "Etter møtet"],
		["unntak", "Unntak fra dialogmøte"],
		["hjelp_utenom_mote", "Hjelp utenom dialogmøtet"],
		["idebanken", "Idébanken"],
		["hjelpemiddelsentral", "Hjelpemiddelsentralen"],
		["kontakt_nav", "Kontakt Nav"],
	],
} as const satisfies Record<string, readonly Category[]>;

type CategoryField = keyof typeof categories;

const query = (expr: string, refId: string, legend: string, range = false) => ({
	kind: "PanelQuery",
	spec: {
		refId,
		hidden: false,
		query: {
			kind: "DataQuery",
			group: "loki",
			version: "v0",
			datasource: { name: LOKI_DATASOURCE_UID },
			spec: {
				expr: expr.replaceAll(`\${env:text}`, "prod-gcp"),
				editorMode: "code",
				queryType: range ? "range" : "instant",
				legendFormat: legend,
			},
		},
	},
});

// Series names start with the category value, so anchor on that prefix.
const seriesOverrides = (field: CategoryField) =>
	(categories[field] as readonly Category[]).map(([value, label, color]) => ({
		matcher: { id: "byRegexp", options: `/^${value}(?:$|\\s|\\{)/` },
		properties: [
			{ id: "displayName", value: label },
			...(color
				? [{ id: "color", value: { mode: "fixed", fixedColor: color } }]
				: []),
		],
	}));

const tableColumns = {
	flate: "Flate",
	hendelse: "Hendelse",
	element: "Innhold",
} as const;

const valueMappings = (field: keyof typeof tableColumns) => ({
	matcher: { id: "byName", options: tableColumns[field] },
	properties: [
		{
			id: "mappings",
			value: [
				{
					type: "value",
					options: Object.fromEntries(
						(categories[field] as readonly Category[]).map(([value, text]) => [
							value,
							{ text },
						]),
					),
				},
			],
		},
	],
});

type PanelType = "bargauge" | "timeseries" | "table";

const transformations = (type: PanelType, field?: CategoryField) => {
	if (type === "bargauge")
		return [
			{
				kind: "Transformation",
				group: "rowsToFields",
				spec: {
					options: {
						mappings: [
							{ fieldName: field, handlerKey: "field.name" },
							{ fieldName: "Value #A", handlerKey: "field.value" },
							{ fieldName: "Time", handlerKey: "__ignore" },
						],
					},
				},
			},
		];
	if (type === "table")
		return [
			{
				kind: "Transformation",
				group: "organize",
				spec: {
					options: {
						excludeByName: { Time: true },
						renameByName: { ...tableColumns, "Value #A": "Hendelser" },
					},
				},
			},
		];
	return [];
};

const vizOptions = (type: PanelType) => {
	if (type === "bargauge")
		return {
			displayMode: "basic",
			orientation: "horizontal",
			valueMode: "text",
			namePlacement: "left",
			showUnfilled: false,
			sizing: "manual",
			minVizHeight: 28,
			maxVizHeight: 48,
			minVizWidth: 8,
			text: { titleSize: 14, valueSize: 20 },
			reduceOptions: { calcs: ["lastNotNull"], fields: "", values: false },
			legend: { displayMode: "list", placement: "bottom", showLegend: false },
		};
	if (type === "table")
		return {
			showHeader: true,
			cellHeight: "sm",
			footer: { show: false },
			sortBy: [{ displayName: "Hendelser", desc: true }],
		};
	return {
		legend: { displayMode: "list", placement: "bottom", showLegend: true },
		tooltip: { mode: "multi", sort: "desc" },
	};
};

const fieldDefaults = (type: PanelType, axisLabel?: string) => ({
	noValue: "Ingen registreringer",
	unit: type === "timeseries" ? "short" : "locale",
	decimals: 0,
	color: { mode: "palette-classic" },
	...(type === "bargauge"
		? { min: 0, fieldMinMax: false, displayName: `\${__field.name}` }
		: {}),
	...(type === "table" ? { custom: { filterable: true } } : {}),
	...(type === "timeseries"
		? {
				custom: {
					drawStyle: "line",
					lineWidth: 2,
					fillOpacity: 8,
					showPoints: "never",
					spanNulls: false,
					axisLabel,
				},
			}
		: {}),
});

const panel = (
	id: number,
	title: string,
	description: string,
	spec:
		| { type: "bargauge"; expr: string; field: CategoryField }
		| {
				type: "timeseries";
				expr: string;
				field: CategoryField;
				axisLabel: string;
		  }
		| { type: "table"; expr: string },
) => ({
	kind: "Panel",
	spec: {
		id,
		title,
		description,
		links: [],
		data: {
			kind: "QueryGroup",
			spec: {
				queries: [
					query(
						spec.expr,
						"A",
						spec.type === "table" ? "Hendelser" : `{{${spec.field}}}`,
						spec.type === "timeseries",
					),
				],
				queryOptions: {},
				transformations: transformations(
					spec.type,
					spec.type === "table" ? undefined : spec.field,
				),
			},
		},
		vizConfig: {
			kind: "VizConfig",
			group: spec.type,
			version: GRAFANA_VERSION,
			spec: {
				fieldConfig: {
					defaults: fieldDefaults(
						spec.type,
						spec.type === "timeseries" ? spec.axisLabel : undefined,
					),
					overrides:
						spec.type === "table"
							? (["flate", "hendelse", "element"] as const).map(valueMappings)
							: seriesOverrides(spec.field),
				},
				options: vizOptions(spec.type),
			},
		},
	},
});

const row = (
	title: string,
	items: ReturnType<typeof layoutItem>[],
	collapse = false,
) => ({
	kind: "RowsLayoutRow",
	spec: {
		title,
		collapse,
		hideHeader: false,
		layout: { kind: "GridLayout", spec: { items } },
	},
});

const events =
	"Teller registrerte hendelser, ikke unike personer, virksomheter eller sykefravær. Ingen registreringer betyr ikke dokumentert null bruk, og tallene viser ikke effekt.";
const trend =
	"Punktene viser overlappende 24-timersvinduer, ikke kalenderdager. Ikke summer punktene.";
const dialogmoteContent =
	"Bare tiltaksgruppen ser dialogmøteinnholdet, men disse hendelsene har ikke med gruppen. Faro slår sammen to like hendelser rett etter hverandre, så samme seksjon åpnet to ganger på rad teller én gang.";
const stegoversikt =
	"Stegoversikten vises bare for ledere med minst én virksomhet i tiltaksgruppen.";

export const buildAidTiltakspakke2Dashboard = () => {
	const elements = {
		"panel-1": panel(
			1,
			"Visninger av tiltakene",
			`${events} Dialogmøtesidene og «Meld behov»: én visning per sidevisning der tiltaksgruppen ble bekreftet. ${stegoversikt} Stegoversikten teller én gang per sidevisning når kortet kommer inn i skjermbildet. Visning betyr ikke at innholdet er lest. Flatene er ikke trinn i en trakt.`,
			{ type: "bargauge", expr: tp2ReachQuery, field: "flate" },
		),
		"panel-2": panel(
			2,
			"Visninger av tiltakene · rullerende døgn",
			`${events} ${trend}`,
			{
				type: "timeseries",
				expr: tp2ReachTrendQuery,
				field: "flate",
				axisLabel: "Visninger per rullerende døgn",
			},
		),
		"panel-3": panel(
			3,
			"«Meld behov» vist",
			`${events} Arbeidsgivers skjema for å melde behov for dialogmøte. Begge grupper får skjemaet. Tiltaksgruppen får i tillegg en introduksjon og andre ledetekster. Samme leder kan åpne skjemaet flere ganger.`,
			{ type: "bargauge", expr: tp2MeldBehovViewsQuery, field: "gruppe" },
		),
		"panel-4": panel(
			4,
			"Møtebehov sendt",
			`${events} Telles når skjemaet er sendt og lagret. Ikke del sendt på vist: én leder kan vise skjemaet mange ganger, og gruppene kan ha ulikt antall sykefravær. Effekten på møtebehov måles i datafortellingen for tiltakspakke 2, ikke her.`,
			{ type: "bargauge", expr: tp2MeldBehovSentQuery, field: "gruppe" },
		),
		"panel-5": panel(
			5,
			"Møtebehov sendt · rullerende døgn",
			`${events} ${trend} Forskjeller mellom gruppene dokumenterer ikke effekt.`,
			{
				type: "timeseries",
				expr: tp2MeldBehovSentTrendQuery,
				field: "gruppe",
				axisLabel: "Sendt per rullerende døgn",
			},
		),
		"panel-6": panel(
			6,
			"Faner valgt",
			`${events} ${stegoversikt} Brukeren bytter fane. Fanen «Hold kontakten» er valgt fra start, og den teller bare når brukeren går tilbake til den.`,
			{ type: "bargauge", expr: tp2StegoversiktTabsQuery, field: "fane" },
		),
		"panel-7": panel(
			7,
			"Lenker klikket",
			`${events} ${stegoversikt} Klikk på lenker i stegoversikten. Klikk betyr ikke at siden bak lenken ble lest.`,
			{ type: "bargauge", expr: tp2StegoversiktLinksQuery, field: "lenke" },
		),
		"panel-8": panel(
			8,
			"Vist, lukket og åpnet",
			`${events} ${stegoversikt} Vist på skjermen teller én gang per sidevisning, også når kortet er lukket. Kortet starter åpent på brede skjermer og lukket på smale. Lukket og åpnet av brukeren er klikk på knappen som skjuler eller viser innholdet. Mange lukkinger kan bety at kortet er i veien, eller at brukeren er ferdig med det.`,
			{
				type: "bargauge",
				expr: tp2StegoversiktVisibilityQuery,
				field: "hendelse",
			},
		),
		"panel-9": panel(
			9,
			"Seksjoner åpnet",
			`${events} ${dialogmoteContent} Gjelder dialogmøtesidene for arbeidsgiver og sykmeldt og introduksjonen til «Meld behov». Åpnet betyr ikke lest.`,
			{ type: "bargauge", expr: tp2DialogmoteOpenedQuery, field: "element" },
		),
		"panel-10": panel(
			10,
			"Lenker klikket",
			`${events} ${dialogmoteContent} Klikk på eksterne lenker i dialogmøteinnholdet.`,
			{ type: "bargauge", expr: tp2DialogmoteLinksQuery, field: "element" },
		),
		"panel-11": panel(
			11,
			"Innhold per flate",
			`${events} ${dialogmoteContent} Fordeling på flate, slik at arbeidsgiver og sykmeldt kan sammenlignes. Antall visninger av hver flate står øverst i dashboardet.`,
			{ type: "table", expr: tp2DialogmoteContentDetailsQuery },
		),
	};
	return {
		apiVersion: "dashboard.grafana.app/v2",
		kind: "Dashboard",
		metadata: {
			name: AID_TP2_DASHBOARD_UID,
			annotations: { "grafana.app/folder": TEAM_ESYFO_DASHBOARD_FOLDER_UID },
		},
		spec: {
			title: "AID · Bruk av tiltakspakke 2",
			description:
				"Produksjon: om tiltakene for dialogmøte 1 når fram, og hvilket innhold som brukes. Registrerte hendelser, ikke effekt.",
			editable: true,
			annotations: [],
			cursorSync: "Off",
			elements,
			layout: {
				kind: "RowsLayout",
				spec: {
					rows: [
						row("Når tiltakene fram? · tiltaksgruppen", [
							layoutItem("panel-1", 0, 0, 12, 7),
							layoutItem("panel-2", 12, 0, 12, 7),
						]),
						row("«Meld behov» · tiltaksgruppen og kontrollgruppen", [
							layoutItem("panel-3", 0, 0, 8, 6),
							layoutItem("panel-4", 8, 0, 8, 6),
							layoutItem("panel-5", 16, 0, 8, 6),
						]),
						row("Stegoversikten i Dine sykmeldte · tiltaksgruppen", [
							layoutItem("panel-6", 0, 0, 7, 7),
							layoutItem("panel-7", 7, 0, 10, 7),
							layoutItem("panel-8", 17, 0, 7, 7),
						]),
						row("Dialogmøtesidene · tiltaksgruppen", [
							layoutItem("panel-9", 0, 0, 12, 8),
							layoutItem("panel-10", 12, 0, 12, 8),
							layoutItem("panel-11", 0, 8, 24, 8),
						]),
					],
				},
			},
			links: [
				{
					title: "Om tallene",
					tooltip: "",
					type: "link",
					url: AID_TP2_DOCS_URL,
					targetBlank: true,
					icon: "info",
					tags: [],
					asDropdown: false,
					includeVars: false,
					keepTime: false,
				},
				{
					title: "Feiloversikt",
					tooltip: "",
					type: "link",
					url: "https://grafana.nav.cloud.nais.io/d/team-esyfo-feiloversikt",
					targetBlank: true,
					icon: "external link",
					tags: [],
					asDropdown: false,
					includeVars: false,
					keepTime: true,
				},
			],
			liveNow: false,
			preload: false,
			tags: ["team-esyfo", "aid", "produktbruk", "managed-as-code"],
			timeSettings: {
				autoRefresh: "15m",
				autoRefreshIntervals: ["5m", "15m", "1h"],
				fiscalYearStartMonth: 0,
				from: "now-7d",
				to: "now",
				hideTimepicker: false,
				timezone: "browser",
			},
			variables: [],
		},
	} satisfies GrafanaDashboardResource;
};

export const serializeAidTiltakspakke2Dashboard = () =>
	`${JSON.stringify(buildAidTiltakspakke2Dashboard(), null, 2)}\n`;

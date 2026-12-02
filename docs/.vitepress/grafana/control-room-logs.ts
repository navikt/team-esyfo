import { dataLink, GRAFANA_VERSION, grafanaVariable } from "./dashboard-kit.ts";
import { lokiQuery, queryGroup } from "./error-drilldown.ts";
import { apmDataLink } from "./runtime-links.ts";
import {
	forwardedBrowserLogFilter,
	readMessage,
	runtimeKindFilter,
} from "./runtime-logql.ts";

export const hiddenLogVariable = (name: string) => ({
	kind: "CustomVariable",
	spec: {
		name,
		label: name,
		hide: "hideVariable",
		query: "",
		current: { text: "", value: "" },
		options: [],
		allowCustomValue: true,
		includeAll: false,
		multi: false,
		skipUrlSync: false,
		valuesFormat: "csv",
	},
});
export const serviceLogScope = "server_log_source";
export const serviceLogScopePattern =
	"^(Alle podder|Pod [a-z0-9][a-z0-9.-]{0,252})$";

const source = grafanaVariable("server_log_source:doublequote");
// The general service link sets "Alle podder". A missing pod name in a pod link or
// opening the panel without a source must yield an empty result.
export const serviceLogsQuery = `{service_namespace="team-esyfo", k8s_cluster_name="prod", service_name=${grafanaVariable("service:doublequote")}}
${runtimeKindFilter}
| label_format service_log_all="Alle podder", service_log_pod=\`{{ if .k8s_pod_name }}Pod {{ .k8s_pod_name }}{{ else }}Alle podder{{ end }}\`
| service_log_all=${source} or service_log_pod=${source}
| drop service_log_all, service_log_pod
${forwardedBrowserLogFilter}
${readMessage}`;

export const nativeLogPanel = (
	id: number,
	title: string,
	description: string,
	query: ReturnType<typeof lokiQuery>,
	links: ReturnType<typeof dataLink>[] = [],
) => ({
	kind: "Panel",
	spec: {
		id,
		title,
		description,
		links,
		data: queryGroup(query),
		vizConfig: {
			kind: "VizConfig",
			group: "logs",
			version: GRAFANA_VERSION,
			spec: {
				fieldConfig: { defaults: {}, overrides: [] },
				options: {
					showTime: true,
					showLabels: false,
					showCommonLabels: false,
					wrapLogMessage: true,
					prettifyLogMessage: true,
					enableLogDetails: true,
					showLogContextToggle: false,
					dedupStrategy: "none",
					sortOrder: "Descending",
				},
			},
		},
	},
});

export const serviceLogsPanel = () => {
	const query = lokiQuery("Serverlogger", serviceLogsQuery, "range");
	Object.assign(query.spec.query.spec, { maxLines: 200 });
	return nativeLogPanel(
		46,
		`Serverlogger · ${grafanaVariable("server_log_source:text")}`,
		"De 200 nyeste serverloggene på alle nivåer for valgt tjeneste eller pod. Viser meldingstekst når den finnes. JSON uten meldingsfelt vises med innrykk.",
		query,
		[
			dataLink(
				"Åpne tjenesten i NAIS APM",
				apmDataLink(grafanaVariable("service:raw")),
			),
		],
	);
};

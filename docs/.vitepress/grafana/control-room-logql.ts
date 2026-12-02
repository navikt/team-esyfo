import { grafanaVariable } from "./dashboard-kit.ts";
import { browserTypeLabels, dashboardBrowserRegex } from "./error-drilldown.ts";
import { browserEnvironmentLogfmt, browserEnvironmentPipeline } from "./runtime-logql.ts";

const productionBrowserErrors = (selectedService = "", withMessage = false) =>
	`{kind="exception", service_name=~"${dashboardBrowserRegex}"${selectedService}}
${browserEnvironmentLogfmt(withMessage)}
| browser_environment="prod-gcp"`;

export const browserErrorsByServiceQuery = `sum by (service_name) (count_over_time(${productionBrowserErrors()}
| keep service_name
[$__range]))`;

const selectedBrowserMatcher = `, service_name="${grafanaVariable("service:raw")}"`;

export const selectedBrowserErrorCountQuery = `sum(count_over_time(${productionBrowserErrors(selectedBrowserMatcher)}
| keep service_name
[$__range]))`;

// logfmt respects quotation and escaping. Only these fixed descriptions and
// allowlisted JS types survive the keep stage of the metric query.
const browserGroup = [
	'{{ if or (eq .value "Script error.") (eq .value "Script error") }}Skriptfeil uten kildedetaljer',
	'{{ else if eq .value "Failed to fetch" }}Nettleseren kunne ikke hente ressursen',
	'{{ else if eq .value "Load failed" }}Innlasting mislyktes',
	'{{ else if or (eq .value "Non-Error promise rejection") (hasPrefix "Non-Error promise rejection " (.value | default "")) (hasPrefix "Non-Error promise rejection:" (.value | default "")) }}Promise avvist uten Error-objekt',
	'{{ else if eq .browser_type_display "UnhandledRejection" }}Ubehandlet avvisning av en Promise',
	'{{ else if eq .browser_type_display "TypeError" }}Typefeil i JavaScript',
	'{{ else if eq .browser_type_display "Error" }}JavaScript-feil uten kjent signatur',
	'{{ else if eq .browser_type_display "Annen / ikke oppgitt" }}Ukjent feiltype',
	'{{ else }}Annen nettleserfeil{{ end }}',
].join("");
const selectedBrowserGroupPipeline = `${productionBrowserErrors(selectedBrowserMatcher, true)}
${browserTypeLabels}
| label_format browser_group=\`${browserGroup}\``;

export const selectedBrowserGroupsQuery = `sum by (browser_group, browser_type_display, action) (count_over_time(${selectedBrowserGroupPipeline}
| label_format action=\`Les hendelser\`
| keep browser_group, browser_type_display, action
[$__range]))`;

export const selectedBrowserGroupMessagesQuery = `${selectedBrowserGroupPipeline}
| browser_group=\`${grafanaVariable('__data.fields.browser_group')}\`
| browser_type_display=\`${grafanaVariable('__data.fields.browser_type_display')}\`
| line_format \`{{ if .value }}{{ .value }}{{ else }}{{ .browser_group }} · {{ .browser_type_display }}{{ end }}\`
| keep service_name`;

// This client sends its environment as app.version. Keep unattributed events
// available for this surface without treating them as verified production.
export const meroppfolgingBrowserService = "meroppfolging-frontend";
export const meroppfolgingUnknownBrowserCountQuery = `sum(count_over_time({kind="exception", service_name="${meroppfolgingBrowserService}", service_name="${grafanaVariable("service:raw")}"}
${browserEnvironmentPipeline}
| browser_environment="ukjent"
| keep service_name
[$__range]))`;

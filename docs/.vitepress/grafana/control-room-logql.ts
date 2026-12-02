import { grafanaVariable } from "./dashboard-kit.ts";
import { dashboardBrowserRegex } from "./error-drilldown.ts";
import { browserEnvironmentPipeline } from "./runtime-logql.ts";

const productionBrowserErrors = (selectedService = "") =>
	`{kind="exception", service_name=~"${dashboardBrowserRegex}"${selectedService}}
${browserEnvironmentPipeline}
| browser_environment="prod-gcp"
| keep service_name`;

export const browserErrorsByServiceQuery = `sum by (service_name) (count_over_time(${productionBrowserErrors()}
[$__range]))`;

export const selectedBrowserErrorCountQuery = `sum(count_over_time(${productionBrowserErrors(
	`, service_name="${grafanaVariable("service:raw")}"`,
)}
[$__range]))`;

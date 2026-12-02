import { grafanaVariable } from "./dashboard-kit.ts";
import { lokiExploreDataLink } from "./runtime-links.ts";
import { readMessage, runtimeErrorPipeline } from "./runtime-logql.ts";

const rowField = (name: string) => grafanaVariable(`__data.fields["${name}"]`);
export const serviceErrors = (serviceMatcher: string, environment = "prod") =>
	`{service_namespace="team-esyfo", k8s_cluster_name="${environment}", service_name=${serviceMatcher}}
${runtimeErrorPipeline}`;

// Preserve both a missing source and real Kubernetes DNS names in data links.
const sourceKey = (field: string) =>
	`{{ if and .${field} (not (regexReplaceAll "^[a-z0-9][a-z0-9.-]{0,252}$" .${field} "")) }}{{ .${field} }}{{ else }}-{{ end }}`;
export const eventLocator = `| label_format event_nanos=\`{{ unixEpochNanos (__timestamp__) }}\`, event_pod=\`${sourceKey("k8s_pod_name")}\`, event_container=\`${sourceKey("k8s_container_name")}\``;

export const eventWindowLabels = `| label_format event_from=\`{{ sub (unixEpochMillis (__timestamp__)) 1 }}\`, event_to=\`{{ add (unixEpochMillis (__timestamp__)) 1 }}\``;

export const singleEventQuery = (
	service: string,
	nanos: string,
	pod: string,
	container: string,
	environment = "prod",
) =>
	`${serviceErrors(service, environment)}
${eventLocator}
| event_nanos=${nanos} | event_pod=${pod} | event_container=${container}
| drop event_nanos, event_pod, event_container`;

const quotedRow = (name: string) => `"${rowField(name)}"`;
export const serviceEventLogLink = (environment = "prod") => {
	const exactEvent = singleEventQuery(
		quotedRow("service_name"),
		quotedRow("event_nanos"),
		quotedRow("event_pod"),
		quotedRow("event_container"),
		environment,
	);
	return lokiExploreDataLink(`${exactEvent}\n${readMessage}`, {
		from: rowField("event_from"),
		to: rowField("event_to"),
	});
};

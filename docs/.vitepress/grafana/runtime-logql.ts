export const runtimeNoiseFilter =
	"| k8s_container_name !~ `secure-logs-fluentbit|cloudsql-proxy|wonderwall|elector`";

export const runtimeErrorLevelFilter =
	"| detected_level=~`(?i)(error|critical|fatal)`";

// next-logger can expose x_isFrontend as structured metadata or only in the
// JSON line. Filter both representations while retaining non-JSON runtime logs.
export const forwardedBrowserLogFilter = `| x_isFrontend!="true"
| json forwarded_browser="x_isFrontend"
| forwarded_browser!="true"
| drop forwarded_browser, __error__, __error_details__`;

// A service may also have Faro streams; they have a non-empty kind.
// Real runtime logs can lack both pod and container metadata.
export const runtimeKindFilter = '| kind=""';

export const runtimeErrorPipeline = `${runtimeKindFilter}
${runtimeNoiseFilter}
${runtimeErrorLevelFilter}
${forwardedBrowserLogFilter}`;

export const runtimeRejectionPipeline = `${runtimeKindFilter}
${runtimeNoiseFilter}
| detected_level=~\`(?i)(warn|warning)\`
${forwardedBrowserLogFilter}
| regexp "(?P<legacy_system_denial>System user does not have access to nav_syfo_oppgi-narmesteleder resource)"
| json event_type
| drop __error__, __error_details__
| event_type="api_request_rejected" or (service_name="esyfo-narmesteleder" and legacy_system_denial!="")`;

// The overview and its drilldown must agree on which observations are from prod.
export const browserEnvironmentLogfmt = (withMessage = false) => `| logfmt type, app_namespace, app_environment${withMessage ? ", value" : ""}
| label_format browser_parse_error=\`{{ .__error__ }}\`
| drop __error__, __error_details__
| app_namespace="" or app_namespace="team-esyfo"
| label_format browser_environment=\`{{ if and (eq .browser_parse_error "") (eq .app_namespace "team-esyfo") (or (eq .app_environment "prod-gcp") (eq .app_environment "dev-gcp")) }}{{ .app_environment }}{{ else }}ukjent{{ end }}\``;

export const browserEnvironmentPipeline = browserEnvironmentLogfmt();

export const logMessageParser =
	'| json log_message="message", log_msg="msg", nested_error="err.message", nested_exception="exception.message"';
export const messageLine = `| line_format \`{{ if .log_message }}{{ .log_message }}{{ else if .log_msg }}{{ .log_msg }}{{ else if .nested_error }}{{ .nested_error }}{{ else if .nested_exception }}{{ .nested_exception }}{{ else }}{{ __line__ }}{{ end }}\``;
export const readMessage = `${logMessageParser}
${messageLine}
| drop log_message, log_msg, nested_error, nested_exception, __error__, __error_details__`;

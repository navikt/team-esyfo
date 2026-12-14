import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";
import { areas } from "./areas";

function buildAreaSidebar() {
	return areas.map((area) => ({
		text: `${area.emoji} ${area.name}`,
		collapsed: true,
		items: [
			{ text: "Oversikt", link: area.path },
			...("subpages" in area ? area.subpages : []),
		],
	}));
}

export default withMermaid(
	defineConfig({
		title: "Team eSyfo",
		description: "Dokumentasjon for Team eSyfo",
		lang: "nb",
		appearance: "dark",
		base: "/team-esyfo/",
		lastUpdated: true,
		srcExclude: ["README.md"],
		themeConfig: {
			nav: [
				{ text: "Kom i gang", link: "/kom-i-gang" },
				{ text: "Områder", link: "/omrader/" },
				{ text: "AID", link: "/aid/" },
				{ text: "Utvikling", link: "/utvikling/" },
				{ text: "Design", link: "/design/" },
				{ text: "Dataanalyse", link: "/dataanalyse/" },
				{ text: "Verktøy", link: "/verktoy/" },
				{ text: "Ordbok", link: "/ordbok" },
				{
					text: "GitHub",
					link: "https://github.com/navikt/team-esyfo",
					target: "_blank",
					rel: "noopener noreferrer",
				},
			],
			search: {
				provider: "local",
				options: {
					detailedView: true,
					translations: {
						button: {
							buttonText: "Søk",
							buttonAriaLabel: "Søk",
						},
						modal: {
							displayDetails: "Vis detaljert liste",
							resetButtonTitle: "Nullstill søk",
							backButtonTitle: "Lukk søk",
							noResultsText: "Ingen resultater for",
							footer: {
								selectText: "velg",
								navigateText: "naviger",
								closeText: "lukk",
							},
						},
					},
				},
			},
			editLink: {
				pattern: "https://github.com/navikt/team-esyfo/edit/main/docs/:path",
				text: "Rediger denne siden på GitHub",
			},
			sidebar: [
				{
					text: "Kom i gang",
					items: [{ text: "Onboarding", link: "/kom-i-gang" }],
				},
				{
					text: "Områder",
					items: [
						{ text: "Oversikt", link: "/omrader/" },
						...buildAreaSidebar(),
					],
				},
				{
					text: "AID",
					collapsed: false,
					items: [
						{ text: "Oversikt", link: "/aid/" },
						{ text: "Funksjonelle endringer", link: "/aid/endringer" },
						{ text: "Dulte-tiltak (nudgelab)", link: "/aid/dulte-tiltak" },
						{ text: "Måling", link: "/aid/maaling" },
						{ text: "Dashboard: om tallene", link: "/aid/dashboard" },
						{
							text: "Tiltakspakke 2: om tallene",
							link: "/aid/tiltakspakke-2-dashboard",
						},
						{ text: "Resultatmåling: datakrav", link: "/aid/resultatmaaling" },
						{ text: "Datakilder og gjenbruk", link: "/aid/datakilder" },
					],
				},
				{
					text: "Verktøy",
					collapsed: false,
					items: [
						{ text: "Oversikt", link: "/verktoy/" },
						{ text: "Grillmester", link: "/verktoy/grillmester" },
						{ text: "CI/CD", link: "/verktoy/ci-cd" },
						{ text: "Flaggskipet", link: "/verktoy/flaggskipet" },
					],
				},
				{
					text: "Utvikling",
					collapsed: false,
					items: [
						{ text: "Oversikt", link: "/utvikling/" },
						{ text: "Teamarbeid og tavla", link: "/utvikling/teamarbeid" },
						{
							text: "Observability",
							collapsed: false,
							items: [
								{
									text: "Runtimeinventar",
									link: "/utvikling/observability/runtimeinventar",
								},
								{
									text: "Kafka-kontrakter",
									link: "/utvikling/observability/kafka-kontrakter",
								},
								{
									text: "Browserkontrakt",
									link: "/utvikling/observability/browserkontrakt",
								},
								{
									text: "Avvikling (historikk)",
									link: "/utvikling/observability/avvikling-syfooppfolgingsplanservice",
								},
								{
									text: "Alert-register",
									link: "/utvikling/observability/alert-register",
								},
								{
									text: "Legg til en god logg",
									link: "/utvikling/observability/gode-logger",
								},
								{
									text: "Runtime-feilkontrakt",
									link: "/utvikling/observability/runtime-feilkontrakt",
								},
								{
									text: "Feiloversikt",
									link: "/utvikling/observability/feildrilldown",
								},
								{
									text: "Kontrollrom",
									link: "/utvikling/observability/kontrollrom",
								},
								{
									text: "Runbooks",
									collapsed: true,
									items: [
										{
											text: "Oversikt",
											link: "/utvikling/observability/runbooks/",
										},
										{
											text: "HTTP og runtime",
											link: "/utvikling/observability/runbooks/http-runtime",
										},
										{
											text: "Browser",
											link: "/utvikling/observability/runbooks/browser",
										},
										{
											text: "Pipelines og jobber",
											link: "/utvikling/observability/runbooks/pipelines-og-jobber",
										},
										{
											text: "Texas og identitetstilbydere",
											link: "/utvikling/observability/runbooks/texas",
										},
										{
											text: "syfomotebehov tilgjengelighet",
											link: "/utvikling/observability/runbooks/syfomotebehov-tilgjengelighet",
										},
										{
											text: "Oppfølgingsplan deserialisering",
											link: "/utvikling/observability/runbooks/oppfolgingsplan-deserialisering",
										},
									],
								},
							],
						},
						{
							text: "Frontend",
							collapsed: false,
							items: [
								{ text: "Oversikt", link: "/utvikling/frontend/" },
								{
									text: "Bygg og kjør",
									link: "/utvikling/frontend/bygg-og-kjor",
								},
								{ text: "Testing", link: "/utvikling/frontend/testing" },
								{ text: "Linting", link: "/utvikling/frontend/linting" },
								{ text: "Verktøy", link: "/utvikling/frontend/verktoy" },
							],
						},
						{
							text: "Backend",
							collapsed: false,
							items: [
								{ text: "Oversikt", link: "/utvikling/backend/" },
								{
									text: "Bygg og kjør",
									link: "/utvikling/backend/bygg-og-kjor",
								},
								{ text: "Testing", link: "/utvikling/backend/testing" },
								{ text: "Linting", link: "/utvikling/backend/linting" },
								{ text: "Verktøy", link: "/utvikling/backend/verktoy" },
								{
									text: "Cloud SQL: lesetilgang til view",
									link: "/utvikling/backend/cloudsql-iam-view",
								},
								{
									text: "API-testing (Bruno)",
									link: "/utvikling/backend/verktoy#bruno",
								},
							],
						},
						{ text: "Repositories", link: "/utvikling/repositories" },
						{
							text: "Beste praksis",
							collapsed: false,
							items: [
								{
									text: "Pull requests",
									link: "/utvikling/beste-praksis/pull-request",
								},
							],
						},
					],
				},
				{
					text: "Design",
					collapsed: false,
					items: [{ text: "Oversikt", link: "/design/" }],
				},
				{
					text: "Dataanalyse",
					collapsed: false,
					items: [{ text: "Oversikt", link: "/dataanalyse/" }],
				},
				{
					text: "Ordbok",
					items: [{ text: "Begreper", link: "/ordbok" }],
				},
			],
			socialLinks: [
				{ icon: "github", link: "https://github.com/navikt/team-esyfo" },
			],
			lastUpdated: {
				text: "Sist oppdatert",
				formatOptions: {
					dateStyle: "long",
					timeStyle: "short",
					forceLocale: true,
				},
			},
			outline: {
				label: "På denne siden",
			},
			docFooter: {
				prev: "Forrige side",
				next: "Neste side",
			},
			footer: {
				message: "Laget av Team eSyfo ❤️",
			},
		},
	}),
);

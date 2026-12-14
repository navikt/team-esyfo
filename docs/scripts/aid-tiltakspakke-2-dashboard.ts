import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
	AID_TP2_DASHBOARD_UID,
	serializeAidTiltakspakke2Dashboard,
} from "../.vitepress/grafana/aid-tiltakspakke-2.ts";

const output = resolve(`public/grafana/${AID_TP2_DASHBOARD_UID}.json`);
const expected = serializeAidTiltakspakke2Dashboard();
if (process.argv[2] === "export") {
	await mkdir(dirname(output), { recursive: true });
	await writeFile(output, expected, "utf8");
	console.log(`Eksporterte dashboard til ${output}`);
} else if (!process.argv[2] || process.argv[2] === "check") {
	if ((await readFile(output, "utf8")) !== expected) {
		throw new Error(
			"Dashboardartefakten for tiltakspakke 2 er utdatert. Kjør pnpm aid-tiltakspakke-2-dashboard:export.",
		);
	}
	console.log(`Dashboardartefakt OK: ${output}`);
} else {
	throw new Error("Bruk check eller export.");
}

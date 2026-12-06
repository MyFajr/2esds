import { readFileSync } from "node:fs";

// Emits ESLint JSON results as GitHub Actions annotations, then exits with
// a non-zero code when any error-level finding exists. Keeps the quality
// gate strict while making lint failures visible in the PR view.
const [, , reportPath] = process.argv;
const results = JSON.parse(readFileSync(reportPath, "utf8"));
let failed = false;
for (const file of results) {
	for (const message of file.messages) {
		const severity = message.severity === 2 ? "error" : "warning";
		if (message.severity === 2) {
			failed = true;
		}
		const relative = file.filePath.replace(process.cwd() + "/", "");
		const rule = message.ruleId ?? "parse-error";
		const line = message.line ?? 1;
		const column = message.column ?? 1;
		if (message.severity === 2) {
			console.error(`${relative}:${line}:${column} ${rule}: ${message.message}`);
		}
		console.log(
			`::${severity} file=${relative},line=${line},col=${column}::${rule}: ${message.message}`,
		);
	}
}
process.exit(failed ? 1 : 0);

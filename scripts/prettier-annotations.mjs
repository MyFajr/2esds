import { readFileSync } from "node:fs";

// Emits prettier --check results as GitHub Actions annotations, then exits
// with a non-zero code when any file would be reformatted. Keeps the quality
// gate strict while making format failures visible in the PR view.
const [, , reportPath] = process.argv;
const text = readFileSync(reportPath, "utf8");
process.stdout.write(text);
let failed = false;
for (const line of text.split("\n")) {
	const match = line.match(/^\[warn\]\s+(.+?)\s*$/);
	if (!match) continue;
	failed = true;
	console.error(`Prettier format required: ${match[1]}`);
	console.log(`::error file=${match[1]}::prettier: file would be reformatted`);
}
if (/\[error\]/.test(text)) {
	failed = true;
	console.log("::error::prettier reported a parse error; see the job log");
}
process.exit(failed ? 1 : 0);

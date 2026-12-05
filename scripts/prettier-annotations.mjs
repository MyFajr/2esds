import { readFileSync } from "node:fs";
import prettier from "prettier";

// Emits prettier --check results as GitHub Actions annotations, then exits
// with a non-zero code when any file would be reformatted. Keeps the quality
// gate strict while making format failures visible in the PR view.
const [, , reportPath] = process.argv;
const text = readFileSync(reportPath, "utf8").replace(/\u001b\[[0-9;]*m/g, "");
console.log(text);
let failed = false;
for (const line of text.split("\n")) {
	const match = line.match(/^\[warn\]\s+(.+?)\s*$/);
	if (!match || !/\.(?:ts|tsx|js|mjs|json|md)$/.test(match[1])) continue;
	failed = true;
	console.log(`::error file=${match[1]}::prettier: file would be reformatted`);
	const options = await prettier.resolveConfig(match[1]);
	const formatted = await prettier.format(readFileSync(match[1], "utf8"), {
		...options,
		filepath: match[1],
	});
	console.log(`--- FORMATTED START: ${match[1]} ---`);
	console.log(formatted);
	console.log(`--- FORMATTED END: ${match[1]} ---`);
}
if (/\[error\]/.test(text)) {
	failed = true;
	console.log("::error::prettier reported a parse error; see the job log");
}
process.exit(failed ? 1 : 0);

import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const RUNTIME_FORBIDDEN_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
	{
		pattern: /from\s+["'](node:)?fs(\/\w+)?["']|require\(\s*["'](node:)?fs(\/\w+)?["']/,
		label: "fs",
	},
	{ pattern: /from\s+["'](node:)?path["']|require\(\s*["'](node:)?path["']/, label: "path" },
	{ pattern: /from\s+["'](node:)?os["']|require\(\s*["'](node:)?os["']/, label: "os" },
	{
		pattern:
			/from\s+["'](node:)?(child_process|http|https|net|crypto)["']|require\(\s*["'](node:)?(child_process|http|https|net|crypto)["']/,
		label: "node process/net APIs",
	},
	{ pattern: /from\s+["']electron["']|require\(\s*["']electron["']/, label: "electron" },
	{ pattern: /\bNodeJS\b|\bprocess\.versions\b/, label: "Node globals" },
];

function listRuntimeSources(): string[] {
	const output = execSync('git ls-files "src/**/*.ts" "src/**/*.tsx"', {
		encoding: "utf8",
		cwd: __dirname + "/../..",
	});
	return output.split("\n").filter((file) => file.length > 0);
}

describe("package F Android-compatible runtime IO", () => {
	it("keeps plugin runtime sources free of Node/Electron dependencies", () => {
		const violations: string[] = [];
		for (const file of listRuntimeSources()) {
			const source = execSync(`git show ":${file}"`, {
				encoding: "utf8",
				cwd: __dirname + "/../..",
				maxBuffer: 8 * 1024 * 1024,
			});
			for (const { pattern, label } of RUNTIME_FORBIDDEN_PATTERNS) {
				if (pattern.test(source)) {
					violations.push(`${file}: ${label}`);
				}
			}
		}
		expect(violations).toEqual([]);
	});
});

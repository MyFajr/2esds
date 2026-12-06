import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = join(__dirname, "..", "..", "src");

function listSourceFiles(dir: string): string[] {
	const entries = readdirSync(dir);
	const files: string[] = [];
	for (const entry of entries) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) files.push(...listSourceFiles(full));
		else if (entry.endsWith(".ts")) files.push(full);
	}
	return files;
}

const STALE_MARKERS = [
	"Temporary trigger for the formatting workflow",
	"removed after commit readback",
];

describe("stage4 source hygiene", () => {
	it("keeps production sources free of stale workflow-trigger markers (T33-F-001 regression)", () => {
		const violations: string[] = [];
		for (const file of listSourceFiles(SRC_ROOT)) {
			const text = readFileSync(file, "utf8");
			for (const marker of STALE_MARKERS) {
				if (text.includes(marker)) violations.push(`${file}: ${marker}`);
			}
		}
		expect(violations).toEqual([]);
	});

	it("keeps the style injector free of the no-op capability probe (T33-F-002 regression)", () => {
		const injector = readFileSync(
			join(SRC_ROOT, "platform", "obsidian", "styles", "style-injector.ts"),
			"utf8",
		);
		expect(injector.includes("if (root.style?.setProperty)")).toBe(false);
	});
});

import { describe, expect, it } from "vitest";
import applySource from "../../src/core/visualization/apply.ts?raw";
import styleInjectorSource from "../../src/platform/obsidian/styles/style-injector.ts?raw";

const STALE_APPLY_MARKERS = [
	"Temporary trigger for the formatting workflow",
	"removed after commit readback",
];

describe("stage4 source hygiene", () => {
	it("keeps apply.ts free of stale workflow-trigger markers (T33-F-001 regression)", () => {
		for (const marker of STALE_APPLY_MARKERS) {
			expect(applySource.includes(marker)).toBe(false);
		}
	});

	it("keeps the style injector free of the no-op capability probe (T33-F-002 regression)", () => {
		expect(styleInjectorSource.includes("if (root.style?.setProperty)")).toBe(false);
	});
});

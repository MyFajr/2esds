import { describe, expect, it } from "vitest";
import { createLivePreviewExtensions } from "../../src/platform/obsidian/live-preview/live-preview-adapter";
import {
	resolveReadingViewStyleRoot,
	clearAllEsdsRoots,
} from "../../src/platform/obsidian/reading-view/reading-view-adapter";

describe("F11 Stage4 adapter surface", () => {
	it("exports live-preview extension factory", () => {
		expect(typeof createLivePreviewExtensions).toBe("function");
	});

	it("exports reading-view style root resolver", () => {
		expect(typeof resolveReadingViewStyleRoot).toBe("function");
	});

	it("clearAllEsdsRoots is idempotent on empty document-like roots", () => {
		const fake = {
			querySelectorAll: () => [],
		} as unknown as ParentNode;
		expect(() => clearAllEsdsRoots(fake)).not.toThrow();
		expect(() => clearAllEsdsRoots(fake)).not.toThrow();
	});
});

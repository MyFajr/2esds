import { describe, expect, it } from "vitest";
import { computeLazyWindow } from "../../src/features/catalogs/lazy-window";

describe("computeLazyWindow", () => {
	it("bounds page slices for lazy/DOM-limited rendering", () => {
		const win = computeLazyWindow(100, 2, 12);
		expect(win.start).toBe(24);
		expect(win.end).toBe(36);
		expect(win.pageIndex).toBe(2);
	});

	it("clamps beyond last page", () => {
		const win = computeLazyWindow(25, 99, 10);
		expect(win.pageIndex).toBe(2);
		expect(win.start).toBe(20);
		expect(win.end).toBe(25);
	});
});

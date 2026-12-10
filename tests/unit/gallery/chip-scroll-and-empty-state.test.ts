import { describe, expect, it, vi } from "vitest";
import { RU } from "../../../src/features/shared-ui/i18n-ru";
import { createUiRuntime, findByAttr, findAll } from "../../helpers/ui-harness";
import type { FakeEl } from "../../helpers/ui-harness";

function findStrip(root: FakeEl): FakeEl | null {
	return findAll(root, (el) => el.className === "esds-category-strip")[0] ?? null;
}

describe("Cycle04 F09: category strip scroll affordance", () => {
	it("renders scroll buttons with accessible labels", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const back = findByAttr(ui.root, "data-esds-strip-scroll", "back");
		const forward = findByAttr(ui.root, "data-esds-strip-scroll", "forward");
		expect(back).not.toBeNull();
		expect(forward).not.toBeNull();
		expect(back?.attrs.get("aria-label")).toBe(RU.scrollStripBack);
		expect(forward?.attrs.get("aria-label")).toBe(RU.scrollStripForward);
	});

	it("scrolls the strip by 80% of the visible width on button click", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const strip = findStrip(ui.root);
		expect(strip).not.toBeNull();
		const stripEl = strip as unknown as {
			scrollBy?: (options: { left: number; behavior: string }) => void;
			clientWidth?: number;
			scrollWidth?: number;
			scrollLeft?: number;
		};
		const scrollBy = vi.fn();
		stripEl.scrollBy = scrollBy;
		stripEl.clientWidth = 300;
		stripEl.scrollWidth = 900;
		stripEl.scrollLeft = 0;
		const forward = findByAttr(ui.root, "data-esds-strip-scroll", "forward");
		forward?.dispatch("click");
		expect(scrollBy).toHaveBeenCalledWith({ left: 240, behavior: "smooth" });
		stripEl.scrollLeft = 900;
		const back = findByAttr(ui.root, "data-esds-strip-scroll", "back");
		back?.dispatch("click");
		expect(scrollBy).toHaveBeenLastCalledWith({ left: -240, behavior: "smooth" });
	});

	it("buttons are disabled when the strip does not overflow", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const back = findByAttr(ui.root, "data-esds-strip-scroll", "back");
		const forward = findByAttr(ui.root, "data-esds-strip-scroll", "forward");
		expect(back?.disabled).toBe(true);
		expect(forward?.disabled).toBe(true);
	});
});

describe("Cycle04 F09: empty-state illustration", () => {
	it("renders an illustrated empty state when the catalog page is empty", () => {
		const ui = createUiRuntime();
		ui.catalogs.replaceAll([]);
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const emptyState = findByAttr(ui.root, "data-esds-empty", "palette");
		expect(emptyState).not.toBeNull();
		const illustration = findAll(
			ui.root,
			(el) => el.className === "esds-empty-illustration",
		)[0];
		expect(illustration).not.toBeUndefined();
		expect(illustration?.attrs.get("aria-hidden")).toBe("true");
		expect(
			illustration?.children.filter((c) => c.className.includes("esds-empty-swatch")),
		).toHaveLength(3);
		expect(emptyState?.textContent ?? "").toContain(RU.noItemsMatch);
		expect(emptyState?.textContent ?? "").toContain(RU.emptyStateHint);
	});
});

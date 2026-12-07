import { describe, expect, it } from "vitest";
import { RU } from "../../../src/features/shared-ui/i18n-ru";
import { createUiRuntime, findByAttr } from "../../helpers/ui-harness";

describe("Gallery Albums and selection bulk bar", () => {
	it("renders albums grid for category destination", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("category", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.textContent).toContain(RU.albumsTitle);
		expect(findByAttr(ui.root, "data-esds-albums", "palette")).not.toBeNull();
		expect(ui.root.textContent).toContain(RU.createCategory);
	});

	it("renders bulk action bar in selection mode", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("selection-mode", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.textContent).toContain(RU.selectionTitle);
		expect(ui.root.textContent).toContain(RU.selectAll);
		expect(ui.root.textContent).toContain(RU.bulkFavorite);
		expect(ui.root.textContent).toContain(RU.bulkTrash);
		expect(ui.root.textContent).toContain(RU.exitSelection);
	});

	it("supports large density value on navigation state", () => {
		const ui = createUiRuntime();
		ui.nav.setDensity("large");
		expect(ui.nav.getState().density).toBe("large");
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.getAttribute("data-esds-density")).toBe("large");
	});
});

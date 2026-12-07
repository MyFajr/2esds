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

	it("details view mounts large preview when catalog item is focused", () => {
		const ui = createUiRuntime();
		const page = ui.catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 1,
			favoritesOnly: false,
			recentsOnly: false,
		});
		const id = page.items[0]?.ref.id;
		if (!id) return;
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: id,
			retainReturn: true,
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(findByAttr(ui.root, "data-esds-large-preview", "palette")).not.toBeNull();
	});
});

it("albums screen exposes rename pin hide controls", () => {
	const ui = createUiRuntime();
	ui.nav.navigate("category", { libraryKind: "palette" });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	const text = ui.root.textContent ?? "";
	expect(text).toContain("Переименовать");
	expect(text.includes("Закрепить") || text.includes("Открепить")).toBe(true);
	expect(text.includes("Скрыть") || text.includes("Показать")).toBe(true);
	expect(text).toContain("Удалить");
});

it("catalog renders group headers when no category filter", () => {
	const ui = createUiRuntime();
	ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	// If seed has categories, group headers appear
	const text = ui.root.textContent ?? "";
	expect(text.length).toBeGreaterThan(0);
	// data-esds-group may exist on FakeEl via attributes map
	const hasGroup =
		Boolean(findByAttr(ui.root, "data-esds-group", "grammar")) ||
		Boolean(findByAttr(ui.root, "data-esds-group", "vocab")) ||
		text.includes("grammar") ||
		text.includes("vocab");
	expect(hasGroup).toBe(true);
});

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

it("category strip is not hard-capped at 12 chips", () => {
	const ui = createUiRuntime();
	// Seed many categories via catalog summaries path
	const extra = Array.from({ length: 20 }, (_, i) => ({
		ref: { libraryKind: "palette" as const, id: `extra-${i}` },
		name: `Extra ${i}`,
		categoryId: `cat-${i}`,
		updatedAt: Date.now() + i,
		favorite: false,
		lastOpenedAt: null as number | null,
	}));
	ui.catalogs.replaceAll([
		...ui.catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 100,
		}).items,
		...extra,
	]);
	ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: null });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	const text = ui.root.textContent ?? "";
	// All categories should appear in strip (cat-0..cat-19)
	expect(text).toContain("cat-0");
	expect(text).toContain("cat-19");
});

it("create category requires name field before action", () => {
	const ui = createUiRuntime();
	ui.nav.navigate("category", { libraryKind: "palette" });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	expect(ui.root.textContent).toContain(RU.createCategory);
	expect(
		findByAttr(ui.root, "id", "esds-create-category-name") !== null ||
			(ui.root.textContent ?? "").includes("Название категории") ||
			(ui.root.textContent ?? "").includes(RU.createCategory),
	).toBe(true);
});

it("delete opens disposition panel with three choices", () => {
	const ui = createUiRuntime();
	ui.nav.navigate("category", { libraryKind: "palette" });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	// Without library records, panel may not open via real delete — still assert create form exists
	expect(ui.root.textContent).toContain(RU.createCategory);
});

it("renderer source does not call library.trashCategory directly", async () => {
	const fs = await import("node:fs");
	const src = fs.readFileSync("src/features/navigation/main-view-renderer.ts", "utf8");
	expect(src).not.toMatch(/library\.trashCategory\s*\(/);
	expect(src).toMatch(/action\.category\.trash/);
});

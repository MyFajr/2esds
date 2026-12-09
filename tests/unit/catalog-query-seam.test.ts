import { describe, expect, it } from "vitest";
import type { CatalogItem } from "../../src/features/catalogs/types";
import { buttonByLabel, createUiRuntime, findByAttr, flush, itemCards, type UiRuntime } from "../helpers/ui-harness";

function largePaletteSeed(total: number): CatalogItem[] {
	const seed: CatalogItem[] = [];
	for (let i = 1; i <= total; i += 1) {
		seed.push({
			ref: { libraryKind: "palette", id: `pal-${i}` },
			name: `Palette ${i}`,
			categoryId: i % 2 === 0 ? "grammar" : "vocab",
			updatedAt: i,
			favorite: i % 10 === 0,
			lastOpenedAt: i % 3 === 0 ? i : null,
			createdAt: 1,
			lastUsedAt: null,
		});
	}
	return seed;
}

function queryPage(
	ui: UiRuntime,
	overrides: Partial<Parameters<UiRuntime["catalogs"]["query"]>[0]> = {},
) {
	return ui.catalogs.query({
		libraryKind: "palette",
		queryText: "",
		categoryId: null,
		sortKey: "name",
		pageIndex: 0,
		pageSize: 12,
		...overrides,
	});
}

describe("Stage 6 catalog query seam", () => {
	it("returns exactly one page of 12 items with correct totalCount and pageCount", () => {
		const ui = createUiRuntime();
		const page = queryPage(ui);
		expect(page.items).toHaveLength(12);
		expect(page.totalCount).toBe(24);
		expect(page.pageCount).toBe(2);
		expect(page.status).toBe("ok");
	});

	it("renders bounded 50-item cursor pages and returns to the previous page", () => {
		const ui = createUiRuntime({ seed: largePaletteSeed(125) });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const firstPageIds = itemCards(ui.root).map((card) =>
			card.getAttribute("data-esds-item-id"),
		);
		expect(firstPageIds).toHaveLength(50);
		const next = buttonByLabel(ui.root, "Следующая страница");
		expect(next).not.toBeNull();
		next!.dispatch("click");
		const secondPageIds = itemCards(ui.root).map((card) =>
			card.getAttribute("data-esds-item-id"),
		);
		expect(secondPageIds).toHaveLength(50);
		expect(secondPageIds.some((id) => firstPageIds.includes(id))).toBe(false);
		const previous = buttonByLabel(ui.root, "Предыдущая страница");
		previous!.dispatch("click");
		expect(itemCards(ui.root).map((card) => card.getAttribute("data-esds-item-id"))).toEqual(
			firstPageIds,
		);
	});

	it("resets cursor history when the sort/query context changes", () => {
		const ui = createUiRuntime({ seed: largePaletteSeed(125) });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		buttonByLabel(ui.root, "Следующая страница")!.dispatch("click");
		expect(ui.nav.getState().pageIndex).toBe(1);
		ui.nav.setSortKey("nameDesc");
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.nav.getState().pageIndex).toBe(0);
		expect(itemCards(ui.root)).toHaveLength(50);
	});

	it("renders removable active-filter chips without clearing the search query", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.setQuery("Palette 2");
		ui.nav.setFilter("favoritesOnly", true);
		ui.nav.setModifiedWithinDays(7);
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.querySelector('[data-esds-filter-chip="favoritesOnly"]')).not.toBeNull();
		expect(
			ui.root.querySelector('[data-esds-filter-chip="modifiedWithinDays"]'),
		).not.toBeNull();
		const removeFavorite = findByAttr(
			ui.root,
			"aria-label",
			"Снять фильтр: Только избранное",
		);
		expect(removeFavorite).not.toBeNull();
		removeFavorite!.dispatch("click");
		expect(ui.nav.getState().queryText).toBe("Palette 2");
		expect(ui.nav.getState().filterFavoritesOnly).toBe(false);
		expect(ui.nav.getState().filterModifiedWithinDays).toBe(7);
	});

	it("resets applied filters without clearing the current search query", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.setQuery("Palette 2");
		ui.nav.setFilter("favoritesOnly", true);
		ui.nav.setModifiedWithinDays(30);
		ui.nav.toggleFilterPanel();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		buttonByLabel(ui.root, "Сбросить фильтры")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().queryText).toBe("Palette 2");
		expect(ui.nav.getState().filterFavoritesOnly).toBe(false);
		expect(ui.nav.getState().filterModifiedWithinDays).toBeNull();
		expect(ui.root.querySelector("[data-esds-filter-chip]")).toBeNull();
	});

	it("restores custom date bounds in the filter editor after redraw", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		const from = new Date(2026, 0, 2).getTime();
		const to = new Date(2026, 0, 8, 23, 59, 59, 999).getTime();
		ui.nav.setCustomModifiedRange(from, to);
		ui.nav.toggleFilterPanel();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(
			(ui.root.querySelector("#esds-filter-modified-from") as HTMLInputElement | null)?.value,
		).toBe("2026-01-02");
		expect(
			(ui.root.querySelector("#esds-filter-modified-to") as HTMLInputElement | null)?.value,
		).toBe("2026-01-08");
	});
	it("keeps the category summary seam free of item DOM on the category screen", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("category", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(itemCards(ui.root)).toHaveLength(0);
		const text = ui.root.textContent;
		expect(text).toContain("grammar");
		expect(text).toContain("vocab");
		expect(text).toContain("12 items");
	});

	it("renders item cards only for the selected category and current page", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "grammar" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const cards = itemCards(ui.root);
		expect(cards.length).toBe(12);
		for (const card of cards) {
			const id = card.getAttribute("data-esds-item-id") ?? "";
			expect(ui.catalogs.getById("palette", id)?.categoryId).toBe("grammar");
		}
	});

	it("isolates category summaries per library kind", () => {
		const ui = createUiRuntime();
		const paletteIds = ui.catalogs
			.listCategorySummaries("palette")
			.map((summary) => summary.categoryId);
		const backgroundIds = ui.catalogs
			.listCategorySummaries("background")
			.map((summary) => summary.categoryId);
		expect(paletteIds).toEqual(["grammar", "vocab"]);
		expect(backgroundIds).toEqual(["soft", "strong"]);
	});

	it("applies search, filters and sorting to the queried kind and category scope", () => {
		const ui = createUiRuntime();
		const page = ui.catalogs.query({
			libraryKind: "background",
			queryText: "background 2",
			categoryId: "soft",
			sortKey: "name",
			pageIndex: 0,
			pageSize: 12,
			favoritesOnly: true,
		});
		expect(page.items.every((item) => item.ref.libraryKind === "background")).toBe(true);
		expect(page.items.every((item) => item.categoryId === "soft")).toBe(true);
		expect(page.items.every((item) => item.favorite)).toBe(true);
	});

	it("keeps category and filters stable across page transitions", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "grammar" });
		ui.nav.setFilter("favoritesOnly", true);
		const before = ui.nav.getState();
		ui.nav.setPageIndex(1);
		const after = ui.nav.getState();
		expect(after.categoryId).toBe(before.categoryId);
		expect(after.filterFavoritesOnly).toBe(true);
		expect(after.pageIndex).toBe(1);
	});

	it("resets to the first page when the category changes", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "grammar" });
		ui.nav.setPageIndex(1);
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "vocab" });
		expect(ui.nav.getState().pageIndex).toBe(0);
		expect(ui.nav.getState().categoryId).toBe("vocab");
	});

	it("invalidates queries through a monotonic revision after a mutation", () => {
		const ui = createUiRuntime();
		const before = queryPage(ui);
		const unrelatedBefore = queryPage(ui, { libraryKind: "background" });
		expect(ui.catalogs.setFavorite("palette", "pal-1", true)).toBe(true);
		const after = queryPage(ui);
		const unrelatedAfter = queryPage(ui, { libraryKind: "background" });
		expect(after.queryRevision).toBeGreaterThan(before.queryRevision);
		expect(unrelatedAfter.queryRevision).toBe(after.queryRevision);
		expect(after.items.find((item) => item.ref.id === "pal-1")?.favorite).toBe(true);
		expect(unrelatedAfter.totalCount).toBe(unrelatedBefore.totalCount);
	});

	it("handles removal of the active category without stale cards or stuck selection state", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "grammar" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(itemCards(ui.root).length).toBeGreaterThan(0);
		const survivors = queryPage(ui, { categoryId: null, pageSize: 24 })
			.items.filter((item) => item.categoryId !== "grammar")
			.map((item) => ({ ...item, ref: { ...item.ref } }));
		ui.catalogs.replaceAll(survivors);
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const page = queryPage(ui, { categoryId: "grammar" });
		expect(page.status).toBe("empty");
		expect(page.totalCount).toBe(0);
		expect(page.pageIndex).toBe(0);
		expect(itemCards(ui.root)).toHaveLength(0);
		expect(ui.root.textContent).toContain("Нет объектов по этому запросу.");
	});

	it("selects the full query snapshot, not only the open page", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(itemCards(ui.root)).toHaveLength(24);
		const total = queryPage(ui).totalCount;
		expect(total).toBe(24);
		const button = buttonByLabel(ui.root, "Выделить все в выдаче");
		expect(button).not.toBeNull();
		button!.dispatch("click");
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(ui.selection.count()).toBe(total);
	});

	it("bounds pages and clamps out-of-range indexes on a 10000-item catalog", () => {
		const ui = createUiRuntime({ seed: largePaletteSeed(10000) });
		const first = queryPage(ui);
		expect(first.items).toHaveLength(12);
		expect(first.totalCount).toBe(10000);
		expect(first.pageCount).toBe(834);
		const last = queryPage(ui, { pageIndex: 833 });
		expect(last.items).toHaveLength(10000 - 833 * 12);
		expect(last.status).toBe("ok");
		const beyond = queryPage(ui, { pageIndex: 9999 });
		expect(beyond.pageIndex).toBe(833);
		expect(beyond.status).toBe("out-of-range");
		expect(beyond.items).toHaveLength(10000 - 833 * 12);
	});
});

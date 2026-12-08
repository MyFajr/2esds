import { describe, expect, it } from "vitest";
import type { CatalogItem } from "../../src/features/catalogs/types";
import { buttonByLabel, createUiRuntime, type UiRuntime } from "../helpers/ui-harness";

const VIEW_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

const LARGE_CATALOG_SIZE = 10000;

function largeSeed(): CatalogItem[] {
	const seed: CatalogItem[] = [];
	for (let i = 1; i <= LARGE_CATALOG_SIZE; i += 1) {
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

function countItemCards(ui: UiRuntime): number {
	let count = 0;
	const walk = (el: UiRuntime["root"]): void => {
		if (el.getAttribute("data-esds-item-id") !== null) count += 1;
		for (const child of el.children) walk(child);
	};
	walk(ui.root);
	return count;
}

function renderItemLibrary(ui: UiRuntime): string {
	ui.nav.navigate("palette-library", { libraryKind: "palette" });
	ui.renderer.render(ui.root as unknown as HTMLElement);
	const summary = ui.root.children.find(
		(child) => child.textContent.includes("эл.") || child.textContent.includes("items"),
	);
	return summary?.textContent ?? "";
}

function clickButton(ui: UiRuntime, label: string): void {
	const button = buttonByLabel(ui.root, label);
	if (!button) throw new Error(`Button not found: ${label}`);
	button.dispatch("click");
	ui.renderer.render(ui.root as unknown as HTMLElement);
}

describe("Stage 6 catalog DOM bound at scale (measurement, not virtualization proof)", () => {
	it("keeps rendered item cards at the fixed page size for a 10000-item catalog", () => {
		const ui = createUiRuntime({ seed: largeSeed() });
		const summary = renderItemLibrary(ui);
		expect(summary).toContain(`${LARGE_CATALOG_SIZE} эл.`);
		expect(summary).toContain("стр. 1/200");
		expect(countItemCards(ui)).toBe(50);
	});

	it("keeps the DOM bound stable across explicit paging, search, filters and empty results", async () => {
		const ui = createUiRuntime({ seed: largeSeed() });
		const observed: number[] = [];
		const record = (): void => {
			observed.push(countItemCards(ui));
		};

		renderItemLibrary(ui);
		record();

		clickButton(ui, "Следующая страница");
		record();

		clickButton(ui, "Следующая страница");
		record();

		clickButton(ui, "Предыдущая страница");
		record();

		await ui.dispatcher.dispatch("action.search.query", {
			...VIEW_CONTEXT,
			input: { queryText: "Palette 9999" },
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		record();
		expect(ui.nav.getState().pageIndex).toBe(0);
		expect(countItemCards(ui)).toBe(1);

		clickButton(ui, "Следующая страница");
		expect(ui.nav.getState().pageIndex).toBe(1);
		expect(countItemCards(ui)).toBe(1);

		await ui.dispatcher.dispatch("action.search.clear", VIEW_CONTEXT);
		await ui.dispatcher.dispatch("action.filter.set", {
			...VIEW_CONTEXT,
			input: { field: "favoritesOnly", value: true },
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		record();
		expect(countItemCards(ui)).toBe(50);

		await ui.dispatcher.dispatch("action.filter.set", {
			...VIEW_CONTEXT,
			input: { field: "favoritesOnly", value: false },
		});
		await ui.dispatcher.dispatch("action.search.query", {
			...VIEW_CONTEXT,
			input: { queryText: "no-such-item-zzz" },
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		record();
		expect(countItemCards(ui)).toBe(0);
		expect(ui.root.textContent).toContain("Нет объектов по этому запросу.");

		expect(Math.max(...observed)).toBeLessThanOrEqual(50);
	});
});

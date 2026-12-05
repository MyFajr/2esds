import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { SelectionModel } from "../../src/features/selection/selection-model";

const context = {
	hasPaletteSelection: true,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 6 as const,
};

function setup() {
	const dispatcher = new ActionDispatcher();
	const navigation = new NavigationController();
	navigation.navigate("palette-library", { libraryKind: "palette" });
	const catalogs = new MemoryCatalogRepository([
		{
			ref: { libraryKind: "palette", id: "p1" },
			name: "Palette 1",
			categoryId: "grammar",
			updatedAt: 1,
			favorite: false,
			lastOpenedAt: null,
		},
		{
			ref: { libraryKind: "palette", id: "p2" },
			name: "Palette 2",
			categoryId: "grammar",
			updatedAt: 2,
			favorite: false,
			lastOpenedAt: null,
		},
	]);
	const selection = new SelectionModel();
	registerNavigationActions(dispatcher, navigation, catalogs, selection, new EditorSession());
	return { dispatcher, navigation, catalogs, selection };
}

describe("selection favorite actions", () => {
	it("updates every selected fixture item and returns one aggregate report", async () => {
		const { dispatcher, catalogs, selection } = setup();
		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		});
		selection.selectAllQuery(
			"palette",
			{ queryText: "", queryRevision: page.queryRevision, categoryId: null },
			["p1", "p2"],
		);

		const result = await dispatcher.dispatch("action.selection.favorite.add", context);

		expect(result.tone).toBe("success");
		expect(result.message).toContain("2 updated");
		expect(catalogs.getById("palette", "p1")?.favorite).toBe(true);
		expect(catalogs.getById("palette", "p2")?.favorite).toBe(true);
	});

	it("rejects a stale selection without mutating remaining items", async () => {
		const { dispatcher, catalogs, selection } = setup();
		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		});
		selection.selectAllQuery(
			"palette",
			{ queryText: "", queryRevision: page.queryRevision, categoryId: null },
			["p1", "p2"],
		);
		catalogs.setFavorite("palette", "p1", true);

		const result = await dispatcher.dispatch("action.selection.favorite.add", context);

		expect(result.tone).toBe("warning");
		expect(catalogs.getById("palette", "p2")?.favorite).toBe(false);
	});
});

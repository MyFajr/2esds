import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { SelectionModel } from "../../src/features/selection/selection-model";

describe("Stage 7 handler wiring", () => {
	it("registers Stage 7 handlers outside the Stage 6 missing-handler guard", () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, null),
			new ActivityLog(),
		);
		expect(dispatcher.hasHandler("action.trash.restore")).toBe(true);
		expect(dispatcher.hasHandler("action.trash.delete-permanently")).toBe(true);
		expect(dispatcher.hasHandler("action.library.export")).toBe(true);
		expect(dispatcher.hasHandler("action.category.create.palette")).toBe(true);
	});

	it("does not report a Stage 7 mutation as saved when plugin-data write fails", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, {
			loadData: async () => null,
			saveData: async () => {
				throw new Error("quota exceeded");
			},
		});
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			session,
			new ActivityLog(),
		);
		const feedback = await dispatcher.dispatch("action.object.create", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
		});
		expect(feedback.tone).toBe("warning");
		expect(feedback.message).toContain("quota exceeded");
		expect(library.list("palette")).toHaveLength(0);
	});

	it("blocks a Stage 7 category mutation when durable storage is unavailable", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, null),
			new ActivityLog(),
		);
		const feedback = await dispatcher.dispatch("action.category.create.palette", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
			input: { name: "Study" },
		});
		expect(feedback.tone).toBe("warning");
		expect(feedback.message).toContain("Persistent storage is unavailable");
		expect(library.list("category")).toHaveLength(0);
	});

	it("does not fake object or category metadata updates without input fields", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const nav = new NavigationController();
		registerNavigationActions(
			dispatcher,
			nav,
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, null),
			new ActivityLog(),
		);
		const palette = library.createPalette({
			name: "Palette",
			notes: "Original notes",
		});
		nav.navigate("palette-library", {
			libraryKind: "palette",
			focusedItemId: palette.value!.id,
		});
		const objectResult = await dispatcher.dispatch("action.object.update-metadata", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
		});
		expect(objectResult.tone).toBe("warning");
		const updatedPalette = library.get("palette", palette.value!.id);
		expect(updatedPalette?.kind === "palette" ? updatedPalette.notes : null).toBe(
			"Original notes",
		);

		const category = library.createCategory({
			name: "Study",
			ownerKind: "palette",
		});
		nav.navigate("palette-library", {
			libraryKind: "palette",
			categoryId: category.value!.id,
		});
		const categoryResult = await dispatcher.dispatch("action.category.update-metadata", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
		});
		expect(categoryResult.tone).toBe("warning");
		expect(library.get("category", category.value!.id)?.name).toBe("Study");
	});

	it("does not report import/export as complete without host file integration", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		let stored: unknown = null;
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, {
				loadData: async () => stored,
				saveData: async (data: unknown) => {
					stored = data;
				},
			}),
			new ActivityLog(),
		);
		const context = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		const imported = await dispatcher.dispatch("action.import.palette", context);
		const exported = await dispatcher.dispatch("action.library.export", context);
		expect(imported.tone).toBe("warning");
		expect(imported.message).toContain("file-picker");
		expect(exported.tone).toBe("warning");
		expect(exported.message).toContain("file");
	});

	it("does not acknowledge preference writes without a preference payload", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, null),
			new ActivityLog(),
		);
		const result = await dispatcher.dispatch("action.settings.preference.set", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
		});
		expect(result.tone).toBe("warning");
	});
});

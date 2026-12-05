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
	it("registers trash restore/export outside Stage 6 missing-handler guard", () => {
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
		expect(library.list("palette")).toHaveLength(1);
	});

	it("creates a palette category through Stage 7 action", async () => {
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
		const feedback = await dispatcher.dispatch("action.category.create.palette", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
		});
		expect(feedback.tone).toBe("success");
		expect(library.list("category").length).toBe(1);
	});
});

import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import { SelectionModel } from "../../src/features/selection/selection-model";

describe("Stage 7 editor save path", () => {
	it("creates, edits, saves, and detects revision conflict", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const nav = new NavigationController();
		const editors = new EditorSession();
		const journal = new OperationJournal();
		registerNavigationActions(
			dispatcher,
			nav,
			catalogs,
			new SelectionModel(),
			editors,
			library,
			new LibrarySession(
				library,
				catalogs,
				(() => {
					let stored: unknown = null;
					return {
						loadData: async () => stored,
						saveData: async (data: unknown) => {
							stored = data;
						},
					};
				})(),
			),
			new ActivityLog(),
			journal,
		);
		const ctx = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		await dispatcher.dispatch("action.object.create", ctx);
		const created = library.list("palette")[0];
		expect(created).toBeTruthy();
		nav.setFocusedItem(created!.id);
		await dispatcher.dispatch("action.object.edit", ctx);
		editors.updateName("Saved name");
		const save = await dispatcher.dispatch("action.editor.save", ctx);
		expect(save.tone).toBe("success");
		expect(library.get("palette", created!.id)?.name).toBe("Saved name");
		// Force stale baseRevision
		editors.open("palette", created!.id, "Saved name", "", {
			baseRevision: 1,
			knownStoreRevision: 1,
		});
		library.update("palette", created!.id, library.get("palette", created!.id)!.revision, {
			notes: "external",
		});
		const conflict = await dispatcher.dispatch("action.editor.save", ctx);
		expect(conflict.tone !== "success").toBe(true);
		expect(journal.list().some((entry) => entry.phase === "failed")).toBe(true);
	});
});

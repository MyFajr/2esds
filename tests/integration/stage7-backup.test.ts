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

describe("Stage 7 backup actions", () => {
	it("creates and restores a session backup", async () => {
		const dispatcher = new ActionDispatcher();
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Keep" });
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
			new OperationJournal(),
		);
		const ctx = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		const created = await dispatcher.dispatch("action.backup.create", ctx);
		expect(created.tone).toBe("success");
		library.createPalette({ name: "Later" });
		expect(library.list("palette")).toHaveLength(2);
		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(restored.tone).toBe("success");
		expect(library.list("palette")).toHaveLength(1);
		expect(library.list("palette")[0]?.name).toBe("Keep");
	});
});

it("stores durable recovery point before restore", async () => {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	library.createPalette({ name: "Original" });
	const catalogs = new MemoryCatalogRepository([]);
	const session = new LibrarySession(library, catalogs, null);
	registerNavigationActions(
		dispatcher,
		new NavigationController(),
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		new ActivityLog(),
		new OperationJournal(),
	);
	const ctx = {
		hasPaletteSelection: false,
		hasBackgroundSelection: false,
		canApplyPreview: false,
		stageCeiling: 7 as const,
	};
	await dispatcher.dispatch("action.backup.create", ctx);
	library.createPalette({ name: "Extra" });
	await dispatcher.dispatch("action.backup.restore.commit", ctx);
	expect(session.getRecoveryPoint()).not.toBeNull();
	expect(library.list("palette")).toHaveLength(1);
	expect(library.list("palette")[0]?.name).toBe("Original");
});

it("can restore from recoveryPoint after lastBackup cleared", async () => {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	library.createPalette({ name: "A" });
	const catalogs = new MemoryCatalogRepository([]);
	const session = new LibrarySession(library, catalogs, null);
	registerNavigationActions(
		dispatcher,
		new NavigationController(),
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		new ActivityLog(),
		new OperationJournal(),
	);
	const ctx = {
		hasPaletteSelection: false,
		hasBackgroundSelection: false,
		canApplyPreview: false,
		stageCeiling: 7 as const,
	};
	await dispatcher.dispatch("action.backup.create", ctx);
	library.createPalette({ name: "B" });
	await dispatcher.dispatch("action.backup.restore.commit", ctx);
	// After restore, recovery holds pre-restore state (with B). Clear lastBackup and restore recovery.
	session.setLastBackup(null);
	library.createPalette({ name: "C" });
	const rolled = await dispatcher.dispatch("action.backup.restore.commit", ctx);
	expect(rolled.tone).toBe("success");
	const names = library
		.list("palette")
		.map((item) => item.name)
		.sort();
	expect(names).toContain("A");
	expect(names).toContain("B");
	expect(names).not.toContain("C");
});

import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import { SelectionModel } from "../../src/features/selection/selection-model";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function createRuntime() {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository([]);
	const nav = new NavigationController();
	const activityLog = new ActivityLog();
	const stored: { data: unknown } = { data: null };
	const host: PluginDataHost = {
		loadData: async () => stored.data,
		saveData: async (data: unknown) => {
			stored.data = data;
		},
	};
	const session = new LibrarySession(library, catalogs, host);
	registerNavigationActions(
		dispatcher,
		nav,
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		activityLog,
	);
	return { dispatcher, library, nav, session, stored };
}

function updateName(
	library: MemoryLibraryRepository,
	id: string,
	expectedRevision: number,
	name: string,
) {
	const outcome = library.update("palette", id, expectedRevision, { name });
	if (!outcome.ok || !outcome.value) throw new Error(`update failed: ${outcome.code}`);
	return outcome.value;
}

describe("AUD-009 durable undo/redo", () => {
	it("undo reverts the last reversible mutation as a new revision", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const outcome = library.undoLast();
		expect(outcome.ok).toBe(true);
		if (!outcome.ok || !outcome.value) throw new Error("undo failed");
		expect(outcome.value.entry.operation).toBe("update");
		expect(outcome.value.record.name).toBe("v1");
		expect(outcome.value.record.revision).toBe(3);
		expect(library.get("palette", created.value.id)?.name).toBe("v1");
	});

	it("redo re-applies the undone mutation after a successful undo", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		expect(library.undoLast().ok).toBe(true);
		const outcome = library.redoNext();
		expect(outcome.ok).toBe(true);
		if (!outcome.ok || !outcome.value) throw new Error("redo failed");
		expect(outcome.value.record.name).toBe("v2");
		expect(outcome.value.record.revision).toBe(4);
		expect(library.listRedoEntries()).toHaveLength(0);
		expect(library.listUndoEntries()).toHaveLength(1);
		expect(library.listUndoEntries()[0]?.operation).toBe("update");
	});

	it("a new mutation invalidates the redo tail for the same record only", () => {
		const library = new MemoryLibraryRepository();
		const first = library.createPalette({ name: "a1" });
		const second = library.createPalette({ name: "b1" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("fixture failed");
		}
		updateName(library, first.value.id, 1, "a2");
		updateName(library, second.value.id, 1, "b2");
		expect(library.undoLast().ok).toBe(true);
		expect(library.undoLast().ok).toBe(true);
		expect(library.listRedoEntries()).toHaveLength(2);
		updateName(library, first.value.id, 3, "a3");
		expect(library.listRedoEntries().some((entry) => entry.recordId === first.value?.id)).toBe(
			false,
		);
		expect(library.listRedoEntries().some((entry) => entry.recordId === second.value?.id)).toBe(
			true,
		);
		const redone = library.redoNext();
		expect(redone.ok).toBe(true);
		if (!redone.ok || !redone.value) throw new Error("redo failed");
		expect(redone.value.record.id).toBe(second.value.id);
		expect(redone.value.record.name).toBe("b2");
		const exhausted = library.redoNext();
		expect(exhausted.ok).toBe(false);
		if (exhausted.ok) throw new Error("redo should have failed");
		expect(exhausted.code).toBe("NO_REDO_HISTORY");
	});

	it("undo refuses a stale revision and discards the stale entry", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const tagged = library.updateTags("palette", created.value.id, ["kept"], 2);
		expect(tagged.ok).toBe(true);
		const outcome = library.undoLast();
		expect(outcome.ok).toBe(false);
		if (outcome.ok) throw new Error("undo should have failed");
		expect(outcome.code).toBe("REVISION_CONFLICT");
		expect(library.listUndoEntries()).toHaveLength(0);
		const current = library.get("palette", created.value.id);
		expect(current?.name).toBe("v2");
		expect(current && current.kind === "palette" ? current.tags : null).toEqual(["kept"]);
		expect(current?.revision).toBe(3);
	});

	it("undo and redo on empty stacks fail with typed codes", async () => {
		const { dispatcher, library } = createRuntime();
		const emptyUndo = library.undoLast();
		expect(emptyUndo.ok).toBe(false);
		if (emptyUndo.ok) throw new Error("undo should have failed");
		expect(emptyUndo.code).toBe("NO_UNDO_HISTORY");
		const undoResult = await dispatcher.dispatch("action.operation.undo", STAGE7_CONTEXT);
		expect(undoResult.tone).toBe("warning");
		expect(undoResult.message).toContain("NO_UNDO_HISTORY");
		const redoResult = await dispatcher.dispatch("action.operation.redo", STAGE7_CONTEXT);
		expect(redoResult.tone).toBe("warning");
		expect(redoResult.message).toContain("NO_REDO_HISTORY");
	});

	it("handlers undo and redo the latest mutation with durable persistence", async () => {
		const { dispatcher, library, stored } = createRuntime();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const undoResult = await dispatcher.dispatch("action.operation.undo", STAGE7_CONTEXT);
		expect(undoResult.tone).toBe("success");
		expect(undoResult.message).toContain("Undone");
		expect(library.get("palette", created.value.id)?.name).toBe("v1");
		const envelopeAfterUndo = stored.data as {
			library?: { undoEntries?: unknown[]; redoEntries?: unknown[] };
		} | null;
		expect(envelopeAfterUndo?.library?.undoEntries).toHaveLength(0);
		expect(envelopeAfterUndo?.library?.redoEntries).toHaveLength(1);
		const redoResult = await dispatcher.dispatch("action.operation.redo", STAGE7_CONTEXT);
		expect(redoResult.tone).toBe("success");
		expect(redoResult.message).toContain("Redone");
		expect(library.get("palette", created.value.id)?.name).toBe("v2");
	});

	it("undo/redo history survives reload through snapshot round trip", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const raw = JSON.parse(JSON.stringify(library.exportSnapshot())) as Parameters<
			MemoryLibraryRepository["importSnapshot"]
		>[0];
		const reloaded = new MemoryLibraryRepository();
		const imported = reloaded.importSnapshot(raw, "replace");
		expect(imported.ok).toBe(true);
		expect(reloaded.listUndoEntries()).toHaveLength(1);
		expect(reloaded.listRedoEntries()).toHaveLength(0);
		const undone = reloaded.undoLast();
		expect(undone.ok).toBe(true);
		if (!undone.ok || !undone.value) throw new Error("undo failed");
		expect(undone.value.record.name).toBe("v1");
	});

	it("the undo stack retains at most 50 entries and drops the oldest", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v0" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		let revision = 1;
		for (let index = 1; index <= 55; index += 1) {
			updateName(library, created.value.id, revision, `v${index}`);
			revision += 1;
		}
		expect(library.listUndoEntries()).toHaveLength(50);
		expect(library.listUndoEntries()[0]?.before.revision).toBe(55);
		expect(library.listUndoEntries()[49]?.before.revision).toBe(6);
		const outcome = library.undoLast();
		expect(outcome.ok).toBe(true);
		if (!outcome.ok || !outcome.value) throw new Error("undo failed");
		expect(outcome.value.record.name).toBe("v54");
	});

	it("undo and redo append reversible durable activity events", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		expect(library.undoLast().ok).toBe(true);
		expect(library.redoNext().ok).toBe(true);
		const operations = library
			.listActivity()
			.filter((event) => event.operation === "undo" || event.operation === "redo");
		expect(operations.map((event) => event.operation)).toEqual(["redo", "undo"]);
		expect(operations.every((event) => event.reversible)).toBe(true);
		expect(operations.every((event) => event.source === "ui")).toBe(true);
	});
});

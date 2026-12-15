import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { createBackup } from "../../src/features/persistence/backup-restore";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { createUiRuntime } from "../helpers/ui-harness";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import {
	decodeLibraryZip,
	encodeLibraryZip,
	openNestedLibraryZip,
} from "../../src/features/persistence/zip-container";
import type { PackageFileIO } from "../../src/features/persistence/package-file-io";
import { SelectionModel } from "../../src/features/selection/selection-model";
import { NoteStylingService } from "../../src/features/styling/note-styling-service";
import { StylingController } from "../../src/features/styling/styling-controller";
import type { NoteAssignmentsData } from "../../src/features/styling/note-assignments";

const context = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function dispatcherFor(library: MemoryLibraryRepository, fileIO: PackageFileIO): ActionDispatcher {
	const dispatcher = new ActionDispatcher();
	const catalogs = new MemoryCatalogRepository([]);
	const journal = new OperationJournal();
	let stored: unknown = null;
	const session = new LibrarySession(
		library,
		catalogs,
		{
			loadData: async () => stored,
			saveData: async (data: unknown) => {
				stored = data;
			},
		},
		journal,
	);
	registerNavigationActions(
		dispatcher,
		new NavigationController(),
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		new ActivityLog(),
		journal,
		fileIO,
	);
	return dispatcher;
}

describe("Stage 7 ZIP host actions", () => {
	it("rolls back a restore when its durable commit marker cannot be saved", async () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Current state" });
		const backupSource = new MemoryLibraryRepository();
		backupSource.createPalette({ name: "Backup state" });
		const backup = createBackup(backupSource);
		const catalogs = new MemoryCatalogRepository([]);
		const journal = new OperationJournal();
		let stored: unknown = null;
		let saveCount = 0;
		const session = new LibrarySession(
			library,
			catalogs,
			{
				loadData: async () => stored,
				saveData: async (data: unknown) => {
					saveCount += 1;
					if (saveCount === 3) throw new Error("commit marker write failed");
					stored = data;
				},
			},
			journal,
		);
		session.setLastBackup(backup);
		const dispatcher = new ActionDispatcher();
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			new SelectionModel(),
			new EditorSession(),
			library,
			session,
			new ActivityLog(),
			journal,
			{
				pickZipFile: async () => null,
				saveZipFile: async () => undefined,
				chooseImportMode: async () => null,
				reviewConflicts: async () => ({}),
				showImportReport: async () => undefined,
			},
		);

		const result = await dispatcher.dispatch("action.backup.restore.commit", {
			...context,
			input: { confirmed: true, strategy: "replace" },
		});

		expect(result.tone).toBe("warning");
		expect(library.list("palette").map((record) => record.name)).toEqual(["Current state"]);
		expect(journal.incomplete()).toHaveLength(0);
		expect(journal.list()).toHaveLength(1);
		expect(journal.list()[0]).toMatchObject({ phase: "rolled_back" });
		expect(session.getRecoveryPoint()).toBeNull();
		expect(session.isHealthy).toBe(true);
		expect(saveCount).toBe(4);
	});

	it("exports the current library as a validated ZIP package", async () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Exported palette" });
		let saved: Uint8Array | null = null;
		const fileIO: PackageFileIO = {
			pickZipFile: async () => null,
			saveZipFile: async (bytes) => {
				saved = bytes;
			},
			chooseImportMode: async () => null,
			reviewConflicts: async () => ({}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(library, fileIO).dispatch(
			"action.library.export",
			context,
		);
		expect(result.tone).toBe("success");
		expect(saved).not.toBeNull();
		if (!saved) return;
		const decoded = await decodeLibraryZip(saved);
		expect(decoded.ok).toBe(true);
		if (decoded.ok) {
			expect(decoded.value.records.map((record) => record.name)).toContain(
				"Exported palette",
			);
		}
	});

	it("exports only reviewed Palette records and their category dependencies", async () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "Export category", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const selected = library.createPalette({ name: "Selected", categoryId: category.value.id });
		const omitted = library.createPalette({ name: "Omitted", categoryId: category.value.id });
		const background = library.createBackground({ name: "Other section" });
		if (!selected.ok || !selected.value || !omitted.ok || !omitted.value || !background.ok) {
			throw new Error("Export fixtures failed");
		}
		library.recordRecent({
			recordId: selected.value.id,
			kind: "palette",
			eventType: "open",
		});
		library.recordRecent({
			recordId: omitted.value.id,
			kind: "palette",
			eventType: "open",
		});
		const selectedId = selected.value.id;
		let saved: Uint8Array | null = null;
		const fileIO: PackageFileIO = {
			pickZipFile: async () => null,
			saveZipFile: async (bytes) => {
				saved = bytes;
			},
			chooseImportMode: async () => null,
			reviewExportEntries: async (_records, ownerKind) => ({
				ownerKind,
				selectedKeys: [`palette:${selectedId}`],
			}),
			reviewConflicts: async () => ({}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(library, fileIO).dispatch(
			"action.library.export",
			context,
		);
		expect(result.tone).toBe("success");
		expect(saved).not.toBeNull();
		if (!saved) return;
		const decoded = await decodeLibraryZip(saved);
		expect(decoded.ok).toBe(true);
		if (decoded.ok) {
			expect(decoded.value.records.map((record) => record.name)).toEqual([
				"Export category",
				"Selected",
			]);
			expect(decoded.value.recents.map((event) => event.recordId)).toEqual([
				selected.value.id,
			]);
		}
	});

	it("imports a ZIP and applies the selected per-record conflict action", async () => {
		const target = new MemoryLibraryRepository();
		const existing = target.createPalette({ name: "Before import" });
		if (!existing.ok || !existing.value) throw new Error("Palette fixture failed");
		const existingId = existing.value.id;
		const pkg = buildLibraryPackage([{ ...existing.value, name: "After import" }], []);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const encodedBytes = encoded.bytes;
		const fileIO: PackageFileIO = {
			pickZipFile: async () => encodedBytes,
			saveZipFile: async () => undefined,
			chooseImportMode: async () => "merge",
			reviewConflicts: async () => ({
				[`palette:${existingId}`]: "replace",
			}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(target, fileIO).dispatch(
			"action.import.palette",
			context,
		);
		expect(result.tone).toBe("success");
		expect(target.get("palette", existingId)?.name).toBe("After import");
	});

	it("imports only the records selected in the import review", async () => {
		const source = new MemoryLibraryRepository();
		const first = source.createPalette({ name: "Selected palette" });
		const second = source.createPalette({ name: "Unselected palette" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixtures failed");
		}
		const firstId = first.value.id;
		const secondId = second.value.id;
		const pkg = buildLibraryPackage(source.exportSnapshot().records, []);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const target = new MemoryLibraryRepository();
		const fileIO: PackageFileIO = {
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => undefined,
			chooseImportMode: async () => "merge",
			reviewImportEntries: async () => ({
				selectedKeys: [`palette:${firstId}`],
				categoryDestinations: {},
			}),
			reviewConflicts: async () => ({}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(target, fileIO).dispatch(
			"action.import.palette",
			context,
		);
		expect(result.tone).toBe("success");
		expect(target.get("palette", firstId)?.name).toBe("Selected palette");
		expect(target.get("palette", secondId)).toBeNull();
	});

	it("lets the owner inspect and import a selected nested ZIP archive", async () => {
		const nestedSource = new MemoryLibraryRepository();
		const nestedPalette = nestedSource.createPalette({ name: "Nested archive palette" });
		if (!nestedPalette.ok || !nestedPalette.value) throw new Error("Nested fixture failed");
		const nestedPackage = buildLibraryPackage(nestedSource.exportSnapshot().records, []);
		const nestedZip = await encodeLibraryZip(nestedPackage);
		expect(nestedZip.ok).toBe(true);
		if (!nestedZip.ok) return;

		const rootSource = new MemoryLibraryRepository();
		rootSource.createPalette({ name: "Root archive palette" });
		const rootPackage = buildLibraryPackage(rootSource.exportSnapshot().records, []);
		const rootZip = await encodeLibraryZip(rootPackage, [
			{ path: "archives/nested.zip", bytes: nestedZip.bytes },
		]);
		expect(rootZip.ok).toBe(true);
		if (!rootZip.ok) return;

		const target = new MemoryLibraryRepository();
		const fileIO: PackageFileIO = {
			pickZipFile: async () => rootZip.bytes,
			saveZipFile: async () => undefined,
			reviewNestedArchives: async (root) => {
				const selected = await openNestedLibraryZip(root, "archives/nested.zip");
				if (!selected.ok) throw new Error(selected.message);
				return selected;
			},
			chooseImportMode: async () => "merge",
			reviewConflicts: async () => ({}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(target, fileIO).dispatch(
			"action.import.palette",
			context,
		);
		expect(result.tone).toBe("success");
		expect(target.get("palette", nestedPalette.value.id)?.name).toBe("Nested archive palette");
		expect(target.list("palette").map((record) => record.name)).toEqual([
			"Nested archive palette",
		]);
	});

	it("does not mutate the library when the file picker is cancelled", async () => {
		const target = new MemoryLibraryRepository();
		target.createPalette({ name: "Keep" });
		const fileIO: PackageFileIO = {
			pickZipFile: async () => null,
			saveZipFile: async () => undefined,
			chooseImportMode: async () => null,
			reviewConflicts: async () => ({}),
			showImportReport: async () => undefined,
		};
		const result = await dispatcherFor(target, fileIO).dispatch(
			"action.import.palette",
			context,
		);
		expect(result.tone).toBe("warning");
		expect(target.list("palette").map((record) => record.name)).toEqual(["Keep"]);
	});
	it("reports permanent deletion separately when note-assignment cleanup cannot persist", async () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "Assigned palette" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const trashed = library.trash("palette", created.value.id, created.value.revision);
		if (!trashed.ok) throw new Error("Trash fixture failed");

		const assignments: NoteAssignmentsData = {
			version: 1,
			notes: {
				"notes/linked.md": { paletteId: created.value.id, backgroundId: null },
			},
		};
		const styling = new NoteStylingService(
			{
				getActiveNotePath: () => null,
				getRecordData: () => null,
				controller: new StylingController(),
				onSessionChanged: () => {},
				loadSaved: () => assignments,
				save: async () => false,
			},
			assignments,
		);
		const ui = createUiRuntime({ library, styling });
		ui.nav.navigate("trash", { libraryKind: "palette", focusedItemId: created.value.id });

		const result = await ui.dispatcher.dispatch("action.trash.delete-permanently", {
			...context,
			input: { confirmed: true },
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toContain("record was permanently deleted");
		expect(result.message).toContain("saved note assignments could not be updated");
		expect(ui.library.get("palette", created.value.id)).toBeNull();
		expect(styling.getSavedData().notes["notes/linked.md"]?.paletteId).toBe(created.value.id);
		expect(
			ui.activityLog.list().some((event) => event.code === "NOTE_ASSIGNMENT_CLEANUP_FAILED"),
		).toBe(true);
		expect((await ui.session.reloadFromHost()).ok).toBe(true);
		expect(ui.library.get("palette", created.value.id)).toBeNull();
	});

	it("clears saved note references after a confirmed permanent deletion", async () => {
		const library = new MemoryLibraryRepository();
		const created = library.createBackground({ name: "Assigned background" });
		if (!created.ok || !created.value) throw new Error("Background fixture failed");
		const trashed = library.trash("background", created.value.id, created.value.revision);
		if (!trashed.ok) throw new Error("Trash fixture failed");

		let assignments: NoteAssignmentsData = {
			version: 1,
			notes: {
				"notes/linked.md": { paletteId: null, backgroundId: created.value.id },
			},
		};
		const styling = new NoteStylingService(
			{
				getActiveNotePath: () => null,
				getRecordData: () => null,
				controller: new StylingController(),
				onSessionChanged: () => {},
				loadSaved: () => assignments,
				save: async (data) => {
					assignments = data;
					return true;
				},
			},
			assignments,
		);
		const ui = createUiRuntime({ library, styling });
		ui.nav.navigate("trash", { libraryKind: "background", focusedItemId: created.value.id });

		const result = await ui.dispatcher.dispatch("action.trash.delete-permanently", {
			...context,
			input: { confirmed: true },
		});

		expect(result.tone).toBe("success");
		expect(ui.library.get("background", created.value.id)).toBeNull();
		expect(styling.getSavedData().notes["notes/linked.md"]).toBeUndefined();
		expect(assignments.notes["notes/linked.md"]).toBeUndefined();
		expect((await ui.session.reloadFromHost()).ok).toBe(true);
		expect(ui.library.get("background", created.value.id)).toBeNull();
	});
});

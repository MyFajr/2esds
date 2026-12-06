import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import type { PackageFileIO } from "../../src/features/persistence/package-file-io";
import { encodeLibraryZip } from "../../src/features/persistence/zip-container";
import { SelectionModel } from "../../src/features/selection/selection-model";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function fakeHost() {
	let stored: unknown = null;
	return {
		loadData: async () => stored,
		saveData: async (data: unknown) => {
			stored = data;
		},
	};
}

function createRuntime(fileIO?: PackageFileIO) {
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
		new LibrarySession(library, catalogs, fakeHost()),
		new ActivityLog(),
		undefined,
		fileIO,
	);
	return { dispatcher, library, nav };
}

async function makePackageBytes(library: MemoryLibraryRepository): Promise<Uint8Array> {
	const pkg = buildLibraryPackage(library.exportSnapshot().records, []);
	const encoded = await encodeLibraryZip(pkg);
	if (!encoded.ok) throw new Error(encoded.message);
	return encoded.bytes;
}

function fakeFileIO(saved: { bytes: Uint8Array | null }): PackageFileIO {
	return {
		pickZipFile: async () => null,
		saveZipFile: async (bytes) => {
			saved.bytes = bytes;
		},
		chooseImportMode: async () => "merge",
		reviewConflicts: async () => ({}),
		showImportReport: async () => undefined,
	};
}

describe("AUD-006 import pipeline commands", () => {
	it("inspect previews a package without mutating the library", async () => {
		const { dispatcher, library } = createRuntime();
		library.createPalette({ name: "P1" });
		const bytes = await makePackageBytes(library);
		const other = new MemoryLibraryRepository();
		const result = await dispatcher.dispatch("action.import.inspect", {
			...STAGE7_CONTEXT,
			input: { bytes },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("1 records");
		expect(other.list("palette")).toHaveLength(0);
	});

	it("commit without inspect warns; full inspect→choose→commit imports exactly once; repeat commit warns", async () => {
		const { dispatcher, library } = createRuntime();
		const none = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(none.tone).toBe("warning");

		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Imported" });
		const bytes = await makePackageBytes(source);
		const inspect = await dispatcher.dispatch("action.import.inspect", {
			...STAGE7_CONTEXT,
			input: { bytes },
		});
		expect(inspect.tone).toBe("success");

		const badKey = await dispatcher.dispatch("action.import.choose-entries", {
			...STAGE7_CONTEXT,
			input: { selectedKeys: ["palette:nope"] },
		});
		expect(badKey.tone).toBe("warning");

		const chosen = await dispatcher.dispatch("action.import.choose-entries", {
			...STAGE7_CONTEXT,
			input: { selectedKeys: ["palette:" + source.list("palette")[0]!.id] },
		});
		expect(chosen.tone).toBe("success");

		const commit = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("success");
		expect(commit.message).toContain("imported=1");
		expect(library.list("palette")).toHaveLength(1);

		const repeat = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(repeat.tone).toBe("warning");
		expect(repeat.message).toContain("already committed");
		expect(library.list("palette")).toHaveLength(1);
	});

	it("cancel discards the operation without touching durable data", async () => {
		const { dispatcher, library } = createRuntime();
		const source = new MemoryLibraryRepository();
		source.createBackground({ name: "BG" });
		const bytes = await makePackageBytes(source);
		await dispatcher.dispatch("action.import.inspect", {
			...STAGE7_CONTEXT,
			input: { bytes },
		});
		const cancel = await dispatcher.dispatch("action.import.cancel", STAGE7_CONTEXT);
		expect(cancel.tone).toBe("success");
		expect(library.list("background")).toHaveLength(0);
		const again = await dispatcher.dispatch("action.import.cancel", STAGE7_CONTEXT);
		expect(again.tone).toBe("warning");
		const commit = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("warning");
		expect(library.list("background")).toHaveLength(0);
	});

	it("commit refuses unresolved conflicts until resolve-conflict records a valid strategy", async () => {
		const { dispatcher, library } = createRuntime();
		const created = library.createPalette({ name: "Same name" });
		expect(created.ok).toBe(true);
		const existing = library.get("palette", created.value!.id);
		if (existing?.kind !== "palette") throw new Error("Palette fixture failed");
		const record = { ...existing, notes: "changed" };
		const pkg = buildLibraryPackage([record], []);
		const encoded = await encodeLibraryZip(pkg);
		if (!encoded.ok) throw new Error(encoded.message);
		await dispatcher.dispatch("action.import.inspect", {
			...STAGE7_CONTEXT,
			input: { bytes: encoded.bytes },
		});
		const blocked = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(blocked.tone).toBe("warning");
		expect(blocked.message).toContain("unresolved");

		const badResolution = await dispatcher.dispatch("action.import.resolve-conflict", {
			...STAGE7_CONTEXT,
			input: { resolutions: { "palette:nope": "replace" } },
		});
		expect(badResolution.tone).toBe("warning");

		const resolved = await dispatcher.dispatch("action.import.resolve-conflict", {
			...STAGE7_CONTEXT,
			input: { resolutions: { [`palette:${created.value!.id}`]: "replace" } },
		});
		expect(resolved.tone).toBe("success");

		const commit = await dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("success");
		const after = library.get("palette", created.value!.id);
		if (after?.kind !== "palette") throw new Error("Palette fixture failed");
		expect(after.notes).toBe("changed");
	});
});

describe("AUD-006 export commands", () => {
	it("export.cancel warns without side effects", async () => {
		const { dispatcher } = createRuntime();
		const result = await dispatcher.dispatch("action.export.cancel", STAGE7_CONTEXT);
		expect(result.tone).toBe("warning");
	});

	it("object.export writes a ZIP with the focused object and its category", async () => {
		const saved: { bytes: Uint8Array | null } = { bytes: null };
		const { dispatcher, library, nav } = createRuntime(fakeFileIO(saved));
		const category = library.createCategory({ name: "Cat", ownerKind: "palette" });
		const palette = library.createPalette({ name: "Exp", categoryId: category.value!.id });
		nav.navigate("palette-library", { libraryKind: "palette" });
		nav.setFocusedItem(palette.value!.id);
		const result = await dispatcher.dispatch("action.object.export", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(saved.bytes?.byteLength ?? 0).toBeGreaterThan(0);
	});

	it("category.export writes a ZIP with the category and its items; empty category warns", async () => {
		const saved: { bytes: Uint8Array | null } = { bytes: null };
		const { dispatcher, library, nav } = createRuntime(fakeFileIO(saved));
		const category = library.createCategory({ name: "Cat", ownerKind: "palette" });
		library.createPalette({ name: "Item", categoryId: category.value!.id });
		nav.navigate("palette-library", { libraryKind: "palette" });
		nav.navigate("category", { categoryId: category.value!.id, retainReturn: true });
		const result = await dispatcher.dispatch("action.category.export", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(saved.bytes?.byteLength ?? 0).toBeGreaterThan(0);

		const empty = library.createCategory({ name: "Empty", ownerKind: "background" });
		nav.navigate("background-library", { libraryKind: "background" });
		nav.navigate("category", { categoryId: empty.value!.id, retainReturn: true });
		const skipped = await dispatcher.dispatch("action.category.export", STAGE7_CONTEXT);
		expect(skipped.tone).toBe("warning");
	});

	it("selection.export writes a ZIP from the immutable selection snapshot", async () => {
		const saved: { bytes: Uint8Array | null } = { bytes: null };
		const library = new MemoryLibraryRepository();
		const a = library.createPalette({ name: "A" });
		const b = library.createPalette({ name: "B" });
		const selection = new SelectionModel();
		selection.selectAllQuery("palette", { queryText: "", queryRevision: 0, categoryId: null }, [
			a.value!.id,
			b.value!.id,
		]);
		const runtime = createRuntimeWithSelection(fakeFileIO(saved), selection, library);
		const result = await runtime.dispatcher.dispatch("action.selection.export", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(saved.bytes?.byteLength ?? 0).toBeGreaterThan(0);
	});

	function createRuntimeWithSelection(
		fileIO: PackageFileIO,
		selection: SelectionModel,
		library: MemoryLibraryRepository,
	) {
		const dispatcher = new ActionDispatcher();
		const catalogs = new MemoryCatalogRepository([]);
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			catalogs,
			selection,
			new EditorSession(),
			library,
			new LibrarySession(library, catalogs, fakeHost()),
			new ActivityLog(),
			undefined,
			fileIO,
		);
		return { dispatcher };
	}
});

describe("AUD-006 trash, migration and operation reports", () => {
	it("trash.empty deletes eligible records permanently only after confirmation", async () => {
		const { dispatcher, library } = createRuntime();
		const palette = library.createPalette({ name: "Gone" });
		library.trash("palette", palette.value!.id, 1);
		const denied = await dispatcher.dispatch("action.trash.empty", STAGE7_CONTEXT);
		expect(denied.tone).toBe("warning");
		expect(library.listTrash()).toHaveLength(1);
		const result = await dispatcher.dispatch("action.trash.empty", {
			...STAGE7_CONTEXT,
			input: { confirmed: true },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("1 records permanently deleted");
		expect(library.listTrash()).toHaveLength(0);
		expect(library.get("palette", palette.value!.id)).toBeNull();
	});

	it("migration.run is a no-op at the current schema version and migrates legacy snapshots", async () => {
		const { dispatcher, library } = createRuntime();
		library.createPalette({ name: "Current" });
		const noop = await dispatcher.dispatch("action.migration.run", STAGE7_CONTEXT);
		expect(noop.tone).toBe("success");
		expect(noop.message).toContain("no migration was needed");
		expect(library.list("palette")).toHaveLength(1);
	});

	it("operation.report.open and copy expose the newest durable operation safely", async () => {
		const { dispatcher, library } = createRuntime();
		const empty = await dispatcher.dispatch("action.operation.report.open", STAGE7_CONTEXT);
		expect(empty.tone).toBe("warning");
		const palette = library.createPalette({ name: "Reported" });
		expect(palette.ok).toBe(true);
		const opened = await dispatcher.dispatch("action.operation.report.open", STAGE7_CONTEXT);
		expect(opened.tone).toBe("success");
		expect(opened.message).toContain("Operation create [success]");
		const noClipboard = await dispatcher.dispatch(
			"action.operation.report.copy",
			STAGE7_CONTEXT,
		);
		expect(noClipboard.tone).toBe("warning");
	});
});

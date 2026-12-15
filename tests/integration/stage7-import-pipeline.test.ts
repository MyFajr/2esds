import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { isImportActive } from "../../src/features/navigation/import-export-activity";
import { buildLibraryPackage, integrityHash } from "../../src/features/persistence/package-format";
import {
	importLibraryPackage,
	importPreparedLibraryPackageBestEffort,
	previewLibraryPackage,
} from "../../src/features/persistence/package-import";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import { decodeLibraryZip, encodeLibraryZip } from "../../src/features/persistence/zip-container";
import { createUiRuntime } from "../helpers/ui-harness";
import type { ImportReport, PackageFileIO } from "../../src/features/persistence/package-file-io";
import type { ImportProvenance } from "../../src/features/persistence/types";

function createPackageFileIO(
	fileIO: Pick<PackageFileIO, "pickZipFile" | "saveZipFile" | "chooseImportMode"> &
		Partial<PackageFileIO>,
): PackageFileIO {
	return {
		...fileIO,
		reviewConflicts: fileIO.reviewConflicts ?? (async () => ({})),
		showImportReport: fileIO.showImportReport ?? (async () => {}),
	};
}

describe("Stage 7 host-agnostic import pipeline", () => {
	it("imports logical package with journal bookends", () => {
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "In" });
		source.createCategory({ name: "Cat", ownerKind: "palette" });
		const pkg = buildLibraryPackage(source.exportSnapshot().records, source.listRecents());
		const target = new MemoryLibraryRepository();
		const journal = new OperationJournal();
		const started = journal.start("import.palette", pkg.manifest.packageId);
		const result = importLibraryPackage(target, pkg, "replace");
		journal.complete(started.id, result.ok ? "committed" : "failed", result.code);
		expect(result.ok).toBe(true);
		expect(target.list("palette")).toHaveLength(1);
		expect(target.list("category")).toHaveLength(1);
		expect(journal.incomplete()).toHaveLength(0);
	});
});

describe("import merge mode", () => {
	it("merges without wiping existing unrelated records", () => {
		const target = new MemoryLibraryRepository();
		target.createPalette({ name: "Existing" });
		const source = new MemoryLibraryRepository();
		source.createBackground({ name: "Incoming" });
		const pkg = buildLibraryPackage(source.exportSnapshot().records, []);
		const result = importLibraryPackage(target, pkg, "merge");
		expect(result.ok).toBe(true);
		expect(target.list("palette")).toHaveLength(1);
		expect(target.list("background")).toHaveLength(1);
	});
});

describe("per-record import conflict resolution", () => {
	it("previews collisions without mutating the library", () => {
		const target = new MemoryLibraryRepository();
		const existing = target.createPalette({ name: "Existing" });
		if (!existing.ok || !existing.value) throw new Error("Palette fixture failed");
		const incoming = {
			...existing.value,
			name: "Incoming",
		};
		const pkg = buildLibraryPackage([incoming], []);
		const preview = previewLibraryPackage(target, pkg);
		expect(preview.ok).toBe(true);
		if (!preview.ok) return;
		expect(preview.conflicts).toMatchObject([
			{
				key: `palette:${existing.value.id}`,
				incomingName: "Incoming",
				existingName: "Existing",
			},
		]);
		expect(target.get("palette", existing.value.id)?.name).toBe("Existing");
	});

	it("replaces only the selected conflicting record", () => {
		const target = new MemoryLibraryRepository();
		const first = target.createPalette({ name: "First" });
		const second = target.createPalette({ name: "Second" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixture failed");
		}
		const pkg = buildLibraryPackage(
			[
				{ ...first.value, name: "First incoming" },
				{ ...second.value, name: "Second incoming" },
			],
			[],
		);
		const result = importLibraryPackage(target, pkg, "merge", {
			[`palette:${first.value.id}`]: "replace",
		});
		expect(result.ok).toBe(true);
		expect(result.imported).toBe(1);
		expect(result.skipped).toBe(1);
		expect(target.get("palette", first.value.id)?.name).toBe("First incoming");
		expect(target.get("palette", second.value.id)?.name).toBe("Second");
	});

	it("duplicates colliding categories and items while remapping their references", () => {
		const target = new MemoryLibraryRepository();
		const category = target.createCategory({ name: "Original category", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const palette = target.createPalette({
			name: "Original palette",
			categoryId: category.value.id,
		});
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const categoryId = category.value.id;
		const paletteId = palette.value.id;
		target.setCategoryCover(categoryId, paletteId, category.value.revision);
		const incoming = target.exportSnapshot().records.map((record) => ({
			...record,
			name: `Incoming ${record.name}`,
		}));
		const pkg = buildLibraryPackage(incoming, []);
		const result = importLibraryPackage(target, pkg, "merge", {
			[`category:${categoryId}`]: "duplicate",
			[`palette:${paletteId}`]: "duplicate",
		});
		expect(result.ok).toBe(true);
		expect(result.imported).toBe(2);
		expect(target.list("category")).toHaveLength(2);
		expect(target.list("palette")).toHaveLength(2);
		const copiedCategoryRecord = target
			.list("category")
			.find((record) => record.id !== categoryId);
		const copiedPaletteRecord = target
			.list("palette")
			.find((record) => record.id !== paletteId);
		if (copiedCategoryRecord?.kind !== "category" || copiedPaletteRecord?.kind !== "palette") {
			throw new Error("Copied records were not created");
		}
		expect(copiedCategoryRecord.coverItemId).toBe(copiedPaletteRecord.id);
		expect(copiedPaletteRecord.categoryId).toBe(copiedCategoryRecord.id);
	});

	it("rejects incompatible copy and replace choices without partial mutation", () => {
		const target = new MemoryLibraryRepository();
		const category = target.createCategory({ name: "Original category", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const categoryId = category.value.id;
		const palette = target.createPalette({ name: "Original palette", categoryId });
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const paletteId = palette.value.id;
		target.setCategoryCover(categoryId, paletteId, category.value.revision);
		const incoming = target.exportSnapshot().records.map((record) => ({
			...record,
			name: `Incoming ${record.name}`,
		}));
		const pkg = buildLibraryPackage(incoming, []);
		const result = importLibraryPackage(target, pkg, "merge", {
			[`category:${categoryId}`]: "duplicate",
			[`palette:${paletteId}`]: "replace",
		});
		expect(result.ok).toBe(false);
		expect(target.list("category")).toHaveLength(1);
		expect(target.list("palette")).toHaveLength(1);
		expect(target.get("palette", paletteId)?.name).toBe("Original palette");
	});
});

describe("best-effort object import", () => {
	it("honors an explicit uncategorized destination instead of importing the package category", async () => {
		const source = new MemoryLibraryRepository();
		const category = source.createCategory({ name: "Package category", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const palette = source.createPalette({
			name: "Selected palette",
			categoryId: category.value.id,
		});
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const snapshot = source.exportSnapshot();
		const target = new MemoryLibraryRepository();
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			snapshot,
			{},
			{
				selectedKeys: [`palette:${palette.value.id}`],
				categoryDestinations: { [`palette:${palette.value.id}`]: null },
			},
		);
		expect(result.failed).toHaveLength(0);
		expect(target.get("palette", palette.value.id)?.categoryId).toBeNull();
		expect(target.get("category", category.value.id)).toBeNull();
	});

	it("commits valid object groups while rolling back an invalid object and its category", async () => {
		const source = new MemoryLibraryRepository();
		const badCategory = source.createCategory({
			name: "Wrong owner",
			ownerKind: "background",
		});
		const badPalette = source.createPalette({ name: "Invalid item" });
		const goodCategory = source.createCategory({
			name: "Palette category",
			ownerKind: "palette",
		});
		const goodPalette = source.createPalette({
			name: "Valid item",
			categoryId: goodCategory.ok && goodCategory.value ? goodCategory.value.id : null,
		});
		if (
			!badCategory.ok ||
			!badCategory.value ||
			!badPalette.ok ||
			!badPalette.value ||
			!goodCategory.ok ||
			!goodCategory.value ||
			!goodPalette.ok ||
			!goodPalette.value
		) {
			throw new Error("Import fixtures failed");
		}
		const invalidPalette = {
			...badPalette.value,
			categoryId: badCategory.value.id,
		};
		const pkg = buildLibraryPackage(
			[badCategory.value, invalidPalette, goodCategory.value, goodPalette.value],
			[],
		);
		const target = new MemoryLibraryRepository();
		const result = await importPreparedLibraryPackageBestEffort(target, {
			schemaVersion: pkg.manifest.schemaVersion,
			records: pkg.records,
			recents: pkg.recents,
		});
		expect(result.failed).toHaveLength(1);
		expect(result.failed[0]?.id).toBe(invalidPalette.id);
		expect(target.get("category", badCategory.value.id)).toBeNull();
		expect(target.get("palette", invalidPalette.id)).toBeNull();
		expect(target.get("category", goodCategory.value.id)).not.toBeNull();
		expect(target.get("palette", goodPalette.value.id)).not.toBeNull();
	});

	it("restores a category cover link in the same transaction as its cover item", async () => {
		const source = new MemoryLibraryRepository();
		const category = source.createCategory({
			name: "Cover category",
			ownerKind: "palette",
		});
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const first = source.createPalette({ name: "First", categoryId: category.value.id });
		const cover = source.createPalette({ name: "Cover", categoryId: category.value.id });
		if (!first.ok || !first.value || !cover.ok || !cover.value) {
			throw new Error("Palette fixtures failed");
		}
		source.setCategoryCover(category.value.id, cover.value.id, category.value.revision);
		const snapshot = source.exportSnapshot();
		const target = new MemoryLibraryRepository();
		const result = await importPreparedLibraryPackageBestEffort(target, snapshot);
		expect(result.failed).toHaveLength(0);
		expect(target.get("category", category.value.id)?.kind).toBe("category");
		const importedCategory = target.get("category", category.value.id);
		if (importedCategory?.kind !== "category") throw new Error("Category was not imported");
		expect(importedCategory.coverItemId).toBe(cover.value.id);
	});

	it("persists each object and rolls back only the object whose save fails", async () => {
		const source = new MemoryLibraryRepository();
		const first = source.createPalette({ name: "First object" });
		const second = source.createPalette({ name: "Second object" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixtures failed");
		}
		const secondId = second.value.id;
		const target = new MemoryLibraryRepository();
		const snapshot = source.exportSnapshot();
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			snapshot,
			{},
			{
				onCommit: async (progress) =>
					progress.lastRecordKey === `palette:${secondId}`
						? { ok: false, code: "SAVE_FAILED", message: "simulated storage failure" }
						: { ok: true, code: "SAVED", message: "saved" },
				onRollback: async () => ({
					ok: true,
					code: "SAVED",
					message: "previous object state restored",
				}),
			},
		);
		expect(result.imported).toBe(1);
		expect(result.storageFailure).toContain("simulated storage failure");
		expect(result.failed.some((failure) => failure.id === secondId)).toBe(true);
		expect(target.get("palette", first.value.id)).not.toBeNull();
		expect(target.get("palette", second.value.id)).toBeNull();
	});

	it("persists a replayable status for every imported or skipped object", async () => {
		const source = new MemoryLibraryRepository();
		const first = source.createPalette({ name: "Existing object" });
		const second = source.createPalette({ name: "New object" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixtures failed");
		}
		const snapshot = source.exportSnapshot();
		const target = new MemoryLibraryRepository();
		const seeded = target.importSnapshot(
			{ schemaVersion: snapshot.schemaVersion, records: [first.value], recents: [] },
			"replace",
		);
		expect(seeded.ok).toBe(true);

		const journal = new OperationJournal();
		const intent = journal.start("package.import", "package-2");
		let lastFailedCount = 0;
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			snapshot,
			{},
			{
				onCommit: async (progress) => {
					journal.updateProgress(intent.id, progress);
					journal.updateRecord(intent.id, {
						key: progress.lastRecordKey,
						status: "committed",
					});
					return { ok: true, code: "SAVED", message: "saved" };
				},
				onFailure: async (progress) => {
					journal.updateProgress(intent.id, progress);
					const status = progress.failed > lastFailedCount ? "failed" : "skipped";
					lastFailedCount = progress.failed;
					journal.updateRecord(intent.id, {
						key: progress.lastRecordKey,
						status,
					});
					return { ok: true, code: "SAVED", message: "saved" };
				},
			},
		);

		expect(result.imported).toBe(1);
		expect(result.skipped).toBe(1);
		expect(journal.list()[0]?.progress?.records).toMatchObject([
			{ key: `palette:${first.value.id}`, status: "skipped" },
			{ key: `palette:${second.value.id}`, status: "committed" },
		]);
		const hydrated = new OperationJournal();
		hydrated.hydrate(journal.list());
		expect(hydrated.list()[0]?.progress?.records).toHaveLength(2);
	});

	it("duplicates a conflicting category once and reuses its remapped ID for later objects", async () => {
		const source = new MemoryLibraryRepository();
		const category = source.createCategory({
			name: "Source category",
			ownerKind: "palette",
		});
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const first = source.createPalette({
			name: "First",
			categoryId: category.value.id,
		});
		const second = source.createPalette({
			name: "Second",
			categoryId: category.value.id,
		});
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixtures failed");
		}
		const pkg = buildLibraryPackage(source.exportSnapshot().records, []);
		const target = new MemoryLibraryRepository();
		const setup = target.importSnapshot(
			{
				schemaVersion: pkg.manifest.schemaVersion,
				records: [{ ...category.value, name: "Existing category" }],
				recents: [],
			},
			"replace",
		);
		expect(setup.ok).toBe(true);
		const categoryKey = `category:${category.value.id}`;
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			{
				schemaVersion: pkg.manifest.schemaVersion,
				records: pkg.records,
				recents: pkg.recents,
			},
			{ [categoryKey]: "duplicate" },
		);
		const copiedCategoryId = result.idMap[categoryKey];
		expect(result.failed).toHaveLength(0);
		expect(copiedCategoryId).toBeDefined();
		expect(target.list("category")).toHaveLength(2);
		expect(target.get("category", category.value.id)?.name).toBe("Existing category");
		expect(
			target
				.list("palette")
				.map((record) => (record.kind === "palette" ? record.categoryId : null)),
		).toEqual([copiedCategoryId, copiedCategoryId]);
	});
});

describe("Stage 7 conflict classification", () => {
	it("distinguishes identical and changed content for the same ID", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Shared palette", notes: "Original" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const target = new MemoryLibraryRepository();
		const seeded = target.importSnapshot(
			{ schemaVersion: 1, records: [created.value], recents: [] },
			"replace",
		);
		expect(seeded.ok).toBe(true);
		const identical = previewLibraryPackage(target, buildLibraryPackage([created.value], []));
		expect(identical.ok).toBe(true);
		if (identical.ok) {
			expect(identical.conflicts[0]?.classification).toBe("same-id-same-content");
		}
		const changed = previewLibraryPackage(
			target,
			buildLibraryPackage([{ ...created.value, notes: "Updated" }], []),
		);
		expect(changed.ok).toBe(true);
		if (changed.ok) {
			expect(changed.conflicts[0]?.classification).toBe("same-id-changed-content");
			expect(changed.conflicts[0]?.changedFields).toContain("notes");
			expect(changed.conflicts[0]?.fieldDiffs).toContainEqual({
				field: "notes",
				existingValue: '"Original"',
				incomingValue: '"Updated"',
			});
		}
	});

	it("detects identical content and same-name records with different IDs", () => {
		const source = new MemoryLibraryRepository();
		const incoming = source.createPalette({
			name: "Duplicate candidate",
			notes: "Same payload",
		});
		if (!incoming.ok || !incoming.value) throw new Error("Source fixture failed");
		const target = new MemoryLibraryRepository();
		const identical = target.createPalette({
			name: "Duplicate candidate",
			notes: "Same payload",
		});
		if (!identical.ok || !identical.value) throw new Error("Target fixture failed");
		const sameContent = previewLibraryPackage(
			target,
			buildLibraryPackage([incoming.value], []),
		);
		expect(sameContent.ok).toBe(true);
		if (sameContent.ok) {
			expect(sameContent.conflicts[0]?.classification).toBe("different-id-same-content");
			expect(sameContent.conflicts[0]?.existingId).toBe(identical.value.id);
		}

		const different = previewLibraryPackage(
			target,
			buildLibraryPackage([{ ...incoming.value, notes: "Different payload" }], []),
		);
		expect(different.ok).toBe(true);
		if (different.ok) {
			expect(different.conflicts[0]?.classification).toBe("same-name-different-id");
			expect(different.conflicts[0]?.changedFields).toContain("notes");
		}
	});
});

describe("Stage 7 explicit conflict skip", () => {
	it("honors an explicit skip for a different-ID duplicate", async () => {
		const source = new MemoryLibraryRepository();
		const incoming = source.createPalette({ name: "Already here", notes: "Same payload" });
		if (!incoming.ok || !incoming.value) throw new Error("Source fixture failed");
		const target = new MemoryLibraryRepository();
		const existing = target.createPalette({ name: "Already here", notes: "Same payload" });
		if (!existing.ok || !existing.value) throw new Error("Target fixture failed");
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			{ schemaVersion: 1, records: [incoming.value], recents: [] },
			{ [`palette:${incoming.value.id}`]: "skip" },
		);
		expect(result.imported).toBe(0);
		expect(result.skipped).toBe(1);
		expect(target.list("palette")).toHaveLength(1);
	});
});

describe("Stage 7 category conflict mapping", () => {
	it("maps selected items to an existing same-name category when the package category is skipped", async () => {
		const source = new MemoryLibraryRepository();
		const sourceCategory = source.createCategory({
			name: "Shared category",
			ownerKind: "palette",
		});
		if (!sourceCategory.ok || !sourceCategory.value) {
			throw new Error("Source category fixture failed");
		}
		const item = source.createPalette({
			name: "Incoming",
			categoryId: sourceCategory.value.id,
		});
		if (!item.ok || !item.value) throw new Error("Source item fixture failed");

		const target = new MemoryLibraryRepository();
		const existingCategory = target.createCategory({
			name: "Shared category",
			ownerKind: "palette",
			order: 42,
		});
		if (!existingCategory.ok || !existingCategory.value) {
			throw new Error("Target category fixture failed");
		}
		const result = await importPreparedLibraryPackageBestEffort(
			target,
			{
				schemaVersion: 1,
				records: [sourceCategory.value, item.value],
				recents: [],
			},
			{ [`category:${sourceCategory.value.id}`]: "skip" },
		);
		expect(result.failed).toHaveLength(0);
		expect(target.get("palette", item.value.id)?.categoryId).toBe(existingCategory.value.id);
		expect(target.list("category")).toHaveLength(1);
		const preservedCategory = target.get("category", existingCategory.value.id);
		expect(preservedCategory?.kind).toBe("category");
		if (preservedCategory?.kind === "category") {
			expect(preservedCategory.order).toBe(42);
		}
	});
});
describe("Stage 7 category owner separation in conflict preview", () => {
	it("does not classify a same-name category owned by the other library as a conflict", () => {
		const source = new MemoryLibraryRepository();
		const paletteCategory = source.createCategory({
			name: "Shared name",
			ownerKind: "palette",
		});
		if (!paletteCategory.ok || !paletteCategory.value) {
			throw new Error("Palette category fixture failed");
		}
		const target = new MemoryLibraryRepository();
		const backgroundCategory = target.createCategory({
			name: "Shared name",
			ownerKind: "background",
		});
		expect(backgroundCategory.ok).toBe(true);
		const preview = previewLibraryPackage(
			target,
			buildLibraryPackage([paletteCategory.value], []),
		);
		expect(preview.ok).toBe(true);
		if (preview.ok) expect(preview.conflicts).toHaveLength(0);
	});
});

describe("import provenance integrity", () => {
	it("stores a real SHA-256 payload digest and records the resolved outcome", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Provenance source" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const sourceRecord = created.value;
		const pkg = buildLibraryPackage([sourceRecord], []);

		const target = new MemoryLibraryRepository();
		const imported = importLibraryPackage(target, pkg, "replace");
		expect(imported.ok).toBe(true);
		const first = target.get("palette", sourceRecord.id);
		expect(first?.kind === "palette" ? first.importProvenance : null).toMatchObject({
			sourceSha256: integrityHash(JSON.stringify(sourceRecord)),
			result: "created",
		});

		const updatedPackage = buildLibraryPackage(
			[{ ...sourceRecord, name: "Updated from package" }],
			[],
		);
		const updated = importLibraryPackage(target, updatedPackage, "merge", {
			[`palette:${sourceRecord.id}`]: "replace",
		});
		expect(updated.ok).toBe(true);
		const replaced = target.get("palette", sourceRecord.id);
		expect(replaced?.kind === "palette" ? replaced.importProvenance?.result : null).toBe(
			"updated",
		);
	});
});

describe("library preferences remain independent during merge import", () => {
	it("does not replace local Palette and Background preferences with package defaults", () => {
		const target = new MemoryLibraryRepository();
		target.setPreferences("palette", { density: "compact" });
		target.setPreferences("background", { density: "list" });
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Imported palette" });
		const pkg = buildLibraryPackage(source.exportSnapshot().records, []);

		const result = importLibraryPackage(target, pkg, "merge");
		expect(result.ok).toBe(true);
		expect(target.getPreferences("palette").density).toBe("compact");
		expect(target.getPreferences("background").density).toBe("list");
	});
});

describe("type-scoped ZIP replace through registered UI actions", () => {
	async function runScopedReplace(scope: "palette" | "background") {
		const otherKind = scope === "palette" ? "background" : "palette";
		const target = new MemoryLibraryRepository();
		target.setPreferences("palette", { density: "compact" });
		target.setPreferences("background", { density: "list" });
		const retainedCategory = target.createCategory({
			name: `Retained ${otherKind} category`,
			ownerKind: otherKind,
		});
		if (!retainedCategory.ok || !retainedCategory.value) {
			throw new Error("Retained category fixture failed");
		}
		const retainedItem =
			otherKind === "palette"
				? target.createPalette({
						name: "KEEP-PALETTE",
						categoryId: retainedCategory.value.id,
					})
				: target.createBackground({
						name: "KEEP-BACKGROUND",
						categoryId: retainedCategory.value.id,
					});
		if (!retainedItem.ok || !retainedItem.value) {
			throw new Error("Retained item fixture failed");
		}
		target.recordRecent({
			kind: otherKind,
			recordId: retainedItem.value.id,
			eventType: "open",
			at: 100,
		});
		const oldScopedCategory = target.createCategory({
			name: `Old ${scope} category`,
			ownerKind: scope,
		});
		if (!oldScopedCategory.ok || !oldScopedCategory.value) {
			throw new Error("Old scoped category fixture failed");
		}
		if (scope === "palette") {
			target.createPalette({
				name: "REMOVE-OLD-PALETTE",
				categoryId: oldScopedCategory.value.id,
			});
		} else {
			target.createBackground({
				name: "REMOVE-OLD-BACKGROUND",
				categoryId: oldScopedCategory.value.id,
			});
		}

		const source = new MemoryLibraryRepository();
		source.setPreferences(scope, { density: "large" });
		const incomingCategory = source.createCategory({
			name: `Incoming ${scope} category`,
			ownerKind: scope,
		});
		if (!incomingCategory.ok || !incomingCategory.value) {
			throw new Error("Incoming category fixture failed");
		}
		if (scope === "palette") {
			source.createPalette({ name: "IMPORT-PALETTE", categoryId: incomingCategory.value.id });
		} else {
			source.createBackground({
				name: "IMPORT-BACKGROUND",
				categoryId: incomingCategory.value.id,
			});
		}
		const sourceSnapshot = source.exportSnapshot();
		const pkg = buildLibraryPackage(sourceSnapshot.records, sourceSnapshot.recents, {
			...(sourceSnapshot.preferences ? { preferences: sourceSnapshot.preferences } : {}),
			...(sourceSnapshot.trashRecords ? { trashRecords: sourceSnapshot.trashRecords } : {}),
			...(sourceSnapshot.activityEvents
				? { activityEvents: sourceSnapshot.activityEvents }
				: {}),
		});
		const encoded = await encodeLibraryZip(pkg);
		if (!encoded.ok) throw new Error(encoded.message);
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "replace",
			reviewConflicts: async () => ({}),
			showImportReport: async () => {},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		const actionId = scope === "palette" ? "action.import.palette" : "action.import.background";
		const result = await ui.dispatcher.dispatch(actionId, {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});
		return { ui, result, retainedItem, retainedCategory, oldScopedCategory };
	}

	it("replaces Background without deleting Palette records, categories, recents or preferences", async () => {
		const { ui, result, retainedItem, retainedCategory, oldScopedCategory } =
			await runScopedReplace("background");
		expect(result.tone).toBe("success");
		const reload = await ui.session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(ui.library.get("palette", retainedItem.value!.id)?.name).toBe("KEEP-PALETTE");
		expect(ui.library.get("category", retainedCategory.value!.id)?.name).toBe(
			"Retained palette category",
		);
		expect(ui.library.list("background").map((record) => record.name)).toEqual([
			"IMPORT-BACKGROUND",
		]);
		expect(ui.library.get("category", oldScopedCategory.value!.id)).toBeNull();
		expect(ui.library.listRecents("palette")).toHaveLength(1);
		expect(ui.library.getPreferences("palette").density).toBe("compact");
		expect(ui.library.getPreferences("background").density).toBe("large");
	});

	it("replaces Palette without deleting Background records, categories, recents or preferences", async () => {
		const { ui, result, retainedItem, retainedCategory, oldScopedCategory } =
			await runScopedReplace("palette");
		expect(result.tone).toBe("success");
		const reload = await ui.session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(ui.library.get("background", retainedItem.value!.id)?.name).toBe("KEEP-BACKGROUND");
		expect(ui.library.get("category", retainedCategory.value!.id)?.name).toBe(
			"Retained background category",
		);
		expect(ui.library.list("palette").map((record) => record.name)).toEqual(["IMPORT-PALETTE"]);
		expect(ui.library.get("category", oldScopedCategory.value!.id)).toBeNull();
		expect(ui.library.listRecents("background")).toHaveLength(1);
		expect(ui.library.getPreferences("background").density).toBe("list");
		expect(ui.library.getPreferences("palette").density).toBe("large");
	});
});

describe("type-scoped ZIP merge selection", () => {
	it("shows only the requested library type and its categories in the selection wizard", async () => {
		const source = new MemoryLibraryRepository();
		const paletteCategory = source.createCategory({
			name: "Palette import category",
			ownerKind: "palette",
		});
		const backgroundCategory = source.createCategory({
			name: "Background import category",
			ownerKind: "background",
		});
		if (!paletteCategory.ok || !paletteCategory.value) {
			throw new Error("Palette category fixture failed");
		}
		if (!backgroundCategory.ok || !backgroundCategory.value) {
			throw new Error("Background category fixture failed");
		}
		source.createPalette({
			name: "VISIBLE-PALETTE",
			categoryId: paletteCategory.value.id,
		});
		source.createBackground({
			name: "HIDDEN-BACKGROUND",
			categoryId: backgroundCategory.value.id,
		});
		const snapshot = source.exportSnapshot();
		const pkg = buildLibraryPackage(snapshot.records, snapshot.recents);
		const encoded = await encodeLibraryZip(pkg);
		if (!encoded.ok) throw new Error(encoded.message);

		const offeredKinds: string[] = [];
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async (records) => {
				offeredKinds.push(
					...records.map((record) =>
						record.kind === "category" ? record.ownerKind : record.kind,
					),
				);
				return {
					selectedKeys: records.map((record) => `${record.kind}:${record.id}`),
					categoryDestinations: {},
				};
			},
			reviewConflicts: async () => ({}),
			showImportReport: async () => {},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		const result = await ui.dispatcher.dispatch("action.import.palette", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("success");
		const reload = await ui.session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(offeredKinds.length).toBeGreaterThan(0);
		expect(offeredKinds.every((kind) => kind === "palette")).toBe(true);
		expect(ui.library.list("palette").map((record) => record.name)).toEqual([
			"VISIBLE-PALETTE",
		]);
		expect(ui.library.list("background")).toHaveLength(0);
	});
});

describe("mixed bundle ZIP import through the registered UI action", () => {
	it("duplicates conflicting Palette/category records, remaps their links and imports Background", async () => {
		const target = new MemoryLibraryRepository();
		const targetCategory = target.createCategory({
			name: "Original palette category",
			ownerKind: "palette",
		});
		if (!targetCategory.ok || !targetCategory.value) {
			throw new Error("Target category fixture failed");
		}
		const targetPalette = target.createPalette({
			name: "Original palette",
			categoryId: targetCategory.value.id,
		});
		if (!targetPalette.ok || !targetPalette.value) {
			throw new Error("Target Palette fixture failed");
		}

		const source = new MemoryLibraryRepository();
		const copied = source.importSnapshot(target.exportSnapshot(), "replace");
		expect(copied.ok).toBe(true);
		const renamedCategory = source.renameCategory(
			targetCategory.value.id,
			"Incoming palette category",
			targetCategory.value.revision,
		);
		expect(renamedCategory.ok).toBe(true);
		const renamedPalette = source.update(
			"palette",
			targetPalette.value.id,
			targetPalette.value.revision,
			{ name: "Incoming palette" },
		);
		expect(renamedPalette.ok).toBe(true);
		const incomingBackground = source.createBackground({ name: "Incoming background" });
		if (!incomingBackground.ok || !incomingBackground.value) {
			throw new Error("Background fixture failed");
		}

		const sourceSnapshot = source.exportSnapshot();
		const pkg = buildLibraryPackage(sourceSnapshot.records, sourceSnapshot.recents);
		const encoded = await encodeLibraryZip(pkg);
		if (!encoded.ok) throw new Error(encoded.message);

		const selectedKinds: string[] = [];
		const reviewedConflictKeys: string[] = [];
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async (records) => {
				selectedKinds.push(
					...records.map((record) =>
						record.kind === "category" ? record.ownerKind : record.kind,
					),
				);
				return {
					selectedKeys: records.map((record) => `${record.kind}:${record.id}`),
					categoryDestinations: {},
				};
			},
			reviewConflicts: async (conflicts) => {
				reviewedConflictKeys.push(...conflicts.map((conflict) => conflict.key));
				return Object.fromEntries(
					conflicts.map((conflict) => [conflict.key, "duplicate" as const]),
				);
			},
			showImportReport: async () => {},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		const result = await ui.dispatcher.dispatch("action.import.bundle", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("success");
		expect(selectedKinds).toContain("palette");
		expect(selectedKinds).toContain("background");
		expect(reviewedConflictKeys).toEqual([
			`category:${targetCategory.value.id}`,
			`palette:${targetPalette.value.id}`,
		]);
		expect(ui.library.get("palette", targetPalette.value.id)?.name).toBe("Original palette");
		expect(ui.library.get("category", targetCategory.value.id)?.name).toBe(
			"Original palette category",
		);
		expect(ui.library.list("background").map((record) => record.name)).toEqual([
			"Incoming background",
		]);
		const copiedPalette = ui.library
			.list("palette")
			.find((record) => record.id !== targetPalette.value!.id);
		const copiedCategory = ui.library
			.list("category")
			.find((record) => record.id !== targetCategory.value!.id);
		expect(copiedPalette?.name).toBe("Incoming palette");
		expect(copiedCategory?.kind === "category" ? copiedCategory.name : null).toBe(
			"Incoming palette category",
		);
		expect(copiedPalette?.kind === "palette" ? copiedPalette.categoryId : null).toBe(
			copiedCategory?.id,
		);
		const reload = await ui.session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(ui.library.get("palette", targetPalette.value.id)?.name).toBe("Original palette");
		expect(ui.library.get("palette", copiedPalette!.id)?.categoryId).toBe(copiedCategory?.id);
		const catalogBackground = ui.catalogs.getById("background", incomingBackground.value.id);
		expect(catalogBackground?.name).toBe("Incoming background");
		expect(catalogBackground?.ref.id).toBe(incomingBackground.value.id);
	});
});

describe("snapshot replacement preserves import provenance", () => {
	it("keeps copied/updated provenance unchanged during authoritative storage readback", () => {
		const source = new MemoryLibraryRepository();
		source.createCategory({ name: "Imported category", ownerKind: "palette" });
		source.createPalette({ name: "Copied palette" });
		source.createBackground({ name: "Updated background" });
		const sourceSnapshot = source.exportSnapshot();
		const records = sourceSnapshot.records.map((record) => {
			const result: ImportProvenance["result"] =
				record.kind === "palette"
					? "copied"
					: record.kind === "background"
						? "updated"
						: "created";
			return {
				...record,
				importProvenance: {
					operationId: "op-provenance-readback",
					packageId: "pkg-provenance-readback",
					packageVersion: 1,
					sourceKind: record.kind,
					sourceId: record.id,
					sourcePath: `${record.kind}/${record.id}.json`,
					sourceSchemaVersion: sourceSnapshot.schemaVersion,
					sourceSha256: "a".repeat(64),
					importedAt: 123,
					result,
				},
			};
		});

		const persistedSnapshot = { ...sourceSnapshot, records };
		const authoritativeRepository = new MemoryLibraryRepository();
		const loaded = authoritativeRepository.importSnapshot(persistedSnapshot, "replace");

		expect(loaded.ok).toBe(true);
		expect(
			authoritativeRepository
				.exportSnapshot()
				.records.map((record) => record.importProvenance?.result),
		).toEqual(["created", "copied", "updated"]);
		expect(authoritativeRepository.exportSnapshot().records).toEqual(records);
	});
});

describe("partial best-effort import feedback through the registered UI action", () => {
	it("uses warning feedback when a selected item's destination category disappears", async () => {
		const source = new MemoryLibraryRepository();
		const category = source.createCategory({
			name: "Package Palette category",
			ownerKind: "palette",
		});
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const palette = source.createPalette({
			name: "Palette with destination",
			categoryId: category.value.id,
		});
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const snapshot = source.exportSnapshot();
		const pkg = buildLibraryPackage(snapshot.records, snapshot.recents);
		const encoded = await encodeLibraryZip(pkg);
		if (!encoded.ok) throw new Error(encoded.message);

		const reportState: { current: ImportReport | null } = { current: null };
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async (records) => ({
				selectedKeys: records.map((record) => `${record.kind}:${record.id}`),
				categoryDestinations: {
					[`palette:${palette.value!.id}`]: "deleted-destination-category",
				},
			}),
			reviewConflicts: async () => ({}),
			showImportReport: async (report) => {
				reportState.current = report;
			},
		});
		const ui = createUiRuntime({ library: new MemoryLibraryRepository(), fileIO });
		const result = await ui.dispatcher.dispatch("action.import.palette", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toContain("Import partially completed");
		expect(reportState.current?.failed).toMatchObject([{ code: "CATEGORY_DESTINATION" }]);
		expect(ui.library.list("palette")).toHaveLength(0);
		expect(ui.library.list("category").map((record) => record.name)).toEqual([
			"Package Palette category",
		]);
		const reload = await ui.session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(ui.library.list("palette")).toHaveLength(0);
		expect(ui.library.list("category").map((record) => record.name)).toEqual([
			"Package Palette category",
		]);
	});
});

describe("UI-origin ZIP export through the registered action", () => {
	function createExportTarget() {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({
			name: "Palette export category",
			ownerKind: "palette",
		});
		if (!category.ok || !category.value) throw new Error("Palette category fixture failed");
		const palette = library.createPalette({
			name: "Exported Palette",
			categoryId: category.value.id,
		});
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const background = library.createBackground({ name: "Do not export Background" });
		if (!background.ok || !background.value) throw new Error("Background fixture failed");
		library.recordRecent({
			kind: "palette",
			recordId: palette.value.id,
			eventType: "open",
			at: 100,
		});
		library.recordRecent({
			kind: "background",
			recordId: background.value.id,
			eventType: "open",
			at: 200,
		});
		return {
			library,
			category: category.value,
			palette: palette.value,
			background: background.value,
		};
	}

	it("exports an object with its required category and only its own library type", async () => {
		const fixture = createExportTarget();
		let savedBytes: Uint8Array | null = null;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => null,
			saveZipFile: async (bytes) => {
				savedBytes = bytes;
			},
			chooseImportMode: async () => null,
		});
		const ui = createUiRuntime({ library: fixture.library, fileIO });
		ui.nav.navigate("palette-library", {
			libraryKind: "palette",
			focusedItemId: fixture.palette.id,
		});
		const result = await ui.dispatcher.dispatch("action.object.export", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("success");
		expect(savedBytes).toBeInstanceOf(Uint8Array);
		const decoded = await decodeLibraryZip(savedBytes!);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) throw new Error(decoded.message);
		expect(
			decoded.value.records.map((record) => `${record.kind}:${record.name}`).sort(),
		).toEqual(["category:Palette export category", "palette:Exported Palette"]);
		expect(decoded.value.recents.map((event) => event.recordId)).toEqual([fixture.palette.id]);
		expect(fixture.library.get("palette", fixture.palette.id)?.categoryId).toBe(
			fixture.category.id,
		);
		expect(fixture.library.get("background", fixture.background.id)?.name).toBe(
			"Do not export Background",
		);
	});

	it("exports selected Palette records with referenced categories through the library export wizard", async () => {
		const fixture = createExportTarget();
		let savedBytes: Uint8Array | null = null;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => null,
			saveZipFile: async (bytes) => {
				savedBytes = bytes;
			},
			chooseImportMode: async () => null,
			reviewExportEntries: async (_records, ownerKind) => ({
				ownerKind,
				selectedKeys: [`palette:${fixture.palette.id}`],
			}),
		});
		const ui = createUiRuntime({ library: fixture.library, fileIO });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });

		const result = await ui.dispatcher.dispatch("action.library.export", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("success");
		expect(savedBytes).toBeInstanceOf(Uint8Array);
		const decoded = await decodeLibraryZip(savedBytes!);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) throw new Error(decoded.message);
		expect(
			decoded.value.records.map((record) => `${record.kind}:${record.name}`).sort(),
		).toEqual(["category:Palette export category", "palette:Exported Palette"]);
		expect(decoded.value.recents.map((event) => event.recordId)).toEqual([fixture.palette.id]);
	});

	it("returns warning feedback when the ZIP download/save operation rejects", async () => {
		const fixture = createExportTarget();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => null,
			saveZipFile: async () => {
				throw new Error("download permission denied");
			},
			chooseImportMode: async () => null,
		});
		const ui = createUiRuntime({ library: fixture.library, fileIO });
		ui.nav.navigate("palette-library", {
			libraryKind: "palette",
			focusedItemId: fixture.palette.id,
		});

		const result = await ui.dispatcher.dispatch("action.object.export", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toContain("ZIP export failed: download permission denied");
		expect(ui.activityLog.list().some((entry) => entry.code === "ZIP_EXPORT_FAILED")).toBe(
			true,
		);
	});
});

describe("discrete import dialog failures and cancellation", () => {
	const ctx = {
		hasPaletteSelection: false,
		hasBackgroundSelection: false,
		canApplyPreview: false,
		stageCeiling: 7 as const,
	};

	async function makeZip(name: string) {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const snapshot = source.exportSnapshot();
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(snapshot.records, snapshot.recents),
		);
		if (!encoded.ok) throw new Error(encoded.message);
		return { bytes: encoded.bytes, recordId: created.value.id };
	}

	it("keeps import activity during mode cancellation and clears it after the durable attempt", async () => {
		const fixture = await makeZip("Import activity lifecycle");
		const target = new MemoryLibraryRepository();
		let modeCalls = 0;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => {
				modeCalls += 1;
				return modeCalls === 1 ? null : "merge";
			},
		});
		const ui = createUiRuntime({ library: target, fileIO });

		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(isImportActive()).toBe(true);
		const selected = await ui.dispatcher.dispatch("action.import.choose-entries", {
			...ctx,
			input: { selectedKeys: [`palette:${fixture.recordId}`] },
		});
		expect(selected.tone).toBe("success");

		const cancelledMode = await ui.dispatcher.dispatch("action.import.commit", ctx);
		expect(cancelledMode.tone).toBe("warning");
		expect(cancelledMode.message).toContain("Choose merge or replace");
		expect(isImportActive()).toBe(true);

		const committed = await ui.dispatcher.dispatch("action.import.commit", ctx);
		expect(committed.tone).toBe("success");
		expect(isImportActive()).toBe(false);
		expect(ui.library.get("palette", fixture.recordId)?.name).toBe("Import activity lifecycle");
		expect((await ui.session.reloadFromHost()).ok).toBe(true);
		expect(ui.library.get("palette", fixture.recordId)?.name).toBe("Import activity lifecycle");
	});

	it("returns warning when the file picker rejects during import inspect", async () => {
		const target = new MemoryLibraryRepository();
		target.createPalette({ name: "Keep on picker failure" });
		const before = target.exportSnapshot();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => {
				throw new Error("file picker unavailable");
			},
			saveZipFile: async () => {},
			chooseImportMode: async () => null,
		});
		const ui = createUiRuntime({ library: target, fileIO });

		const result = await ui.dispatcher.dispatch("action.import.inspect", ctx);

		expect(result.tone).toBe("warning");
		expect(result.message).toContain("Import inspection failed: file picker unavailable");
		expect(target.exportSnapshot()).toEqual(before);
	});

	it("keeps the inspected import available when the entry-selection modal rejects", async () => {
		const fixture = await makeZip("Selection modal fixture");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => null,
			reviewImportEntries: async () => {
				throw new Error("selection modal crashed");
			},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");

		const failed = await ui.dispatcher.dispatch("action.import.choose-entries", ctx);
		expect(failed.tone).toBe("warning");
		expect(failed.message).toContain("Entry selection failed: selection modal crashed");
		expect(target.list("palette")).toHaveLength(0);
		const blockedCommit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(blockedCommit.tone).toBe("warning");
		expect(blockedCommit.message).toContain("Entry selection failed or was invalid");
		expect(target.list("palette")).toHaveLength(0);

		const recovered = await ui.dispatcher.dispatch("action.import.choose-entries", {
			...ctx,
			input: { selectedKeys: [`palette:${fixture.recordId}`] },
		});
		expect(recovered.tone).toBe("success");
		const committed = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(committed.tone).toBe("success");
		expect(ui.library.list("palette").map((record) => record.name)).toEqual([
			"Selection modal fixture",
		]);
	});

	it("keeps the inspected conflict available when the conflict modal rejects", async () => {
		const target = new MemoryLibraryRepository();
		const original = target.createPalette({ name: "Original conflict record" });
		if (!original.ok || !original.value) throw new Error("Target fixture failed");
		const source = new MemoryLibraryRepository();
		const cloned = source.importSnapshot(target.exportSnapshot(), "replace");
		if (!cloned.ok) throw new Error("Source clone fixture failed");
		const changed = source.update("palette", original.value.id, original.value.revision, {
			name: "Incoming conflict record",
		});
		if (!changed.ok) throw new Error("Incoming conflict update failed");
		const snapshot = source.exportSnapshot();
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(snapshot.records, snapshot.recents),
		);
		if (!encoded.ok) throw new Error(encoded.message);
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => null,
			reviewConflicts: async () => {
				throw new Error("conflict modal crashed");
			},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		const before = target.exportSnapshot();
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(
			(
				await ui.dispatcher.dispatch("action.import.choose-entries", {
					...ctx,
					input: { selectedKeys: [`palette:${original.value.id}`] },
				})
			).tone,
		).toBe("success");

		const failed = await ui.dispatcher.dispatch("action.import.resolve-conflict", ctx);
		expect(failed.tone).toBe("warning");
		expect(failed.message).toContain("Conflict resolution failed: conflict modal crashed");
		expect(target.exportSnapshot()).toEqual(before);

		const recovered = await ui.dispatcher.dispatch("action.import.resolve-conflict", {
			...ctx,
			input: { resolutions: { [`palette:${original.value.id}`]: "skip" } },
		});
		expect(recovered.tone).toBe("success");
	});

	it("does not commit when the import-mode dialog rejects and permits an explicit retry", async () => {
		const fixture = await makeZip("Mode modal retry fixture");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => {
				throw new Error("mode modal crashed");
			},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(
			(
				await ui.dispatcher.dispatch("action.import.choose-entries", {
					...ctx,
					input: { selectedKeys: [`palette:${fixture.recordId}`] },
				})
			).tone,
		).toBe("success");

		const failed = await ui.dispatcher.dispatch("action.import.commit", ctx);
		expect(failed.tone).toBe("warning");
		expect(failed.message).toContain("Import mode selection failed: mode modal crashed");
		expect(target.list("palette")).toHaveLength(0);

		const retried = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(retried.tone).toBe("success");
		expect(target.list("palette").map((record) => record.name)).toEqual([
			"Mode modal retry fixture",
		]);
	});

	it("does not turn an explicit empty selection into an import-all fallback", async () => {
		const fixture = await makeZip("Explicit empty selection");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const selected = await ui.dispatcher.dispatch("action.import.choose-entries", {
			...ctx,
			input: { selectedKeys: [] },
		});
		expect(selected.tone).toBe("success");
		expect(selected.message).toContain("Import entries chosen: 0 of 1");

		const committed = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(committed.tone).toBe("warning");
		expect(committed.message).toContain("No package records selected");
		expect(target.list("palette")).toHaveLength(0);
	});

	it("treats a cancelled entry-selection modal as an empty selection, not as select all", async () => {
		const fixture = await makeZip("Cancelled selection");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async () => null,
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const cancelled = await ui.dispatcher.dispatch("action.import.choose-entries", ctx);
		expect(cancelled.tone).toBe("warning");
		expect(cancelled.message).toContain("Entry selection cancelled");
		const commit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("warning");
		expect(commit.message).toContain("No package records selected");
		expect(target.list("palette")).toHaveLength(0);
	});

	it("blocks commit after an invalid entry key until the selection is explicitly retried", async () => {
		const fixture = await makeZip("Invalid selection key");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const invalid = await ui.dispatcher.dispatch("action.import.choose-entries", {
			...ctx,
			input: { selectedKeys: ["palette:unknown-record"] },
		});
		expect(invalid.tone).toBe("warning");
		const blocked = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(blocked.tone).toBe("warning");
		expect(blocked.message).toContain("Entry selection failed or was invalid");
		expect(target.list("palette")).toHaveLength(0);

		const retry = await ui.dispatcher.dispatch("action.import.choose-entries", {
			...ctx,
			input: { selectedKeys: [`palette:${fixture.recordId}`] },
		});
		expect(retry.tone).toBe("success");
		const committed = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(committed.tone).toBe("success");
		expect(target.list("palette").map((record) => record.name)).toEqual([
			"Invalid selection key",
		]);
	});

	it("rejects unknown entry IDs returned by the selection modal and blocks commit", async () => {
		const fixture = await makeZip("Unknown modal entry");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async () => ({
				selectedKeys: ["palette:unknown-from-modal"],
				categoryDestinations: {},
			}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const selection = await ui.dispatcher.dispatch("action.import.choose-entries", ctx);
		expect(selection.tone).toBe("warning");
		expect(selection.message).toContain("unknown records or invalid category destinations");
		const commit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("warning");
		expect(commit.message).toContain("Entry selection failed or was invalid");
		expect(target.list("palette")).toHaveLength(0);
	});

	it("rejects category destination entries that do not refer to a selected package item", async () => {
		const fixture = await makeZip("Unknown category destination key");
		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async () => ({
				selectedKeys: [`palette:${fixture.recordId}`],
				categoryDestinations: {
					"palette:not-selected": "package",
				},
			}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const selection = await ui.dispatcher.dispatch("action.import.choose-entries", ctx);
		expect(selection.tone).toBe("warning");
		expect(selection.message).toContain("unknown records or invalid category destinations");
		const commit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("warning");
		expect(commit.message).toContain("Entry selection failed or was invalid");
		expect(target.list("palette")).toHaveLength(0);
	});

	it("rejects invalid conflict actions from the conflict modal until a valid resolution is supplied", async () => {
		const target = new MemoryLibraryRepository();
		const original = target.createPalette({ name: "Conflict target" });
		if (!original.ok || !original.value) throw new Error("Conflict target fixture failed");
		const source = new MemoryLibraryRepository();
		const cloned = source.importSnapshot(target.exportSnapshot(), "replace");
		if (!cloned.ok) throw new Error("Conflict source clone failed");
		const changed = source.update("palette", original.value.id, original.value.revision, {
			name: "Conflict incoming",
		});
		if (!changed.ok) throw new Error("Conflict incoming update failed");
		const snapshot = source.exportSnapshot();
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(snapshot.records, snapshot.recents),
		);
		if (!encoded.ok) throw new Error(encoded.message);
		const conflictKey = `palette:${original.value.id}`;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewConflicts: async () => ({
				[conflictKey]: "erase" as never,
			}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		const before = target.exportSnapshot();
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(
			(
				await ui.dispatcher.dispatch("action.import.choose-entries", {
					...ctx,
					input: { selectedKeys: [conflictKey] },
				})
			).tone,
		).toBe("success");

		const invalid = await ui.dispatcher.dispatch("action.import.resolve-conflict", ctx);
		expect(invalid.tone).toBe("warning");
		expect(invalid.message).toContain("unknown keys or invalid actions");
		const blocked = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(blocked.tone).toBe("warning");
		expect(blocked.message).toContain("Conflict resolution failed or was invalid");
		expect(ui.library.exportSnapshot()).toEqual(before);

		const recovered = await ui.dispatcher.dispatch("action.import.resolve-conflict", {
			...ctx,
			input: { resolutions: { [conflictKey]: "skip" } },
		});
		expect(recovered.tone).toBe("success");
		const committed = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(committed.tone).toBe("success");
		expect(ui.library.exportSnapshot()).toEqual(before);
	});

	it("blocks commit while entry selection is open and ignores its result after explicit cancel", async () => {
		const fixture = await makeZip("Pending entry dialog");
		const target = new MemoryLibraryRepository();
		let resolveEntries:
			| ((
					value: {
						selectedKeys: readonly string[];
						categoryDestinations: Readonly<Record<string, string | null>>;
					} | null,
			  ) => void)
			| null = null;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async () =>
				new Promise((resolve) => {
					resolveEntries = resolve;
				}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const selectionPromise = ui.dispatcher.dispatch("action.import.choose-entries", ctx);
		await Promise.resolve();
		expect(resolveEntries).not.toBeNull();

		const blockedCommit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(blockedCommit.tone).toBe("warning");
		expect(blockedCommit.message).toContain("Finish or cancel the open import dialog");
		const cancelled = await ui.dispatcher.dispatch("action.import.cancel", ctx);
		expect(cancelled.tone).toBe("success");
		resolveEntries!({
			selectedKeys: [`palette:${fixture.recordId}`],
			categoryDestinations: {},
		});
		const staleResult = await selectionPromise;
		expect(staleResult.tone).toBe("warning");
		expect(staleResult.message).toContain(
			"Import inspection changed while the selection dialog was open",
		);
		expect(target.list("palette")).toHaveLength(0);
	});

	it("locks inspect, cancel and duplicate commit while the import-mode dialog is pending", async () => {
		const fixture = await makeZip("Pending mode dialog");
		const target = new MemoryLibraryRepository();
		let resolveMode: ((value: "merge" | "replace" | null) => void) | null = null;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () =>
				new Promise((resolve) => {
					resolveMode = resolve;
				}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(
			(
				await ui.dispatcher.dispatch("action.import.choose-entries", {
					...ctx,
					input: { selectedKeys: [`palette:${fixture.recordId}`] },
				})
			).tone,
		).toBe("success");
		const firstCommit = ui.dispatcher.dispatch("action.import.commit", ctx);
		await Promise.resolve();
		expect(resolveMode).not.toBeNull();

		const duplicateCommit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(duplicateCommit.tone).toBe("warning");
		expect(duplicateCommit.message).toContain("already in progress");
		const cancelled = await ui.dispatcher.dispatch("action.import.cancel", ctx);
		expect(cancelled.tone).toBe("warning");
		expect(cancelled.message).toContain("cannot be cancelled");
		const secondInspect = await ui.dispatcher.dispatch("action.import.inspect", ctx);
		expect(secondInspect.tone).toBe("warning");
		expect(secondInspect.message).toContain("commit is in progress");

		resolveMode!("merge");
		const committed = await firstCommit;
		expect(committed.tone).toBe("success");
		expect(target.list("palette").map((record) => record.name)).toEqual([
			"Pending mode dialog",
		]);
	});

	it("consumes the discrete import intent after a partial durable commit and blocks duplicate commit", async () => {
		const source = new MemoryLibraryRepository();
		const category = source.createCategory({
			name: "Committed category only",
			ownerKind: "palette",
		});
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const palette = source.createPalette({
			name: "Palette must fail",
			categoryId: category.value.id,
		});
		if (!palette.ok || !palette.value) throw new Error("Palette fixture failed");
		const snapshot = source.exportSnapshot();
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(snapshot.records, snapshot.recents),
		);
		if (!encoded.ok) throw new Error(encoded.message);

		const target = new MemoryLibraryRepository();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => encoded.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewImportEntries: async (records) => ({
				selectedKeys: records.map((record) => `${record.kind}:${record.id}`),
				categoryDestinations: {
					[`palette:${palette.value!.id}`]: "deleted-destination-category",
				},
			}),
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect((await ui.dispatcher.dispatch("action.import.choose-entries", ctx)).tone).toBe(
			"success",
		);

		const first = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(first.tone).toBe("warning");
		expect(isImportActive()).toBe(false);
		expect(first.message).toContain("Import partially completed");
		expect(ui.library.list("category").map((record) => record.name)).toEqual([
			"Committed category only",
		]);
		expect(ui.library.list("palette")).toHaveLength(0);
		const afterPartialCommit = ui.library.exportSnapshot();
		expect((await ui.session.reloadFromHost()).ok).toBe(true);
		expect(ui.library.exportSnapshot()).toEqual(afterPartialCommit);

		const repeated = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(repeated.tone).toBe("warning");
		expect(repeated.message).toContain("already committed");
		expect(ui.library.exportSnapshot()).toEqual(afterPartialCommit);
	});

	it("invalidates an older inspected package when a newer nested-archive inspection is cancelled", async () => {
		const first = await makeZip("Previously inspected package");
		const second = await makeZip("New package whose nested dialog is cancelled");
		const target = new MemoryLibraryRepository();
		let pickerCalls = 0;
		let nestedReviewCalls = 0;
		const fileIO = createPackageFileIO({
			pickZipFile: async () => {
				pickerCalls += 1;
				return pickerCalls === 1 ? first.bytes : second.bytes;
			},
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
			reviewNestedArchives: async (decoded) => {
				nestedReviewCalls += 1;
				return nestedReviewCalls === 1 ? decoded : null;
			},
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		expect(
			(
				await ui.dispatcher.dispatch("action.import.choose-entries", {
					...ctx,
					input: { selectedKeys: [`palette:${first.recordId}`] },
				})
			).tone,
		).toBe("success");

		const cancelledInspection = await ui.dispatcher.dispatch("action.import.inspect", ctx);
		expect(cancelledInspection.tone).toBe("warning");
		expect(cancelledInspection.message).toContain("Nested archive inspection cancelled");
		const staleCommit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(staleCommit.tone).toBe("warning");
		expect(staleCommit.message).toContain("Run import inspect first");
		expect(target.list("palette")).toHaveLength(0);
	});

	it("cancels an inspected import before commit without changing durable library data", async () => {
		const fixture = await makeZip("Cancel import fixture");
		const target = new MemoryLibraryRepository();
		target.createPalette({ name: "Existing data" });
		const before = target.exportSnapshot();
		const fileIO = createPackageFileIO({
			pickZipFile: async () => fixture.bytes,
			saveZipFile: async () => {},
			chooseImportMode: async () => "merge",
		});
		const ui = createUiRuntime({ library: target, fileIO });
		expect((await ui.dispatcher.dispatch("action.import.inspect", ctx)).tone).toBe("success");
		const cancelled = await ui.dispatcher.dispatch("action.import.cancel", ctx);
		expect(cancelled.tone).toBe("success");
		expect(target.exportSnapshot()).toEqual(before);
		const commit = await ui.dispatcher.dispatch("action.import.commit", {
			...ctx,
			input: { mode: "merge" },
		});
		expect(commit.tone).toBe("warning");
		expect(commit.message).toContain("Run import inspect first");
		expect(target.exportSnapshot()).toEqual(before);
	});
});

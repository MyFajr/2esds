import { describe, expect, it } from "vitest";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";
import type { PaletteColorRole, PaletteV2 } from "../../../src/core/palette/types";
import type { SemanticClassId } from "../../../src/core/semantic-classes/ids";
import {
	createBackup,
	createBackupFromSnapshot,
	restoreBackup,
} from "../../../src/features/persistence/backup-restore";

function validPalettePayload(id: string, name: string): PaletteV2 {
	const semanticRoles = {} as Record<SemanticClassId, PaletteColorRole>;
	for (const semanticId of semanticClassIds) {
		semanticRoles[semanticId] = { color: "#ffffff" };
	}
	return {
		schemaVersion: "2.0",
		type: "esds-palette",
		id,
		name,
		paletteVersion: "1.0",
		semanticRoles,
	};
}
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";

describe("backup/restore", () => {
	it("updates and persists a validated Palette V2 payload", () => {
		const repo = new MemoryLibraryRepository();
		const created = repo.createPalette({ name: "Editable palette" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const payload = validPalettePayload("updated-payload", "Editable palette");
		const updated = repo.update("palette", created.value.id, created.value.revision, {
			payload,
		});
		expect(updated.ok).toBe(true);
		expect(updated.value?.kind === "palette" ? updated.value.payload : null).toEqual(payload);
		expect(updated.value?.contentHash).toMatch(/^[a-f0-9]{64}$/);
	});

	it("rejects a Background payload when updating a Palette", () => {
		const repo = new MemoryLibraryRepository();
		const created = repo.createPalette({ name: "Typed palette" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = repo.update("palette", created.value.id, created.value.revision, {
			payload: { type: "esds-background" } as never,
		});
		expect(updated).toMatchObject({ ok: false, code: "PALETTE_PAYLOAD_INVALID" });
	});

	it("rejects a tampered package even when the embedded snapshot is intact", () => {
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Trusted" });
		const backup = createBackup(source);
		const tampered = {
			...backup,
			package: {
				...backup.package,
				records: backup.package.records.map((record) =>
					record.kind === "palette" ? { ...record, name: "Tampered" } : record,
				),
			},
		};
		const target = new MemoryLibraryRepository();
		const result = restoreBackup(target, tampered);
		expect(result.ok).toBe(false);
		expect(target.list("palette")).toHaveLength(0);
	});

	it("rejects a snapshot that diverges from its verified package", () => {
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Package copy" });
		const backup = createBackup(source);
		const tampered = {
			...backup,
			snapshot: {
				...backup.snapshot!,
				records: backup.snapshot!.records.map((record) =>
					record.kind === "palette" ? { ...record, name: "Different snapshot" } : record,
				),
			},
		};
		const target = new MemoryLibraryRepository();
		const result = restoreBackup(target, tampered);
		expect(result).toMatchObject({ ok: false, code: "BACKUP_SNAPSHOT_MISMATCH" });
		expect(target.list("palette")).toHaveLength(0);
	});

	it("creates a migration backup that restores the exact pre-migration data through the current schema", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Pre-migration" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const current = source.exportSnapshot();
		const {
			lastUsedAt: _lastUsedAt,
			contentHash: _contentHash,
			importProvenance: _importProvenance,
			...legacyFields
		} = created.value;
		const legacyRecord = { ...legacyFields, schemaVersion: 1 };
		const legacySnapshot = {
			schemaVersion: 1,
			records: [legacyRecord],
			recents: [],
		};
		const backup = createBackupFromSnapshot(legacySnapshot);
		expect(backup).not.toBeNull();
		if (!backup) return;
		const target = new MemoryLibraryRepository();
		const restored = restoreBackup(target, backup);
		expect(restored.ok).toBe(true);
		expect(target.exportSnapshot().schemaVersion).toBe(current.schemaVersion);
		expect(target.list("palette")[0]?.name).toBe("Pre-migration");
	});

	it("round-trips library via backup artifact", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1", payload: validPalettePayload("payload", "P1") });
		repo.setFavorite("palette", repo.list("palette")[0]!.id, true, 1);
		repo.recordRecent({
			recordId: repo.list("palette")[0]!.id,
			kind: "palette",
			eventType: "apply",
		});
		const backup = createBackup(repo);
		const other = new MemoryLibraryRepository();
		const result = restoreBackup(other, backup, "replace");
		expect(result.ok).toBe(true);
		expect(other.list("palette")[0]?.name).toBe("P1");
		expect(other.list("palette")[0]?.favorite).toBe(true);
		expect(other.listRecents("palette").length).toBe(1);
		const restored = other.list("palette")[0];
		expect(restored?.kind === "palette" ? restored.payload : null).toEqual(
			validPalettePayload("payload", "P1"),
		);
	});

	it("round-trips object-version history with a matching backup history integrity digest", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Version one" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = source.update("palette", created.value.id, 1, { name: "Version two" });
		if (!updated.ok) throw new Error("Palette update fixture failed");
		const backup = createBackup(source);
		expect(backup.historyIntegrity).toMatch(/^[a-f0-9]{64}$/);

		const target = new MemoryLibraryRepository();
		const restored = restoreBackup(target, backup);
		expect(restored.ok).toBe(true);
		expect(target.get("palette", created.value.id)?.name).toBe("Version two");
		expect(
			target
				.listObjectVersions("palette", created.value.id)
				.map((version) => version.record.name),
		).toEqual(["Version one"]);
		expect(target.listUndoEntries()).toHaveLength(1);
		expect(target.listRedoEntries()).toHaveLength(0);
	});

	it("rejects tampered object-version history even when the package payload is intact", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Original version" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = source.update("palette", created.value.id, 1, { name: "Current version" });
		if (!updated.ok) throw new Error("Palette update fixture failed");
		const backup = createBackup(source);
		const history = backup.snapshot?.objectVersions ?? [];
		expect(history).toHaveLength(1);
		const tampered = {
			...backup,
			snapshot: {
				...backup.snapshot!,
				objectVersions: history.map((version) => ({
					...version,
					record: { ...version.record, name: "Forged history" },
				})),
			},
		};

		const target = new MemoryLibraryRepository();
		const restored = restoreBackup(target, tampered);
		expect(restored).toMatchObject({ ok: false, code: "BACKUP_HISTORY_INTEGRITY" });
		expect(target.list("palette")).toHaveLength(0);
	});

	it("keeps legacy backups readable but does not restore unhashed history fields", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Legacy backup source" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = source.update("palette", created.value.id, 1, { name: "Legacy current" });
		if (!updated.ok) throw new Error("Palette update fixture failed");
		const backup = createBackup(source);
		const { historyIntegrity: _historyIntegrity, ...legacyBackup } = backup;
		const history = backup.snapshot?.objectVersions ?? [];
		const tamperedLegacy = {
			...legacyBackup,
			snapshot: {
				...backup.snapshot!,
				objectVersions: history.map((version) => ({
					...version,
					record: { ...version.record, name: "Unverified legacy history" },
				})),
			},
		};

		const target = new MemoryLibraryRepository();
		const restored = restoreBackup(target, tamperedLegacy);
		expect(restored.ok).toBe(true);
		expect(target.get("palette", created.value.id)?.name).toBe("Legacy current");
		expect(target.listObjectVersions("palette", created.value.id)).toHaveLength(0);
	});

	it("rejects tampered redo history while preserving the original backup records", () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Before undo" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = source.update("palette", created.value.id, 1, { name: "After undo" });
		if (!updated.ok) throw new Error("Palette update fixture failed");
		const undone = source.undoLast();
		if (!undone.ok) throw new Error("Undo fixture failed");
		const backup = createBackup(source);
		expect(backup.snapshot?.redoEntries).toHaveLength(1);
		const tampered = {
			...backup,
			snapshot: {
				...backup.snapshot!,
				redoEntries: backup.snapshot!.redoEntries?.map((entry) => ({
					...entry,
					description: "Forged redo instruction",
				})),
			},
		};

		const target = new MemoryLibraryRepository();
		const restored = restoreBackup(target, tampered);
		expect(restored).toMatchObject({ ok: false, code: "BACKUP_HISTORY_INTEGRITY" });
		expect(target.list("palette")).toHaveLength(0);
	});
});

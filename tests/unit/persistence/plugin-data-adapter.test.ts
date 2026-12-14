import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { createBackupFromSnapshot } from "../../../src/features/persistence/backup-restore";
import {
	loadLibraryFromPluginData,
	loadNoteAssignmentsFromPluginData,
	saveLibraryToPluginData,
	type PluginDataHost,
} from "../../../src/features/persistence/plugin-data-adapter";

class FakeHost implements PluginDataHost {
	data: unknown = null;
	async loadData(): Promise<unknown> {
		return this.data;
	}
	async saveData(data: unknown): Promise<void> {
		this.data = data;
	}
}

describe("plugin data adapter", () => {
	it("saves and reloads library without user vault notes", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Persisted" });
		const save = await saveLibraryToPluginData(host, repo);
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.ok).toBe(true);
		expect(other.list("palette")[0]?.name).toBe("Persisted");
	});

	it("preserves unrelated plugin data fields when saving the library", async () => {
		const host = new FakeHost();
		host.data = {
			unrelatedSetting: { enabled: true, label: "keep" },
			legacyPluginFlag: "preserve-me",
		};
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Preserved envelope" });
		const save = await saveLibraryToPluginData(host, repo);
		expect(save.ok).toBe(true);
		expect(host.data).toMatchObject({
			unrelatedSetting: { enabled: true, label: "keep" },
			legacyPluginFlag: "preserve-me",
		});
	});

	it("preserves the existing repository when persisted data is corrupt", async () => {
		const host = new FakeHost();
		host.data = {
			schemaVersion: 1,
			records: [{ kind: "palette", id: "broken" }],
			recents: [],
		};
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Existing" });
		const load = await loadLibraryFromPluginData(host, repo);
		expect(load.ok).toBe(false);
		expect(repo.list("palette").map((record) => record.name)).toEqual(["Existing"]);
	});

	it("treats empty plugin data as empty library", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, repo);
		expect(load.ok).toBe(true);
		expect(load.code).toBe("EMPTY");
	});
});

describe("plugin data envelope lastBackup", () => {
	it("round-trips lastBackup with library", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P" });
		repo.createCategory({ name: "C", ownerKind: "palette" });
		const { createBackup } = await import("../../../src/features/persistence/backup-restore");
		const backup = createBackup(repo);
		const save = await saveLibraryToPluginData(host, repo, backup);
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.ok).toBe(true);
		expect(load.lastBackup?.kind).toBe("esds-backup");
		expect(load.lastBackup?.package.records.some((r) => r.kind === "category")).toBe(true);
	});
});

describe("plugin data journal envelope", () => {
	it("persists the complete import intent needed for a later safe resume", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Import source" });
		const { OperationJournal } =
			await import("../../../src/features/persistence/operation-journal");
		const journal = new OperationJournal();
		const snapshot = repo.exportSnapshot();
		const intent = {
			mode: "merge" as const,
			snapshot,
			resolutions: {},
			selectedKeys: ["palette:source-1"],
			categoryDestinations: { "palette:source-1": null },
		};
		journal.start("package.import", "merge; records=1", intent);
		const save = await saveLibraryToPluginData(host, repo, null, journal.list());
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.ok).toBe(true);
		expect(load.journalEntries[0]?.importIntent).toEqual(intent);
	});

	it("persists and reloads journal entries", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "J" });
		const { OperationJournal } =
			await import("../../../src/features/persistence/operation-journal");
		const journal = new OperationJournal();
		const entry = journal.start("editor.save", "x");
		journal.complete(entry.id, "committed");
		const save = await saveLibraryToPluginData(host, repo, null, journal.list());
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.journalEntries.length).toBeGreaterThan(0);
		expect(load.journalEntries[0]?.operation).toBe("editor.save");
	});
});

describe("plugin data recoveryPoint", () => {
	it("round-trips recoveryPoint with library", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Before" });
		const { createBackup } = await import("../../../src/features/persistence/backup-restore");
		const recovery = createBackup(repo);
		const save = await saveLibraryToPluginData(host, repo, null, [], recovery);
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.recoveryPoint?.kind).toBe("esds-backup");
		expect(
			load.recoveryPoint?.package.records[0] &&
				"name" in load.recoveryPoint.package.records[0]
				? (load.recoveryPoint.package.records[0] as { name: string }).name
				: "",
		).toBe("Before");
	});
});

describe("plugin data note-assignment loading", () => {
	it("loads and normalizes legacy per-note assignments through the adapter", async () => {
		const host = new FakeHost();
		host.data = {
			noteAssignments: {
				notes: {
					"folder/note.md": { paletteId: "palette-1", backgroundId: null },
				},
			},
		};

		const result = await loadNoteAssignmentsFromPluginData(host);
		expect(result).toMatchObject({
			ok: true,
			code: "LOADED",
			value: {
				version: 1,
				notes: {
					"folder/note.md": { paletteId: "palette-1", backgroundId: null },
				},
			},
		});
	});

	it("preserves the existing empty-state fallback for absent or unsupported payloads", async () => {
		const host = new FakeHost();
		host.data = { noteAssignments: { version: 99, notes: {} } };

		const result = await loadNoteAssignmentsFromPluginData(host);
		expect(result).toMatchObject({
			ok: true,
			code: "LOADED",
			value: { version: 1, notes: {} },
		});
	});

	it("returns a typed error when note-assignment storage cannot be read", async () => {
		const host: PluginDataHost = {
			loadData: async () => {
				throw new Error("storage unavailable");
			},
			saveData: async () => {},
		};

		const result = await loadNoteAssignmentsFromPluginData(host);
		expect(result).toMatchObject({ ok: false, code: "LOAD_FAILED" });
		if (!result.ok) expect(result.message).toContain("storage unavailable");
	});
});

describe("plugin data generation control", () => {
	it("increments generations and rejects stale sessions without overwriting newer data", async () => {
		const host = new FakeHost();
		const firstRepository = new MemoryLibraryRepository();
		firstRepository.createPalette({ name: "First generation" });
		const first = await saveLibraryToPluginData(
			host,
			firstRepository,
			null,
			[],
			null,
			null,
			undefined,
			0,
		);
		expect(first).toMatchObject({ ok: true, generation: 1 });

		const staleRepository = new MemoryLibraryRepository();
		staleRepository.createPalette({ name: "Stale overwrite" });
		const stale = await saveLibraryToPluginData(
			host,
			staleRepository,
			null,
			[],
			null,
			null,
			undefined,
			0,
		);
		expect(stale).toMatchObject({ ok: false, code: "GENERATION_CONFLICT" });

		const reloaded = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(host, reloaded);
		expect(loaded).toMatchObject({ ok: true, generation: 1 });
		expect(reloaded.list("palette").map((record) => record.name)).toEqual(["First generation"]);
	});

	it("serializes writes from separate sessions sharing one host", async () => {
		let stored: unknown = null;
		let active = 0;
		let maximumActive = 0;
		const host: PluginDataHost = {
			loadData: async () => stored,
			saveData: async (data) => {
				active += 1;
				maximumActive = Math.max(maximumActive, active);
				await new Promise((resolve) => setTimeout(resolve, 0));
				stored = data;
				active -= 1;
			},
		};
		const first = new MemoryLibraryRepository();
		first.createPalette({ name: "A" });
		const second = new MemoryLibraryRepository();
		second.createBackground({ name: "B" });
		const results = await Promise.all([
			saveLibraryToPluginData(host, first),
			saveLibraryToPluginData(host, second),
		]);
		expect(results.every((result) => result.ok)).toBe(true);
		expect(maximumActive).toBe(1);
		const loaded = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(loaded.generation).toBe(2);
	});

	it("fails closed when stored backup metadata is malformed", async () => {
		const host = new FakeHost();
		const source = new MemoryLibraryRepository();
		host.data = {
			schemaVersion: 2,
			library: source.exportSnapshot(),
			lastBackup: { kind: "not-a-backup" },
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
		const loaded = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(loaded).toMatchObject({ ok: false, code: "BACKUP_SHAPE" });
		const saved = await saveLibraryToPluginData(host, source);
		expect(saved).toMatchObject({ ok: false, code: "BACKUP_SHAPE" });
	});

	it("rejects a future envelope version without loading or overwriting it", async () => {
		const host = new FakeHost();
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Future schema" });
		host.data = {
			schemaVersion: 99,
			library: source.exportSnapshot(),
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
		const loaded = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(loaded).toMatchObject({ ok: false, code: "ENVELOPE_VERSION" });
		const saved = await saveLibraryToPluginData(host, new MemoryLibraryRepository());
		expect(saved).toMatchObject({ ok: false, code: "ENVELOPE_VERSION" });
	});

	it("rejects a generation whose checksum no longer matches its envelope", async () => {
		const host = new FakeHost();
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Checksum source" });
		const saved = await saveLibraryToPluginData(host, source);
		expect(saved.ok).toBe(true);
		const data = host.data as Record<string, unknown>;
		data.library = { ...(data.library as Record<string, unknown>), records: [] };
		const loaded = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(loaded).toMatchObject({ ok: false, code: "GENERATION_INVALID" });
	});
});

describe("plugin data adapter safety checks", () => {
	it("fails closed when the stored journal contains malformed entries", async () => {
		const host = new FakeHost();
		const source = new MemoryLibraryRepository();
		host.data = {
			schemaVersion: 1,
			library: source.exportSnapshot(),
			lastBackup: null,
			recoveryPoint: null,
			journalEntries: [null],
		};
		const target = new MemoryLibraryRepository();
		target.createPalette({ name: "Untouched" });
		const result = await loadLibraryFromPluginData(host, target);
		expect(result).toMatchObject({ ok: false, code: "JOURNAL_SHAPE" });
		expect(target.list("palette").map((record) => record.name)).toEqual(["Untouched"]);
	});

	it("reports an unknown outcome when save resolves but readback does not match", async () => {
		const host: PluginDataHost = {
			loadData: async () => null,
			saveData: async () => {},
		};
		const result = await saveLibraryToPluginData(host, new MemoryLibraryRepository());
		expect(result).toMatchObject({ ok: false, code: "OUTCOME_UNKNOWN" });
	});

	it("returns a typed load error instead of throwing when the host read fails", async () => {
		const host: PluginDataHost = {
			loadData: async () => {
				throw new Error("storage unavailable");
			},
			saveData: async () => {},
		};
		const result = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(result).toMatchObject({ ok: false, code: "LOAD_FAILED" });
		expect(result.message).toContain("storage unavailable");
	});

	it("returns a typed save error instead of throwing when the host write fails", async () => {
		const host: PluginDataHost = {
			loadData: async () => null,
			saveData: async () => {
				throw new Error("disk full");
			},
		};
		const result = await saveLibraryToPluginData(host, new MemoryLibraryRepository());
		expect(result).toMatchObject({ ok: false, code: "SAVE_FAILED" });
		expect(result.message).toContain("disk full");
	});
});

describe("pre-migration backup persistence", () => {
	it("stores the original snapshot and clears the backup only after the migrated snapshot is saved", async () => {
		const source = new MemoryLibraryRepository();
		const created = source.createPalette({ name: "Legacy palette" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const {
			lastUsedAt: _lastUsedAt,
			contentHash: _contentHash,
			importProvenance: _importProvenance,
			...legacyFields
		} = created.value;
		const legacySnapshot = {
			schemaVersion: 1,
			records: [{ ...legacyFields, schemaVersion: 1 }],
			recents: [],
		};
		const backup = createBackupFromSnapshot(legacySnapshot);
		expect(backup).not.toBeNull();
		if (!backup) return;

		const migratedRepository = new MemoryLibraryRepository();
		const host = new FakeHost();
		const prepared = await saveLibraryToPluginData(
			host,
			migratedRepository,
			null,
			[],
			null,
			backup,
			legacySnapshot,
		);
		expect(prepared.ok).toBe(true);

		const loadedRepository = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(host, loadedRepository);
		expect(loaded.ok).toBe(true);
		expect(loaded.appliedMigrations).toHaveLength(1);
		expect(loaded.preMigrationSnapshot?.schemaVersion).toBe(1);
		expect(loaded.migrationBackup?.kind).toBe("esds-backup");

		const committed = await saveLibraryToPluginData(
			host,
			loadedRepository,
			null,
			[],
			null,
			null,
		);
		expect(committed.ok).toBe(true);
		const finalRepository = new MemoryLibraryRepository();
		const finalLoad = await loadLibraryFromPluginData(host, finalRepository);
		expect(finalLoad.ok).toBe(true);
		expect(finalLoad.appliedMigrations).toHaveLength(0);
		expect(finalLoad.migrationBackup).toBeNull();
	});
});

import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	loadLibraryFromPluginData,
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
			loadData: async () => { throw new Error("storage unavailable"); },
			saveData: async () => {},
		};
		const result = await loadLibraryFromPluginData(host, new MemoryLibraryRepository());
		expect(result).toMatchObject({ ok: false, code: "LOAD_FAILED" });
		expect(result.message).toContain("storage unavailable");
	});
});

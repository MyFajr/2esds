import { describe, expect, it } from "vitest";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { createBackup } from "../../src/features/persistence/backup-restore";
import { recoverInterruptedImport } from "../../src/features/persistence/startup-recovery";
import type { ImportOperationIntent } from "../../src/features/persistence/operation-journal";
import type { LibraryRecord } from "../../src/features/persistence/types";
import { LibrarySession } from "../../src/features/persistence/library-session";
import {
	loadLibraryFromPluginData,
	saveLibraryToPluginData,
	type PluginDataHost,
} from "../../src/features/persistence/plugin-data-adapter";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import { integrityHash } from "../../src/features/persistence/package-format";
import { createUiRuntime } from "../helpers/ui-harness";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

const QUERY = { queryText: "", queryRevision: 0, categoryId: null };

function createFirstPalette(library: MemoryLibraryRepository, name: string) {
	const created = library.createPalette({ name });
	if (!created.ok || !created.value) throw new Error(`Palette fixture failed: ${name}`);
	return created.value;
}

function revisionOf(record: LibraryRecord): number {
	if (!("revision" in record)) throw new Error("Record fixture is missing a revision");
	return record.revision;
}

function tagsOf(library: MemoryLibraryRepository, id: string): string[] {
	const record = library.get("palette", id);
	if (!record || !("tags" in record) || !record.tags) return [];
	return [...record.tags];
}

function namesOf(library: MemoryLibraryRepository): string[] {
	return library.list("palette").map((record) => ("name" in record ? record.name : ""));
}

describe("Stage 7 persistence round trip (independent durable readback)", () => {
	it("restores records, history, versions, undo entries and journal into a fresh session", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const journal = new OperationJournal();
		const session = new LibrarySession(library, catalogs, host, journal);

		const record = createFirstPalette(library, "Round trip");
		const renamed = library.update("palette", record.id, revisionOf(record), {
			name: "Round trip v2",
		});
		if (!renamed.ok || !renamed.value) throw new Error("update fixture failed");
		const tagged = library.updateTags(
			"palette",
			record.id,
			["durable"],
			revisionOf(renamed.value),
		);
		if (!tagged.ok || !tagged.value) throw new Error("updateTags fixture failed");
		const category = library.createCategory({ name: "Trip", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("category fixture failed");
		const moved = library.moveToCategory(
			"palette",
			record.id,
			category.value.id,
			revisionOf(tagged.value),
		);
		if (!moved.ok) throw new Error("moveToCategory fixture failed");
		const doomed = createFirstPalette(library, "Doomed");
		const trashed = library.trash("palette", doomed.id, revisionOf(doomed));
		if (!trashed.ok) throw new Error("trash fixture failed");
		library.appendActivity({
			operationId: null,
			operation: "manual-check",
			result: "success",
			recordKind: "palette",
			recordId: record.id,
			displayName: "Round trip v2",
			description: "Task 29 Batch 5 durable probe",
			beforeHash: null,
			afterHash: null,
			reversible: false,
			undoRef: null,
			source: "system",
		});
		journal.start("import", "Task 29 Batch 5 journal probe");

		const persisted = await session.persist();
		expect(persisted).toMatchObject({
			ok: true,
			code: "SAVED",
			message: "Library generation saved and verified by readback",
			generation: 1,
		});

		const normalized = new MemoryLibraryRepository();
		const seeded = normalized.importSnapshot(library.exportSnapshot(), "replace");
		if (!seeded.ok) throw new Error("Normalization fixture failed");

		const restoredRepo = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, restoredRepo);
		expect(load.ok).toBe(true);
		expect(load.generation).toBe(1);
		expect(restoredRepo.exportSnapshot()).toEqual(normalized.exportSnapshot());
		expect(JSON.stringify(load.journalEntries)).toBe(JSON.stringify(journal.list()));

		const restoredSession = new LibrarySession(
			restoredRepo,
			new MemoryCatalogRepository([]),
			host,
			undefined,
			load.generation,
		);
		const restoredUndo = restoredRepo.listUndoEntries();
		expect(restoredUndo.length).toBeGreaterThan(0);
		const undone = restoredRepo.undoLast();
		expect(undone.ok).toBe(true);
		const repersisted = await restoredSession.persist();
		expect(repersisted).toMatchObject({ ok: true, code: "SAVED", generation: 2 });
	});
});

describe("Stage 7 dispatcher fail-closed semantics", () => {
	it("rolls back and persists the pre-action snapshot when a persistent write fails transiently", async () => {
		const stored: { data: unknown } = { data: null };
		let saveCalls = 0;
		const ui = createUiRuntime({
			host: {
				loadData: async () => stored.data,
				saveData: async (data) => {
					saveCalls += 1;
					if (saveCalls === 1) throw new Error("quota exceeded");
					stored.data = data;
				},
			},
		});
		const record = createFirstPalette(ui.library, "Transient");
		ui.selection.toggle({ libraryKind: "palette", id: record.id }, QUERY);
		const snapshotBefore = ui.library.exportSnapshot();

		const result = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "risky" },
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toBe(
			"Storage write failed: quota exceeded. The pre-action snapshot was restored and persisted.",
		);
		expect(ui.library.exportSnapshot()).toEqual(snapshotBefore);
		expect(tagsOf(ui.library, record.id)).toEqual([]);
		expect(ui.session.isHealthy).toBe(true);

		const retry = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "risky" },
		});
		expect(retry.tone).toBe("success");
		expect(retry.message).toBe("Tags add bulk: 1 updated");
		expect(tagsOf(ui.library, record.id)).toEqual(["risky"]);
		expect(saveCalls).toBe(3);
		expect(JSON.stringify(stored.data)).toContain("risky");
	});

	it("marks the session unhealthy when write and authoritative readback both fail", async () => {
		const stored: { data: unknown } = { data: null };
		let failSave = false;
		let failLoad = false;
		const ui = createUiRuntime({
			host: {
				loadData: async () => {
					if (failLoad) throw new Error("storage read offline");
					return stored.data;
				},
				saveData: async (data) => {
					if (failSave) throw new Error("disk offline");
					stored.data = data;
				},
			},
		});
		const record = createFirstPalette(ui.library, "Fragile");
		expect((await ui.session.persist()).ok).toBe(true);
		failSave = true;
		failLoad = true;
		ui.selection.toggle({ libraryKind: "palette", id: record.id }, QUERY);
		const snapshotBefore = ui.library.exportSnapshot();

		const result = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "lost" },
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toBe(
			"Storage write was not accepted: storage read offline. Authoritative readback failed; persistent actions remain blocked until reload.",
		);
		expect(ui.session.isHealthy).toBe(false);
		expect(ui.session.healthFailureReason).toContain("storage read offline");
		expect(ui.library.exportSnapshot()).toEqual(snapshotBefore);

		const blocked = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "blocked" },
		});
		expect(blocked.tone).toBe("warning");
		expect(blocked.message).toContain(
			"Persistent storage is unsafe; reload the plugin before editing.",
		);
		expect(blocked.message).toContain("storage read offline");
		expect(ui.library.exportSnapshot()).toEqual(snapshotBefore);
	});

	it("fails closed with rollback when another session advanced the stored generation", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const foreign = new MemoryLibraryRepository();
		createFirstPalette(foreign, "Foreign session");
		const seeded = await saveLibraryToPluginData(host, foreign);
		expect(seeded).toMatchObject({ ok: true, code: "SAVED", generation: 1 });

		const ui = createUiRuntime({ host });
		const record = createFirstPalette(ui.library, "Unlucky");
		ui.selection.toggle({ libraryKind: "palette", id: record.id }, QUERY);

		const result = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "conflict" },
		});

		expect(result.tone).toBe("warning");
		expect(result.message).toBe(
			"Storage write was not accepted: A newer external generation was loaded; the attempted mutation was not replayed. Authoritative storage was reloaded; review the current state before retrying.",
		);
		expect(ui.session.isHealthy).toBe(true);
		expect(namesOf(ui.library)).toEqual(["Foreign session"]);

		const readBack = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, readBack);
		expect(load.ok).toBe(true);
		expect(namesOf(readBack)).toEqual(["Foreign session"]);
	});
});

describe("Stage 7 adapter fault injection", () => {
	it("rejects a save when the stored generation moved on concurrently", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const libraryA = new MemoryLibraryRepository();
		const sessionA = new LibrarySession(libraryA, new MemoryCatalogRepository([]), host);
		createFirstPalette(libraryA, "Session A");
		const first = await sessionA.persist();
		expect(first).toMatchObject({ ok: true, code: "SAVED" });

		const libraryB = new MemoryLibraryRepository();
		createFirstPalette(libraryB, "External writer");
		const external = await saveLibraryToPluginData(host, libraryB);
		expect(external).toMatchObject({ ok: true, code: "SAVED" });

		createFirstPalette(libraryA, "Session A later");
		const conflict = await sessionA.persist();
		expect(conflict).toMatchObject({ ok: false, code: "GENERATION_CONFLICT" });
		expect(conflict.message).toBe(
			"A newer external generation was loaded; the attempted mutation was not replayed",
		);

		const restored = new MemoryLibraryRepository();
		await loadLibraryFromPluginData(host, restored);
		expect(namesOf(restored)).toEqual(["External writer"]);
	});

	it("refuses to load or overwrite an envelope whose integrity hash no longer matches", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const library = new MemoryLibraryRepository();
		createFirstPalette(library, "Intact");
		const save = await saveLibraryToPluginData(host, library);
		expect(save.ok).toBe(true);
		const envelope = stored.data as Record<string, unknown>;
		envelope.generationHash = "tampered-hash";

		const restoredRepo = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, restoredRepo);
		expect(load.ok).toBe(false);
		expect(load.code).toBe("GENERATION_INVALID");
		expect(restoredRepo.list("palette")).toHaveLength(0);

		const session = new LibrarySession(library, new MemoryCatalogRepository([]), host);
		const repersist = await session.persist();
		expect(repersist).toMatchObject({ ok: false, code: "GENERATION_INVALID" });
		expect(JSON.stringify(stored.data)).toContain("tampered-hash");
	});

	it("refuses to load an envelope with an unsupported schema version", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const library = new MemoryLibraryRepository();
		createFirstPalette(library, "Versioned");
		const save = await saveLibraryToPluginData(host, library);
		expect(save.ok).toBe(true);
		const envelope = stored.data as Record<string, unknown>;
		envelope.schemaVersion = 99;

		const restoredRepo = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, restoredRepo);
		expect(load.ok).toBe(false);
		expect(load.code).toBe("ENVELOPE_VERSION");
		expect(restoredRepo.list("palette")).toHaveLength(0);
		expect(JSON.stringify(stored.data)).toContain("Versioned");
	});

	it("reports OUTCOME_UNKNOWN when the post-save readback fails", async () => {
		const stored: { data: unknown } = { data: null };
		let loadCalls = 0;
		const host: PluginDataHost = {
			loadData: async () => {
				loadCalls += 1;
				if (loadCalls >= 2) throw new Error("readback boom");
				return stored.data;
			},
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const library = new MemoryLibraryRepository();
		const session = new LibrarySession(library, new MemoryCatalogRepository([]), host);
		createFirstPalette(library, "Interrupted");
		const result = await session.persist();
		expect(result).toMatchObject({
			ok: false,
			code: "OUTCOME_UNKNOWN",
			message: "Save completed but readback failed: readback boom",
		});
		expect(stored.data).not.toBeNull();
	});

	it("reports OUTCOME_UNKNOWN when the committed generation fails readback verification", async () => {
		const foreign = new MemoryLibraryRepository();
		createFirstPalette(foreign, "Foreign");
		let foreignData: unknown = null;
		const foreignHost: PluginDataHost = {
			loadData: async () => foreignData,
			saveData: async (data) => {
				foreignData = data;
			},
		};
		const foreignSave = await saveLibraryToPluginData(foreignHost, foreign);
		if (!foreignSave.ok || !foreignData) throw new Error("foreign fixture failed");
		const clone = JSON.parse(JSON.stringify(foreignData)) as Record<string, unknown>;
		clone.generation = 0;
		const { generationHash: _storedHash, ...generationBody } = clone;
		clone.generationHash = integrityHash(JSON.stringify(generationBody));

		let accepted: unknown = null;
		const host: PluginDataHost = {
			loadData: async () => clone,
			saveData: async (data) => {
				accepted = data;
			},
		};
		const library = new MemoryLibraryRepository();
		const session = new LibrarySession(library, new MemoryCatalogRepository([]), host);
		createFirstPalette(library, "Mine");
		const result = await session.persist();
		expect(result).toMatchObject({
			ok: false,
			code: "OUTCOME_UNKNOWN",
			message:
				"Save returned, but the committed generation did not pass readback verification",
		});
		expect(accepted).not.toBeNull();
	});
});

describe("Stage 7 success reporting order", () => {
	it("reports success only after the durable write and its readback completed", async () => {
		const stored: { data: unknown } = { data: null };
		const events: string[] = [];
		const ui = createUiRuntime({
			host: {
				loadData: async () => {
					events.push("loadData");
					return stored.data;
				},
				saveData: async (data) => {
					events.push("saveData");
					stored.data = data;
				},
			},
		});
		const record = createFirstPalette(ui.library, "Ordered");
		ui.selection.toggle({ libraryKind: "palette", id: record.id }, QUERY);

		const result = await ui.dispatcher
			.dispatch("action.selection.tags.add", {
				...STAGE7_CONTEXT,
				input: { tag: "durable" },
			})
			.then((feedback) => {
				events.push("resolved");
				return feedback;
			});

		expect(result.tone).toBe("success");
		expect(result.message).toBe("Tags add bulk: 1 updated");
		expect(events).toEqual(["loadData", "saveData", "loadData", "resolved"]);
		expect(JSON.stringify(stored.data)).toContain("durable");
	});
});


describe("Stage 7 interrupted import restart round-trip", () => {
	it("loads the persisted recovery point and journal, rolls back, and exposes explicit resume intent", async () => {
		const stored: { data: unknown } = { data: null };
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				stored.data = data;
			},
		};
		const live = new MemoryLibraryRepository();
		createFirstPalette(live, "Durable before import");
		const journal = new OperationJournal();
		const liveSession = new LibrarySession(
			live,
			new MemoryCatalogRepository([]),
			host,
			journal,
		);
		const intent: ImportOperationIntent = {
			mode: "merge",
			snapshot: live.exportSnapshot(),
			resolutions: {},
			selectedKeys: ["palette:resume-after-restart"],
			categoryDestinations: {},
		};
		liveSession.setRecoveryPoint(createBackup(live));
		const started = journal.start("package.import", "restart round-trip", intent);
		expect((await liveSession.persist()).ok).toBe(true);

		createFirstPalette(live, "Partially imported before crash");
		journal.updateProgress(started.id, {
			total: 2,
			completed: 1,
			failed: 0,
			skipped: 0,
			lastRecordKey: "palette:partial",
		});
		expect((await liveSession.persist()).ok).toBe(true);

		const reloaded = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(host, reloaded);
		expect(loaded.ok).toBe(true);
		expect(loaded.generation).toBe(2);
		expect(namesOf(reloaded).sort()).toEqual([
			"Durable before import",
			"Partially imported before crash",
		]);

		const restartedJournal = new OperationJournal();
		restartedJournal.hydrate(loaded.journalEntries);
		expect(restartedJournal.incomplete()).toHaveLength(1);
		const recovery = recoverInterruptedImport(reloaded, restartedJournal, loaded.recoveryPoint);
		expect(recovery.status).toBe("recovered");
		if (recovery.status !== "recovered") throw new Error("Interrupted import did not recover");
		expect(recovery.importIntent).toEqual(intent);
		expect(namesOf(reloaded)).toEqual(["Durable before import"]);

		const recoveredSession = new LibrarySession(
			reloaded,
			new MemoryCatalogRepository([]),
			host,
			restartedJournal,
			loaded.generation,
		);
		recoveredSession.hydrateEnvelopeState({
			lastBackup: loaded.lastBackup,
			recoveryPoint: null,
			migrationBackup: loaded.migrationBackup,
		});
		expect(await recoveredSession.persist()).toMatchObject({
			ok: true,
			code: "SAVED",
			generation: 3,
		});

		const finalRepo = new MemoryLibraryRepository();
		const finalLoad = await loadLibraryFromPluginData(host, finalRepo);
		expect(finalLoad.ok).toBe(true);
		expect(namesOf(finalRepo)).toEqual(["Durable before import"]);
		expect(finalLoad.recoveryPoint).toBeNull();
		const finalJournal = new OperationJournal();
		finalJournal.hydrate(finalLoad.journalEntries);
		expect(finalJournal.incomplete()).toHaveLength(0);
		expect(finalJournal.latestResumableImport()?.importIntent).toEqual(intent);
	});
});

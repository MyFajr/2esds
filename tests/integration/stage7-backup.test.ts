import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { createBackup } from "../../src/features/persistence/backup-restore";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import { SelectionModel } from "../../src/features/selection/selection-model";

class BackupPluginDataHost {
	data: unknown = null;
	saves: unknown[] = [];
	failSave = false;
	failOnSaveNumber: number | null = null;

	async loadData(): Promise<unknown> {
		return this.data;
	}

	async saveData(data: unknown): Promise<void> {
		const nextSaveNumber = this.saves.length + 1;
		if (this.failSave || this.failOnSaveNumber === nextSaveNumber) {
			this.failOnSaveNumber = null;
			throw new Error("storage unavailable");
		}
		this.data = data;
		this.saves.push(data);
	}
}

const ctx = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
	input: { confirmed: true, strategy: "replace" },
};

function setup(host: BackupPluginDataHost) {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository([]);
	const journal = new OperationJournal();
	const session = new LibrarySession(library, catalogs, host, journal);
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
	);
	return { dispatcher, library, session };
}

describe("Stage 7 backup actions", () => {
	it("creates and restores a session backup with verified object-version history", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		const createdPalette = library.createPalette({ name: "Keep v1" });
		if (!createdPalette.ok || !createdPalette.value) throw new Error("Palette fixture failed");
		const updatedPalette = library.update("palette", createdPalette.value.id, 1, {
			name: "Keep",
		});
		expect(updatedPalette.ok).toBe(true);
		const created = await dispatcher.dispatch("action.backup.create", ctx);
		expect(created.tone).toBe("success");
		expect(session.getLastBackup()?.historyIntegrity).toMatch(/^[a-f0-9]{64}$/);
		library.createPalette({ name: "Later" });
		expect(library.list("palette")).toHaveLength(2);
		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(restored.tone).toBe("success");
		expect(library.list("palette")).toHaveLength(1);
		expect(library.list("palette")[0]?.name).toBe("Keep");
		expect(
			library
				.listObjectVersions("palette", createdPalette.value.id)
				.map((version) => version.record.name),
		).toEqual(["Keep v1"]);
	});

	it("previews restore changes without mutating the library", async () => {
		const { dispatcher, library } = setup(new BackupPluginDataHost());
		library.createPalette({ name: "Original" });
		await dispatcher.dispatch("action.backup.create", ctx);
		library.createPalette({ name: "Extra" });
		const preview = await dispatcher.dispatch("action.backup.restore.inspect", ctx);
		expect(preview.tone).toBe("success");
		expect(preview.message).toContain("1 remove");
		expect(preview.message).toContain("1 unchanged");
		expect(library.list("palette")).toHaveLength(2);
	});

	it("persists the pre-restore generation before replacing it", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		library.createPalette({ name: "Original" });
		await dispatcher.dispatch("action.backup.create", ctx);
		library.createPalette({ name: "Extra" });
		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(restored.tone).toBe("success");
		expect(session.getRecoveryPoint()).not.toBeNull();
		expect(
			host.saves.some((data) => {
				if (!data || typeof data !== "object") return false;
				const envelope = data as {
					library?: { records?: { name?: string }[] };
					recoveryPoint?: { package?: { records?: { name?: string }[] } };
				};
				return (
					envelope.library?.records?.some((record) => record.name === "Extra") &&
					envelope.recoveryPoint?.package?.records?.some(
						(record) => record.name === "Extra",
					)
				);
			}),
		).toBe(true);
		expect(library.list("palette").map((record) => record.name)).toEqual(["Original"]);
	});

	it("can restore from recoveryPoint after lastBackup is cleared", async () => {
		const { dispatcher, library, session } = setup(new BackupPluginDataHost());
		library.createPalette({ name: "A" });
		await dispatcher.dispatch("action.backup.create", ctx);
		library.createPalette({ name: "B" });
		await dispatcher.dispatch("action.backup.restore.commit", ctx);
		session.setLastBackup(null);
		library.createPalette({ name: "C" });
		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(restored.tone).toBe("success");
		const names = library
			.list("palette")
			.map((item) => item.name)
			.sort();
		expect(names).toContain("A");
		expect(names).toContain("B");
		expect(names).not.toContain("C");
	});

	it("does not restore when pre-restore recovery cannot be persisted", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		library.createPalette({ name: "Original" });
		await dispatcher.dispatch("action.backup.create", ctx);
		library.createPalette({ name: "Extra" });
		expect((await session.persist()).ok).toBe(true);
		host.failSave = true;
		const result = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(result.tone).toBe("warning");
		expect(result.message).toContain("storage unavailable");
		expect(
			library
				.list("palette")
				.map((record) => record.name)
				.sort(),
		).toEqual(["Extra", "Original"]);
	});

	it("does not delete a stored backup when no creation job is active", async () => {
		const { dispatcher, session } = setup(new BackupPluginDataHost());
		await dispatcher.dispatch("action.backup.create", ctx);
		const backup = session.getLastBackup();
		const result = await dispatcher.dispatch("action.backup.cancel", ctx);
		expect(result.tone).toBe("warning");
		expect(session.getLastBackup()).toBe(backup);
	});

	it("refuses a tampered backup history through the registered restore action without changing live data", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		const created = library.createPalette({ name: "Original version" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const updated = library.update("palette", created.value.id, 1, {
			name: "Current version",
		});
		if (!updated.ok) throw new Error("Palette update fixture failed");
		const backup = createBackup(library);
		const history = backup.snapshot?.objectVersions ?? [];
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
		session.setLastBackup(tampered);
		expect((await session.persist()).ok).toBe(true);
		library.createPalette({ name: "Keep live data" });
		expect((await session.persist()).ok).toBe(true);
		const before = library.exportSnapshot();

		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);
		expect(restored.tone).toBe("warning");
		expect(restored.message).toContain("history failed its SHA-256 integrity check");
		expect(library.exportSnapshot()).toEqual(before);
		expect(session.getRecoveryPoint()).not.toBeNull();

		const reload = await session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(
			library
				.list("palette")
				.map((record) => record.name)
				.sort(),
		).toEqual(["Current version", "Keep live data"]);
		expect(library.listObjectVersions("palette", created.value.id)).toHaveLength(1);
	});

	it("reports backup creation as failed when the persistence host cannot save it", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		library.createPalette({ name: "Unsaved backup source" });
		expect((await session.persist()).ok).toBe(true);
		host.failSave = true;

		const result = await dispatcher.dispatch("action.backup.create", ctx);

		expect(result.tone).toBe("warning");
		expect(result.message).toContain("storage unavailable");
		expect(session.getLastBackup()).toBeNull();
		expect(library.list("palette").map((record) => record.name)).toEqual([
			"Unsaved backup source",
		]);
	});

	it("blocks duplicate backup restore and competing backup actions while recovery persistence is pending", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		library.createPalette({ name: "Backup baseline" });
		expect((await dispatcher.dispatch("action.backup.create", ctx)).tone).toBe("success");
		library.createPalette({ name: "Before restore" });
		expect((await session.persist()).ok).toBe(true);

		let enterSave!: () => void;
		let releaseSave!: () => void;
		const entered = new Promise<void>((resolve) => {
			enterSave = resolve;
		});
		const gate = new Promise<void>((resolve) => {
			releaseSave = resolve;
		});
		const originalSave = host.saveData.bind(host);
		let holdNextSave = true;
		host.saveData = async (data: unknown): Promise<void> => {
			if (holdNextSave) {
				holdNextSave = false;
				enterSave();
				await gate;
			}
			await originalSave(data);
		};

		const firstRestore = dispatcher.dispatch("action.backup.restore.commit", ctx);
		await entered;

		const duplicatePromise = dispatcher.dispatch("action.backup.restore.commit", ctx);
		const inspectPromise = dispatcher.dispatch("action.backup.restore.inspect", ctx);
		const createPromise = dispatcher.dispatch("action.backup.create", ctx);
		const cancelPromise = dispatcher.dispatch("action.backup.cancel", ctx);

		releaseSave();
		const [restored, duplicate, inspect, create, cancel] = await Promise.all([
			firstRestore,
			duplicatePromise,
			inspectPromise,
			createPromise,
			cancelPromise,
		]);
		expect(restored.tone).toBe("success");
		expect(duplicate.tone).toBe("warning");
		expect(duplicate.message).toContain("already in progress");
		expect(inspect.tone).toBe("warning");
		expect(inspect.message).toContain("restore is in progress");
		expect(create.tone).toBe("warning");
		expect(cancel.tone).toBe("warning");
		expect(library.list("palette").map((record) => record.name)).toEqual(["Backup baseline"]);
		expect(session.isHealthy).toBe(true);
	});

	it("rolls back a restored backup when the commit marker cannot be persisted", async () => {
		const host = new BackupPluginDataHost();
		const { dispatcher, library, session } = setup(host);
		library.createPalette({ name: "Original" });
		const created = await dispatcher.dispatch("action.backup.create", ctx);
		expect(created.tone).toBe("success");
		library.createPalette({ name: "Extra" });
		expect((await session.persist()).ok).toBe(true);
		const namesBeforeRestore = library
			.list("palette")
			.map((record) => record.name)
			.sort();
		host.failOnSaveNumber = host.saves.length + 3;

		const restored = await dispatcher.dispatch("action.backup.restore.commit", ctx);

		expect(restored.tone).toBe("warning");
		expect(restored.message).toContain(
			"Restore was rolled back to the pre-restore snapshot because its commit marker could not be verified",
		);
		expect(
			library
				.list("palette")
				.map((record) => record.name)
				.sort(),
		).toEqual(namesBeforeRestore);
		expect(session.getRecoveryPoint()).toBeNull();
		const reload = await session.reloadFromHost();
		expect(reload.ok).toBe(true);
		expect(
			library
				.list("palette")
				.map((record) => record.name)
				.sort(),
		).toEqual(namesBeforeRestore);
	});
});

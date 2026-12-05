import { describe, expect, it } from "vitest";
import { createBackup } from "../../../src/features/persistence/backup-restore";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { OperationJournal } from "../../../src/features/persistence/operation-journal";
import { recoverInterruptedImport } from "../../../src/features/persistence/startup-recovery";
import type { ImportOperationIntent } from "../../../src/features/persistence/operation-journal";

describe("interrupted import startup recovery", () => {
	it("restores the pre-import snapshot and finalizes the journal entry", () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Before import" });
		const recoveryPoint = createBackup(library);
		library.createPalette({ name: "Partially imported" });

		const journal = new OperationJournal();
		const operation = journal.start("package.import", "package-1");
		journal.updateProgress(operation.id, {
			total: 3,
			completed: 1,
			failed: 0,
			skipped: 0,
			lastRecordKey: "palette:partial",
		});

		const result = recoverInterruptedImport(library, journal, recoveryPoint);

		expect(result.status).toBe("recovered");
		expect(library.list("palette").map((record) => record.name)).toEqual(["Before import"]);
		expect(journal.incomplete()).toHaveLength(0);
		expect(journal.list()[0]?.phase).toBe("rolled_back");
		expect(journal.list()[0]?.progress?.completed).toBe(1);
	});

	it("returns the saved import intent after rolling back so the owner can explicitly resume", () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Before import" });
		const snapshot = library.exportSnapshot();
		const intent: ImportOperationIntent = {
			mode: "merge",
			snapshot,
			resolutions: {},
			selectedKeys: [],
			categoryDestinations: {},
		};
		const recoveryPoint = createBackup(library);
		library.createPalette({ name: "Partial import" });
		const journal = new OperationJournal();
		journal.start("package.import", "package-1", intent);

		const result = recoverInterruptedImport(library, journal, recoveryPoint);

		expect(result.status).toBe("recovered");
		if (result.status === "recovered") {
			expect(result.importIntent).toEqual(intent);
		}
		expect(library.list("palette").map((record) => record.name)).toEqual(["Before import"]);
		const reloadedJournal = new OperationJournal();
		reloadedJournal.hydrate(journal.list());
		expect(reloadedJournal.latestResumableImport()?.importIntent).toEqual(intent);
	});

	it("rolls back an interrupted backup restore to the durable pre-restore snapshot", () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Before restore" });
		const recoveryPoint = createBackup(library);
		library.createPalette({ name: "Partially restored" });
		const journal = new OperationJournal();
		const operation = journal.start("backup.restore", "backup-1");

		const result = recoverInterruptedImport(library, journal, recoveryPoint);

		expect(result).toMatchObject({
			status: "recovered",
			operation: "backup.restore",
			code: "RESTORE_ROLLED_BACK",
		});
		expect(library.list("palette").map((record) => record.name)).toEqual(["Before restore"]);
		expect(journal.incomplete()).toHaveLength(0);
		expect(journal.list().find((entry) => entry.id === operation.id)?.phase).toBe(
			"rolled_back",
		);
	});

	it("does nothing when no import is incomplete", () => {
		const library = new MemoryLibraryRepository();
		const journal = new OperationJournal();
		const operation = journal.start("package.import", "package-1");
		journal.complete(operation.id, "committed");

		expect(recoverInterruptedImport(library, journal, null)).toEqual({
			status: "not-needed",
		});
		expect(journal.list()[0]?.phase).toBe("committed");
	});

	it("blocks rather than mutating the library when the recovery point is missing", () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "Keep current data" });
		const journal = new OperationJournal();
		journal.start("package.import", "package-1");

		const result = recoverInterruptedImport(library, journal, null);

		expect(result).toMatchObject({ status: "blocked", code: "RECOVERY_POINT_MISSING" });
		expect(library.list("palette").map((record) => record.name)).toEqual(["Keep current data"]);
		expect(journal.incomplete()).toHaveLength(1);
	});

	it("blocks when multiple imports are incomplete because one recovery point is ambiguous", () => {
		const library = new MemoryLibraryRepository();
		const journal = new OperationJournal();
		journal.start("package.import", "package-1");
		journal.start("package.import", "package-2");

		const result = recoverInterruptedImport(library, journal, null);

		expect(result).toMatchObject({ status: "blocked", code: "MULTIPLE_INTERRUPTED_IMPORTS" });
		expect(journal.incomplete()).toHaveLength(2);
	});
});

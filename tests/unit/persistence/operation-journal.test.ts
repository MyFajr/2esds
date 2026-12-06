import { describe, expect, it } from "vitest";
import { OperationJournal } from "../../../src/features/persistence/operation-journal";

describe("OperationJournal", () => {
	it("persists per-object progress until the operation is finalized", () => {
		const journal = new OperationJournal();
		const started = journal.start("package.import", "package-1");
		journal.updateProgress(started.id, {
			total: 4,
			completed: 2,
			failed: 1,
			skipped: 1,
			lastRecordKey: "palette:p-3",
		});
		journal.updateRecord(started.id, { key: "palette:p-3", status: "committed" });
		journal.updateProgress(started.id, {
			total: 4,
			completed: 3,
			failed: 1,
			skipped: 1,
			lastRecordKey: "palette:p-4",
		});
		const progress = journal.list()[0]?.progress;
		expect(progress).toMatchObject({
			total: 4,
			completed: 3,
			failed: 1,
			skipped: 1,
			lastRecordKey: "palette:p-4",
			records: [{ key: "palette:p-3", status: "committed" }],
		});
		expect(typeof progress?.records?.[0]?.at).toBe("number");
		journal.complete(started.id, "committed");
		expect(journal.list()[0]?.progress?.completed).toBe(3);
	});

	it("tracks incomplete operations until committed", () => {
		const journal = new OperationJournal();
		const started = journal.start("import", "pkg");
		expect(journal.incomplete()).toHaveLength(1);
		journal.complete(started.id, "committed");
		expect(journal.incomplete()).toHaveLength(0);
		expect(journal.list()[0]?.phase).toBe("committed");
	});
});

describe("OperationJournal recovery", () => {
	it("hydrates and fails incomplete operations after restart", () => {
		const journal = new OperationJournal();
		const started = journal.start("import", "pkg");
		journal.complete(started.id, "committed");
		const open = journal.start("backup.create", "open");
		const other = new OperationJournal();
		other.hydrate(journal.list());
		expect(other.incomplete()).toHaveLength(1);
		expect(other.failIncomplete("recovered-after-restart")).toBe(1);
		expect(other.incomplete()).toHaveLength(0);
		expect(other.list().find((e) => e.id === open.id)?.phase).toBe("failed");
	});
});

describe("OperationJournal input validation", () => {
	it("ignores malformed entries during hydration without throwing", () => {
		const source = new OperationJournal();
		const started = source.start("package.import", "safe");
		const target = new OperationJournal();
		expect(() => target.hydrate([null as never, started])).not.toThrow();
		expect(target.incomplete()).toHaveLength(1);
		expect(target.incomplete()[0]?.id).toBe(started.id);
	});
});

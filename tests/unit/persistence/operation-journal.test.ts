import { describe, expect, it } from "vitest";
import { OperationJournal } from "../../../src/features/persistence/operation-journal";

describe("OperationJournal", () => {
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

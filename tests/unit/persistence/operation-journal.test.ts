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

import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import { importLibraryPackage } from "../../src/features/persistence/package-import";
import { OperationJournal } from "../../src/features/persistence/operation-journal";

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

import { describe, expect, it } from "vitest";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { createBackup, restoreBackup } from "../../src/features/persistence/backup-restore";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import { importLibraryPackage } from "../../src/features/persistence/package-import";

describe("Stage 7 library integration", () => {
	it("create → favorite → backup → restore → catalog sync", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, null);
		const created = library.createPalette({ name: "Integ" });
		expect(created.ok).toBe(true);
		library.setFavorite("palette", created.value!.id, true, 1);
		library.recordRecent({
			recordId: created.value!.id,
			kind: "palette",
			eventType: "open",
		});
		session.syncCatalogFromLibrary();
		expect(
			catalogs.query({
				libraryKind: "palette",
				queryText: "",
				categoryId: null,
				sortKey: "name",
				pageIndex: 0,
				pageSize: 10,
			}).totalCount,
		).toBe(1);
		const backup = createBackup(library);
		const other = new MemoryLibraryRepository();
		expect(restoreBackup(other, backup, "replace").ok).toBe(true);
		expect(other.list("palette")[0]?.favorite).toBe(true);
	});

	it("imports logical package via merge", () => {
		const source = new MemoryLibraryRepository();
		source.createBackground({ name: "BG" });
		const pkg = buildLibraryPackage(source.exportSnapshot().records, []);
		const target = new MemoryLibraryRepository();
		const result = importLibraryPackage(target, pkg, "merge");
		expect(result.ok).toBe(true);
		expect(target.list("background")).toHaveLength(1);
	});
});

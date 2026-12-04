import { describe, expect, it } from "vitest";
import { MemoryCatalogRepository } from "../../../src/features/catalogs/memory-catalog-repository";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { LibrarySession } from "../../../src/features/persistence/library-session";

describe("LibrarySession", () => {
	it("projects library records into catalog after mutation sync", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, null);
		library.createPalette({ name: "Live" });
		await session.afterMutation();
		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.totalCount).toBe(1);
		expect(page.items[0]?.name).toBe("Live");
	});
});

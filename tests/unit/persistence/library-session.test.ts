import { describe, expect, it } from "vitest";
import {
	MemoryCatalogRepository,
	createDemoCatalogSeed,
} from "../../../src/features/catalogs/memory-catalog-repository";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { LibrarySession } from "../../../src/features/persistence/library-session";

describe("LibrarySession", () => {
	it("reports plugin-data persistence failures", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const host = {
			loadData: async () => null,
			saveData: async () => {
				throw new Error("quota exceeded");
			},
		};
		const session = new LibrarySession(library, catalogs, host);
		library.createPalette({ name: "Unsaved" });
		const result = await session.afterMutation();
		expect(result).toMatchObject({ ok: false, code: "SAVE_FAILED" });
		expect(result.message).toContain("quota exceeded");
	});

	it("projects library records into catalog after mutation sync", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, {
			loadData: async () => null,
			saveData: async () => {},
		});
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

	// prettier-ignore
	it("fails closed when no durable storage host is available", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, null);
		const result = await session.afterMutation();
		expect(result).toMatchObject({ ok: false, code: "NO_HOST" });
		expect(catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		}).totalCount).toBe(0);
	});

	it("clears stale and demo catalog entries when the persisted library is empty", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
		const session = new LibrarySession(library, catalogs, null);

		session.syncCatalogFromLibrary();

		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.totalCount).toBe(0);
		expect(page.status).toBe("empty");
	});
});

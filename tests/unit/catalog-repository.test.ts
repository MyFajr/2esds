import { describe, expect, it } from "vitest";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";

describe("MemoryCatalogRepository", () => {
	it("keeps palette and background scopes separate", () => {
		const repo = new MemoryCatalogRepository(createDemoCatalogSeed());
		const palettes = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		});
		const backgrounds = repo.query({
			libraryKind: "background",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		});
		expect(palettes.items.every((i) => i.ref.libraryKind === "palette")).toBe(true);
		expect(backgrounds.items.every((i) => i.ref.libraryKind === "background")).toBe(true);
		expect(palettes.totalCount).toBe(24);
		expect(backgrounds.totalCount).toBe(24);
	});

	it("pages without returning the full list", () => {
		const repo = new MemoryCatalogRepository(createDemoCatalogSeed());
		const page = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.items.length).toBe(10);
		expect(page.totalCount).toBe(24);
	});

	it("queryAll returns every matching record beyond a single page", () => {
		const seed = Array.from({ length: 10_037 }, (_, index) => ({
			ref: { libraryKind: "palette" as const, id: `palette-${index}` },
			name: `Palette ${index}`,
			categoryId: "all",
			updatedAt: index,
			favorite: false,
			lastOpenedAt: null,
			createdAt: 1,
			lastUsedAt: null,
		}));
		const repo = new MemoryCatalogRepository(seed);
		const snapshot = repo.queryAll({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		});
		expect(snapshot.complete).toBe(true);
		expect(snapshot.totalCount).toBe(10_037);
		expect(snapshot.items).toHaveLength(10_037);
	});

	it("filters favoritesOnly and recentsOnly without mixing kinds", () => {
		const repo = new MemoryCatalogRepository(createDemoCatalogSeed());
		const fav = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
			favoritesOnly: true,
		});
		expect(fav.items.every((item) => item.favorite && item.ref.libraryKind === "palette")).toBe(
			true,
		);
		const recent = repo.query({
			libraryKind: "background",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
			recentsOnly: true,
		});
		expect(recent.items.every((item) => item.lastOpenedAt !== null)).toBe(true);
		expect(recent.items.every((item) => item.ref.libraryKind === "background")).toBe(true);
	});

	it("lists category summaries with per-category counts per library kind", () => {
		const repo = new MemoryCatalogRepository(createDemoCatalogSeed());
		const summaries = repo.listCategorySummaries("palette");
		expect(summaries.length).toBeGreaterThan(0);
		expect(summaries.map((summary) => summary.categoryId)).toEqual(["grammar", "vocab"]);
		expect(summaries.every((summary) => summary.itemCount > 0)).toBe(true);
		expect(summaries.reduce((total, summary) => total + summary.itemCount, 0)).toBe(
			repo.query({
				libraryKind: "palette",
				queryText: "",
				categoryId: null,
				sortKey: "name",
				pageIndex: 0,
				pageSize: 1,
			}).totalCount,
		);
	});

	it("uses id tie-break and clamps out-of-range pages", () => {
		const repo = new MemoryCatalogRepository([
			{
				ref: { libraryKind: "palette", id: "b" },
				name: "Same",
				categoryId: "vocab",
				updatedAt: 1,
				favorite: false,
				lastOpenedAt: null,
				createdAt: 1,
				lastUsedAt: null,
			},
			{
				ref: { libraryKind: "palette", id: "a" },
				name: "Same",
				categoryId: "vocab",
				updatedAt: 1,
				favorite: false,
				lastOpenedAt: null,
				createdAt: 1,
				lastUsedAt: null,
			},
		]);
		const page = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.items.map((item) => item.ref.id)).toEqual(["a", "b"]);
		const far = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 99,
			pageSize: 10,
		});
		expect(far.status).toBe("out-of-range");
		expect(far.pageIndex).toBe(0);
		const empty = repo.query({
			libraryKind: "palette",
			queryText: "zzz-no-match",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(empty.status).toBe("empty");
		expect(empty.items).toEqual([]);
	});
});

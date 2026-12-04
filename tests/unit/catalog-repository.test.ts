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

	it("markOpened updates recents filter", () => {
		const repo = new MemoryCatalogRepository(createDemoCatalogSeed());
		expect(repo.markOpened("palette", "pal-1")).toBe(true);
		const recent = repo.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
			recentsOnly: true,
		});
		expect(recent.items.some((item) => item.ref.id === "pal-1")).toBe(true);
	});
});

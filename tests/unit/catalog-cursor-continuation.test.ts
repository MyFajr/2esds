import { describe, expect, it } from "vitest";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import type { CatalogItem } from "../../src/features/catalogs/types";

function item(id: string, name: string, overrides: Partial<CatalogItem> = {}): CatalogItem {
	return {
		ref: { libraryKind: "palette", id },
		name,
		categoryId: "cat",
		updatedAt: 1000,
		favorite: false,
		lastOpenedAt: null,
		createdAt: 1,
		lastUsedAt: null,
		...overrides,
	};
}

function seed(count: number): CatalogItem[] {
	return Array.from({ length: count }, (_, i) =>
		item(`id-${String(i).padStart(3, "0")}`, `Item ${String(i).padStart(3, "0")}`, {
			updatedAt: 1000 + i,
			lastOpenedAt: i % 2 === 0 ? 5000 + i : null,
			createdAt: 1,
			lastUsedAt: null,
		}),
	);
}

const baseQuery = {
	libraryKind: "palette" as const,
	queryText: "",
	categoryId: null,
	sortKey: "name" as const,
	pageSize: 7,
	favoritesOnly: false,
	recentsOnly: false,
};

describe("catalog cursor continuation (G02)", () => {
	it("walks the full result set with cursor continuation without gaps or duplicates", () => {
		const catalog = new MemoryCatalogRepository(seed(40));
		const seen: string[] = [];
		let cursor: string | null = null;
		let pages = 0;
		do {
			const page = catalog.queryWithCursor({ ...baseQuery, cursor });
			expect(page.status).toBe("ok");
			expect(page.items.length).toBeLessThanOrEqual(7);
			seen.push(...page.items.map((entry) => entry.ref.id));
			cursor = page.nextCursor;
			pages += 1;
			expect(pages).toBeLessThan(20);
		} while (cursor !== null);
		expect(pages).toBe(6);
		expect(seen).toHaveLength(40);
		expect(new Set(seen).size).toBe(40);
	});

	it("stays gap-free and duplicate-free when items are inserted between pages", () => {
		const catalog = new MemoryCatalogRepository(seed(20));
		const first = catalog.queryWithCursor({ ...baseQuery, pageSize: 5 });
		expect(first.items).toHaveLength(5);
		expect(first.nextCursor).not.toBeNull();

		for (let i = 0; i < 10; i += 1) {
			catalog.replaceAll([
				...catalog.query({ ...baseQuery, pageIndex: 0, pageSize: 1000 }).items,
				item(`inserted-${i}`, `Aaa inserted ${i}`, { updatedAt: 900 + i }),
			]);
		}

		const seen = new Set(first.items.map((entry) => entry.ref.id));
		let cursor = first.nextCursor;
		let pages = 1;
		while (cursor !== null) {
			const page = catalog.queryWithCursor({ ...baseQuery, pageSize: 5, cursor });
			for (const entry of page.items) {
				expect(seen.has(entry.ref.id)).toBe(false);
				seen.add(entry.ref.id);
			}
			cursor = page.nextCursor;
			pages += 1;
			expect(pages).toBeLessThan(20);
		}
		// Keyset continuation never revisits or skips the window after the
		// cursor; items inserted before it belong to a fresh first page.
		expect(seen.size).toBe(20);
		expect(seen).toEqual(
			new Set(Array.from({ length: 20 }, (_, i) => `id-${String(i).padStart(3, "0")}`)),
		);
	});

	it("keeps keyset semantics for updatedAt and lastOpenedAt sort modes", () => {
		const catalog = new MemoryCatalogRepository(seed(24));
		for (const sortKey of ["updatedAt", "lastUsedAt"] as const) {
			const seen: string[] = [];
			let cursor: string | null = null;
			let pages = 0;
			do {
				const page = catalog.queryWithCursor({
					...baseQuery,
					sortKey,
					pageSize: 5,
					cursor,
				});
				expect(page.status).toBe("ok");
				seen.push(...page.items.map((entry) => entry.ref.id));
				cursor = page.nextCursor;
				pages += 1;
				expect(pages).toBeLessThan(20);
			} while (cursor !== null);
			expect(seen).toHaveLength(24);
			expect(new Set(seen).size).toBe(24);
		}
	});

	it("rejects malformed and mismatched-mode cursors with out-of-range status", () => {
		const catalog = new MemoryCatalogRepository(seed(10));
		const malformed = catalog.queryWithCursor({
			...baseQuery,
			cursor: "not-a-cursor",
		});
		expect(malformed.status).toBe("out-of-range");

		const byName = catalog.queryWithCursor({ ...baseQuery, pageSize: 3 });
		const staleMode = catalog.queryWithCursor({
			...baseQuery,
			sortKey: "updatedAt",
			cursor: byName.nextCursor,
		});
		expect(staleMode.status).toBe("out-of-range");
		expect(staleMode.items).toHaveLength(0);
	});

	it("matches index pagination on an unchanged list and clamps pageSize", () => {
		const catalog = new MemoryCatalogRepository(seed(18));
		const indexIds: string[] = [];
		for (let pageIndex = 0; pageIndex < 3; pageIndex += 1) {
			indexIds.push(
				...catalog
					.query({ ...baseQuery, pageIndex, pageSize: 6 })
					.items.map((entry) => entry.ref.id),
			);
		}
		const cursorIds: string[] = [];
		let cursor: string | null = null;
		do {
			const page = catalog.queryWithCursor({ ...baseQuery, pageSize: 6, cursor });
			cursorIds.push(...page.items.map((entry) => entry.ref.id));
			cursor = page.nextCursor;
		} while (cursor !== null);
		expect(cursorIds).toEqual(indexIds);

		const zeroPage = catalog.queryWithCursor({ ...baseQuery, pageSize: 0 });
		expect(zeroPage.items).toHaveLength(1);
	});
});

describe("catalog sort contract parity (Stage5 Core-03 / Stage6.3)", () => {
	it("uses updatedAt descending as default, then normalized name and stable id", () => {
		const catalog = new MemoryCatalogRepository([
			item("id-z", "Zulu", { updatedAt: 20 }),
			item("id-b", "Beta", { updatedAt: 10 }),
			item("id-a", "Alpha", { updatedAt: 10 }),
		]);
		const page = catalog.query({
			...baseQuery,
			sortKey: "default",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.items.map((entry) => entry.ref.id)).toEqual(["id-a", "id-b", "id-z"]);
	});

	it("keeps unknown last-used timestamps in an explicit stable bucket", () => {
		const catalog = new MemoryCatalogRepository([
			item("known-new", "New", { lastUsedAt: 300 }),
			item("unknown-z", "Zulu", { lastUsedAt: null }),
			item("known-old", "Old", { lastUsedAt: 100 }),
			item("unknown-a", "Alpha", { lastUsedAt: null }),
		]);
		const recent = catalog.query({
			...baseQuery,
			sortKey: "lastUsedAt",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(recent.items.map((entry) => entry.ref.id)).toEqual([
			"known-new",
			"known-old",
			"unknown-a",
			"unknown-z",
		]);
		const old = catalog.query({
			...baseQuery,
			sortKey: "lastUsedAtOld",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(old.items.map((entry) => entry.ref.id)).toEqual([
			"unknown-a",
			"unknown-z",
			"known-old",
			"known-new",
		]);
	});

	it("keeps cursor traversal identical to index results for all nine sort choices", () => {
		const seedItems = Array.from({ length: 31 }, (_, index) =>
			item(`sort-${String(index).padStart(2, "0")}`, `Name ${index % 7}`, {
				updatedAt: 100 + (index % 4),
				createdAt: 10 + (index % 5),
				lastUsedAt: index % 3 === 0 ? null : 50 + (index % 6),
			}),
		);
		const catalog = new MemoryCatalogRepository(seedItems);
		const sortKeys = [
			"default",
			"name",
			"nameDesc",
			"updatedAt",
			"updatedAtOld",
			"createdAt",
			"createdAtOld",
			"lastUsedAt",
			"lastUsedAtOld",
		] as const;
		for (const sortKey of sortKeys) {
			const expected = catalog
				.query({
					...baseQuery,
					sortKey,
					pageIndex: 0,
					pageSize: 100,
				})
				.items.map((entry) => entry.ref.id);
			const actual: string[] = [];
			let cursor: string | null = null;
			let guard = 0;
			do {
				const page = catalog.queryWithCursor({
					...baseQuery,
					sortKey,
					pageSize: 6,
					cursor,
				});
				expect(page.status).toBe("ok");
				actual.push(...page.items.map((entry) => entry.ref.id));
				cursor = page.nextCursor;
				guard += 1;
				expect(guard).toBeLessThan(20);
			} while (cursor !== null);
			expect(actual).toEqual(expected);
		}
	});
});

describe("open and use signals remain independent in catalog state", () => {
	it("updates lastOpenedAt and lastUsedAt only through their separate methods", () => {
		const catalog = new MemoryCatalogRepository([item("signals", "Signals")]);
		expect(catalog.markOpened("palette", "signals", 100)).toBe(true);
		expect(catalog.getById("palette", "signals")?.lastOpenedAt).toBe(100);
		expect(catalog.getById("palette", "signals")?.lastUsedAt).toBeNull();
		expect(catalog.markUsed("palette", "signals", 200)).toBe(true);
		expect(catalog.getById("palette", "signals")?.lastOpenedAt).toBe(100);
		expect(catalog.getById("palette", "signals")?.lastUsedAt).toBe(200);
	});
});

describe("recents use the last-opened signal, not last-used", () => {
	it("sorts recent views by lastOpenedAt while keeping lastUsedAt independent", () => {
		const catalog = new MemoryCatalogRepository([
			item("opened-old", "Old open", { lastOpenedAt: 100, lastUsedAt: null }),
			item("opened-new", "New open", { lastOpenedAt: 300, lastUsedAt: null }),
			item("opened-mid", "Mid open", { lastOpenedAt: 200, lastUsedAt: 999 }),
			item("never-opened", "Never", { lastOpenedAt: null, lastUsedAt: 500 }),
		]);
		const page = catalog.query({
			...baseQuery,
			recentsOnly: true,
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.items.map((entry) => entry.ref.id)).toEqual([
			"opened-new",
			"opened-mid",
			"opened-old",
		]);
	});

	it("keeps cursor traversal aligned with last-opened ordering for recents", () => {
		const catalog = new MemoryCatalogRepository(
			Array.from({ length: 17 }, (_, index) =>
				item(`recent-${index}`, `Recent ${index}`, {
					lastOpenedAt: index % 4 === 0 ? null : 100 + (index % 5),
					lastUsedAt: index % 3 === 0 ? 500 - index : null,
				}),
			),
		);
		const expected = catalog
			.query({
				...baseQuery,
				recentsOnly: true,
				pageIndex: 0,
				pageSize: 50,
			})
			.items.map((entry) => entry.ref.id);
		const actual: string[] = [];
		let cursor: string | null = null;
		do {
			const page = catalog.queryWithCursor({
				...baseQuery,
				recentsOnly: true,
				pageSize: 5,
				cursor,
			});
			actual.push(...page.items.map((entry) => entry.ref.id));
			cursor = page.nextCursor;
		} while (cursor !== null);
		expect(actual).toEqual(expected);
	});
});

describe("catalog search relevance and cursor binding", () => {
	it("ranks exact name, category, tag, word prefix, partial name and description in order", () => {
		const catalog = new MemoryCatalogRepository([
			item("description", "Other item", { description: "lesson appears in the description" }),
			item("partial", "My lesson item"),
			item("prefix", "lesson one"),
			item("tag", "Tagged item", { tags: ["lesson"] }),
			item("category", "Categorized item", { categoryName: "lesson" }),
			item("exact", "lesson"),
			item("miss", "unrelated"),
		]);
		const page = catalog.query({
			...baseQuery,
			queryText: "lesson",
			pageIndex: 0,
			pageSize: 50,
		});
		expect(page.items.map((entry) => entry.ref.id)).toEqual([
			"exact",
			"category",
			"tag",
			"prefix",
			"partial",
			"description",
		]);
	});

	it("uses the selected sort as the stable tie-break inside one relevance rank", () => {
		const catalog = new MemoryCatalogRepository([
			item("a", "lesson alpha"),
			item("z", "lesson zulu"),
		]);
		const page = catalog.query({
			...baseQuery,
			queryText: "lesson",
			sortKey: "nameDesc",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.items.map((entry) => entry.ref.id)).toEqual(["z", "a"]);
	});

	it("rejects a cursor reused with a different search/filter context", () => {
		const catalog = new MemoryCatalogRepository(seed(30));
		const first = catalog.queryWithCursor({
			...baseQuery,
			queryText: "Item",
			pageSize: 5,
		});
		expect(first.nextCursor).not.toBeNull();
		const mismatched = catalog.queryWithCursor({
			...baseQuery,
			queryText: "Item 2",
			pageSize: 5,
			cursor: first.nextCursor,
		});
		expect(mismatched.status).toBe("out-of-range");
		expect(mismatched.items).toHaveLength(0);
	});

	it("caps both index and cursor pages at the shared 50-item maximum", () => {
		const catalog = new MemoryCatalogRepository(seed(120));
		const indexed = catalog.query({
			...baseQuery,
			pageIndex: 0,
			pageSize: 500,
		});
		const cursor = catalog.queryWithCursor({
			...baseQuery,
			pageSize: 500,
		});
		expect(indexed.items).toHaveLength(50);
		expect(cursor.items).toHaveLength(50);
	});
});

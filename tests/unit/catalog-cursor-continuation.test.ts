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

import type { CatalogItem, CatalogPage, CatalogQuery } from "./types";

/** Fixture-backed in-memory catalog — not Stage 7 persistence. */
export class MemoryCatalogRepository {
	private readonly items: CatalogItem[];
	private revision = 1;

	constructor(seed: readonly CatalogItem[] = []) {
		this.items = [...seed];
	}

	query(input: CatalogQuery): CatalogPage {
		const normalized = input.queryText.trim().toLowerCase();
		let list = this.items.filter((item) => item.ref.libraryKind === input.libraryKind);
		if (input.categoryId) {
			list = list.filter((item) => item.categoryId === input.categoryId);
		}
		if (normalized) {
			list = list.filter((item) => item.name.toLowerCase().includes(normalized));
		}
		list = [...list].sort((a, b) => {
			if (input.sortKey === "updatedAt") return b.updatedAt - a.updatedAt;
			return a.name.localeCompare(b.name);
		});
		const start = input.pageIndex * input.pageSize;
		const pageItems = list.slice(start, start + input.pageSize);
		return {
			query: input,
			items: pageItems,
			totalCount: list.length,
			queryRevision: this.revision,
		};
	}

	getById(libraryKind: CatalogItem["ref"]["libraryKind"], id: string): CatalogItem | null {
		return (
			this.items.find((item) => item.ref.libraryKind === libraryKind && item.ref.id === id) ??
			null
		);
	}
}

export function createDemoCatalogSeed(): CatalogItem[] {
	const now = Date.UTC(2026, 0, 1);
	const seed: CatalogItem[] = [];
	for (let i = 1; i <= 24; i += 1) {
		seed.push({
			ref: { libraryKind: "palette", id: `pal-${i}` },
			name: `Palette ${i}`,
			categoryId: i % 2 === 0 ? "grammar" : "vocab",
			updatedAt: now + i,
		});
		seed.push({
			ref: { libraryKind: "background", id: `bg-${i}` },
			name: `Background ${i}`,
			categoryId: i % 2 === 0 ? "soft" : "strong",
			updatedAt: now + i,
		});
	}
	return seed;
}

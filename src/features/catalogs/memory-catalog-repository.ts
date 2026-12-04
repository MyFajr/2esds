import type { CatalogItem, CatalogPage, CatalogQuery } from "./types";

/** Fixture-backed in-memory catalog — not Stage 7 persistence. */
export class MemoryCatalogRepository {
	private readonly items: CatalogItem[];
	private revision = 1;

	constructor(seed: readonly CatalogItem[] = []) {
		this.items = seed.map((item) => ({ ...item }));
	}

	query(input: CatalogQuery): CatalogPage {
		const normalized = input.queryText.trim().toLowerCase();
		let list = this.items.filter((item) => item.ref.libraryKind === input.libraryKind);
		if (input.categoryId) {
			list = list.filter((item) => item.categoryId === input.categoryId);
		}
		if (input.favoritesOnly) {
			list = list.filter((item) => item.favorite);
		}
		if (input.recentsOnly) {
			list = list
				.filter((item) => item.lastOpenedAt !== null)
				.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
		}
		if (normalized) {
			list = list.filter((item) => item.name.toLowerCase().includes(normalized));
		}
		if (!input.recentsOnly) {
			list = [...list].sort((a, b) => {
				if (input.sortKey === "updatedAt") return b.updatedAt - a.updatedAt;
				return a.name.localeCompare(b.name);
			});
		}
		const start = input.pageIndex * input.pageSize;
		const pageItems = list.slice(start, start + input.pageSize);
		return {
			query: input,
			items: pageItems,
			totalCount: list.length,
			queryRevision: this.revision,
		};
	}

	listCategories(libraryKind: CatalogItem["ref"]["libraryKind"]): readonly string[] {
		const set = new Set(
			this.items
				.filter((item) => item.ref.libraryKind === libraryKind)
				.map((item) => item.categoryId),
		);
		return [...set].sort();
	}

	getById(libraryKind: CatalogItem["ref"]["libraryKind"], id: string): CatalogItem | null {
		return (
			this.items.find((item) => item.ref.libraryKind === libraryKind && item.ref.id === id) ??
			null
		);
	}

	setFavorite(
		libraryKind: CatalogItem["ref"]["libraryKind"],
		id: string,
		favorite: boolean,
	): boolean {
		const item = this.items.find(
			(entry) => entry.ref.libraryKind === libraryKind && entry.ref.id === id,
		);
		if (!item) return false;
		item.favorite = favorite;
		this.revision += 1;
		return true;
	}

	markOpened(libraryKind: CatalogItem["ref"]["libraryKind"], id: string): boolean {
		const item = this.items.find(
			(entry) => entry.ref.libraryKind === libraryKind && entry.ref.id === id,
		);
		if (!item) return false;
		item.lastOpenedAt = Date.now();
		this.revision += 1;
		return true;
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
			favorite: i % 5 === 0,
			lastOpenedAt: i % 3 === 0 ? now + i * 10 : null,
		});
		seed.push({
			ref: { libraryKind: "background", id: `bg-${i}` },
			name: `Background ${i}`,
			categoryId: i % 2 === 0 ? "soft" : "strong",
			updatedAt: now + i,
			favorite: i % 7 === 0,
			lastOpenedAt: i % 4 === 0 ? now + i * 10 : null,
		});
	}
	return seed;
}

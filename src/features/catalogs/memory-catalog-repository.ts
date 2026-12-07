import type { CatalogCategorySummary, CatalogItem, CatalogPage, CatalogQuery } from "./types";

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
			list = list.filter((item) => item.lastOpenedAt !== null);
		}
		if (normalized) {
			list = list.filter((item) => item.name.toLowerCase().includes(normalized));
		}
		list = [...list].sort((a, b) => {
			if (input.recentsOnly || input.sortKey === "lastOpenedAt") {
				const byRecent = (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0);
				if (byRecent !== 0) return byRecent;
			} else if (input.sortKey === "updatedAt") {
				const byUpdated = b.updatedAt - a.updatedAt;
				if (byUpdated !== 0) return byUpdated;
			} else {
				const byName = a.name.localeCompare(b.name);
				if (byName !== 0) return byName;
			}
			// Stable tie-break: id within library kind.
			return a.ref.id.localeCompare(b.ref.id);
		});
		const totalCount = list.length;
		const pageSize = Math.max(1, input.pageSize);
		const pageCount = totalCount === 0 ? 0 : Math.ceil(totalCount / pageSize);
		const maxIndex = Math.max(0, pageCount - 1);
		const pageIndex = Math.min(Math.max(0, input.pageIndex), maxIndex);
		const start = pageIndex * pageSize;
		const pageItems = list.slice(start, start + pageSize);
		let status: CatalogPage["status"] = "ok";
		if (totalCount === 0) status = "empty";
		else if (input.pageIndex > maxIndex) status = "out-of-range";
		return {
			query: input,
			items: pageItems,
			totalCount,
			queryRevision: this.revision,
			status,
			pageIndex,
			pageCount,
		};
	}

	/**
	 * Reads the complete matching snapshot in bounded pages.
	 * Used only when a caller explicitly needs the full query scope (for example Select All).
	 * It never mounts the full result set in the DOM.
	 */
	queryAll(input: CatalogQuery): {
		items: readonly CatalogItem[];
		queryRevision: number;
		totalCount: number;
		complete: boolean;
	} {
		const pageSize = 50;
		const first = this.query({ ...input, pageIndex: 0, pageSize });
		const items: CatalogItem[] = [...first.items];
		for (let pageIndex = 1; pageIndex < first.pageCount; pageIndex += 1) {
			const page = this.query({ ...input, pageIndex, pageSize });
			if (
				page.queryRevision !== first.queryRevision ||
				page.totalCount !== first.totalCount
			) {
				return {
					items: [],
					queryRevision: page.queryRevision,
					totalCount: page.totalCount,
					complete: false,
				};
			}
			items.push(...page.items);
		}
		return {
			items,
			queryRevision: first.queryRevision,
			totalCount: first.totalCount,
			complete: items.length === first.totalCount,
		};
	}

	/** Category identities with per-category counts, without materializing category items. */
	listCategorySummaries(
		libraryKind: CatalogItem["ref"]["libraryKind"],
	): readonly CatalogCategorySummary[] {
		const counts = new Map<string, number>();
		for (const item of this.items) {
			if (item.ref.libraryKind !== libraryKind) continue;
			counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
		}
		return [...counts.entries()]
			.map(([categoryId, itemCount]) => ({ categoryId, itemCount }))
			.sort((a, b) => a.categoryId.localeCompare(b.categoryId));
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

	replaceAll(items: readonly CatalogItem[]): void {
		this.items.length = 0;
		this.items.push(...items.map((item) => ({ ...item })));
		this.revision += 1;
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

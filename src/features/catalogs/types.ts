import type { CatalogSortKey, LibraryKind } from "../navigation/types";

/** Stage 5/6 default and maximum page size; UI surfaces cannot request unbounded pages. */
export const DEFAULT_CATALOG_PAGE_SIZE = 50;
export const MAX_CATALOG_PAGE_SIZE = DEFAULT_CATALOG_PAGE_SIZE;

export interface CatalogItemRef {
	readonly libraryKind: LibraryKind;
	readonly id: string;
}

/**
 * A category reference is deliberately distinct from an item reference.
 * Category selection must never be dispatched as a Palette/Background action.
 */
export interface CategoryRef {
	readonly entityType: "category";
	readonly libraryKind: LibraryKind;
	readonly id: string;
}

export interface CatalogItem {
	readonly ref: CatalogItemRef;
	readonly name: string;
	readonly categoryId: string;
	/** Searchable metadata copied from the owning library record. */
	readonly categoryName?: string;
	readonly tags?: readonly string[];
	readonly keywords?: readonly string[];
	readonly description?: string;
	readonly updatedAt: number;
	readonly createdAt: number;
	favorite: boolean;
	lastOpenedAt: number | null;
	/** Real apply/use timestamp; null when never used. */
	lastUsedAt: number | null;
}

export interface CatalogQuery {
	readonly libraryKind: LibraryKind;
	readonly queryText: string;
	readonly categoryId: string | null;
	readonly sortKey: CatalogSortKey;
	readonly pageIndex: number;
	readonly pageSize: number;
	readonly favoritesOnly?: boolean;
	readonly recentsOnly?: boolean;
	/** 1 | 7 | 30 — filter by updatedAt within N days; omit = no date filter. */
	readonly modifiedWithinDays?: 1 | 7 | 30;
	/** Custom absolute range (inclusive, ms epoch). Applied when modifiedWithinDays is absent. */
	readonly modifiedFromMs?: number;
	readonly modifiedToMs?: number;
}

export type CatalogPageStatus = "ok" | "empty" | "out-of-range";

/** Cursor continuation query: same filters as CatalogQuery, keyset cursor instead of pageIndex. */
export interface CatalogCursorQuery {
	readonly libraryKind: LibraryKind;
	readonly queryText: string;
	readonly categoryId: string | null;
	readonly sortKey: CatalogSortKey;
	readonly pageSize: number;
	readonly favoritesOnly?: boolean;
	readonly recentsOnly?: boolean;
	readonly modifiedWithinDays?: 1 | 7 | 30;
	/** Custom absolute range (inclusive, ms epoch). Applied when modifiedWithinDays is absent. */
	readonly modifiedFromMs?: number;
	readonly modifiedToMs?: number;
	/** Opaque continuation token from a previous page; null/undefined starts from the beginning. */
	readonly cursor?: string | null;
}

export interface CatalogCursorPage {
	readonly query: CatalogCursorQuery;
	readonly items: readonly CatalogItem[];
	readonly totalCount: number;
	readonly queryRevision: number;
	readonly status: CatalogPageStatus;
	/** Continuation token for the next page, or null when the result set is exhausted. */
	readonly nextCursor: string | null;
}

/** Minimal category metadata for lazy category listing — no item materialization. */
export interface CatalogCategorySummary {
	readonly categoryId: string;
	readonly itemCount: number;
}

export interface CatalogPage {
	readonly query: CatalogQuery;
	readonly items: readonly CatalogItem[];
	readonly totalCount: number;
	readonly queryRevision: number;
	readonly status: CatalogPageStatus;
	/** Effective page index after clamping. */
	readonly pageIndex: number;
	readonly pageCount: number;
}

import type { LibraryKind } from "../navigation/types";

export interface CatalogItemRef {
	readonly libraryKind: LibraryKind;
	readonly id: string;
}

export interface CatalogItem {
	readonly ref: CatalogItemRef;
	readonly name: string;
	readonly categoryId: string;
	readonly updatedAt: number;
	favorite: boolean;
	lastOpenedAt: number | null;
}

export interface CatalogQuery {
	readonly libraryKind: LibraryKind;
	readonly queryText: string;
	readonly categoryId: string | null;
	readonly sortKey: "name" | "updatedAt";
	readonly pageIndex: number;
	readonly pageSize: number;
	readonly favoritesOnly?: boolean;
	readonly recentsOnly?: boolean;
}

export interface CatalogPage {
	readonly query: CatalogQuery;
	readonly items: readonly CatalogItem[];
	readonly totalCount: number;
	readonly queryRevision: number;
}

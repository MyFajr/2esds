/** Typed navigation destinations (Stage 5 IA / Stage 6.2). Stage 7 routes excluded. */
export type LibraryKind = "palette" | "background";

export type NavigationDestination =
	| "library-home"
	| "palette-library"
	| "background-library"
	| "category"
	| "favorites"
	| "recents"
	| "search-results"
	| "details-preview"
	| "palette-editor"
	| "background-editor"
	| "selection-mode"
	| "settings-help";

export type CatalogDensity = "comfortable" | "compact";
export type CatalogLayout = "grid" | "list";
export type CatalogSortKey = "name" | "updatedAt";

export interface NavigationState {
	readonly destination: NavigationDestination;
	readonly libraryKind: LibraryKind | null;
	readonly categoryId: string | null;
	readonly queryText: string;
	readonly queryRevision: number;
	readonly sortKey: CatalogSortKey;
	readonly density: CatalogDensity;
	readonly layout: CatalogLayout;
	readonly showMetadata: boolean;
	readonly pageIndex: number;
	readonly scrollAnchor: string | null;
	readonly returnDestination: NavigationDestination | null;
	readonly editorDraftId: string | null;
	readonly focusedItemId: string | null;
	readonly overlayId: string | null;
	/** Logical focus key — never a live DOM node. */
	readonly focusReturnKey: string | null;
	/** Monotonic token to drop stale async UI responses. */
	readonly renderGeneration: number;
	/** Monotonic request consumed by the view to focus its search input. */
	readonly searchFocusRevision: number;
}

export function createInitialNavigationState(): NavigationState {
	return {
		destination: "library-home",
		libraryKind: null,
		categoryId: null,
		queryText: "",
		queryRevision: 0,
		sortKey: "name",
		density: "comfortable",
		layout: "grid",
		showMetadata: true,
		pageIndex: 0,
		scrollAnchor: null,
		returnDestination: null,
		editorDraftId: null,
		focusedItemId: null,
		overlayId: null,
		focusReturnKey: null,
		renderGeneration: 0,
		searchFocusRevision: 0,
	};
}

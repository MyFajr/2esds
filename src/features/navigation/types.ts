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

export interface NavigationState {
	readonly destination: NavigationDestination;
	readonly libraryKind: LibraryKind | null;
	readonly categoryId: string | null;
	readonly queryText: string;
	readonly queryRevision: number;
	readonly sortKey: string;
	readonly scrollAnchor: string | null;
	readonly returnDestination: NavigationDestination | null;
	readonly editorDraftId: string | null;
	readonly overlayId: string | null;
	/** Logical focus key — never a live DOM node. */
	readonly focusReturnKey: string | null;
}

export function createInitialNavigationState(): NavigationState {
	return {
		destination: "library-home",
		libraryKind: null,
		categoryId: null,
		queryText: "",
		queryRevision: 0,
		sortKey: "name",
		scrollAnchor: null,
		returnDestination: null,
		editorDraftId: null,
		overlayId: null,
		focusReturnKey: null,
	};
}

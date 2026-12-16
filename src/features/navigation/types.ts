/** Typed destinations for the plugin-owned navigation workflows, including Stage 7 Trash. */
export type LibraryKind = "palette" | "background";

export type NavigationDestination =
	| "library-home"
	| "palette-library"
	| "background-library"
	| "category"
	| "favorites"
	| "recents"
	| "recently-added"
	| "search-results"
	| "details-preview"
	| "palette-editor"
	| "background-editor"
	| "selection-mode"
	| "settings-help"
	| "activity-history"
	| "trash";

export type CatalogDensity = "large" | "comfortable" | "compact";
export type CatalogLayout = "grid" | "list";
export type CatalogSortKey =
	| "default"
	| "name"
	| "nameDesc"
	| "updatedAt"
	| "updatedAtOld"
	| "createdAt"
	| "createdAtOld"
	| "lastUsedAt"
	| "lastUsedAtOld";

/** Filter dimensions the catalog repository actually supports (CatalogQuery). */
export type CatalogFilterField = "favoritesOnly" | "recentsOnly";
export type ModifiedWithinDays = 1 | 7 | 30 | null;

/**
 * Activity History filter dimensions. Literals mirror persistence ActivityEvent
 * unions without importing it (persistence/types imports this module).
 */
export type ActivityResultFilter = "all" | "success" | "partial" | "failed" | "cancelled";
export type ActivitySourceFilter = "all" | "ui" | "import" | "restore" | "migration" | "system";
export type ActivityRecordKindFilter = "all" | "palette" | "background";
export type ActivityPeriodFilter = "all" | "24h" | "7d" | "30d";

export interface ActivityFilterPatch {
	readonly result?: ActivityResultFilter;
	readonly source?: ActivitySourceFilter;
	readonly operation?: string;
	readonly recordKind?: ActivityRecordKindFilter;
	readonly period?: ActivityPeriodFilter;
}

/** Discrete preview zoom steps — bounded, conservative, no arbitrary range. */
export const PREVIEW_SCALES = [0.5, 0.75, 1, 1.5, 2] as const;
export type PreviewScale = (typeof PREVIEW_SCALES)[number];

/**
 * Built-in preview sample documents — fixed, bounded sequence; the preview
 * screen renders one of these instead of fake placeholder buttons.
 */
export const PREVIEW_EXAMPLES = [
	"esds-full",
	"esds-headings",
	"esds-callouts",
	"esds-blank",
] as const;
export type PreviewExampleId = (typeof PREVIEW_EXAMPLES)[number];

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
	readonly filterPanelOpen: boolean;
	readonly filterFavoritesOnly: boolean;
	readonly filterRecentsOnly: boolean;
	readonly filterModifiedWithinDays: ModifiedWithinDays;
	readonly filterModifiedFromMs: number | null;
	readonly filterModifiedToMs: number | null;
	readonly validationDetailsOpen: boolean;
	readonly previewScale: PreviewScale;
	readonly previewExampleId: PreviewExampleId;
	readonly activityResultFilter: ActivityResultFilter;
	readonly activitySourceFilter: ActivitySourceFilter;
	readonly activityOperationFilter: string;
	readonly activityRecordKindFilter: ActivityRecordKindFilter;
	readonly activityPeriodFilter: ActivityPeriodFilter;
	readonly activityEventId: string | null;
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
		filterPanelOpen: false,
		filterFavoritesOnly: false,
		filterRecentsOnly: false,
		filterModifiedWithinDays: null,
		filterModifiedFromMs: null,
		filterModifiedToMs: null,
		validationDetailsOpen: false,
		previewScale: 1,
		previewExampleId: "esds-full",
		activityResultFilter: "all",
		activitySourceFilter: "all",
		activityOperationFilter: "",
		activityRecordKindFilter: "all",
		activityPeriodFilter: "all",
		activityEventId: null,
		focusReturnKey: null,
		renderGeneration: 0,
		searchFocusRevision: 0,
	};
}

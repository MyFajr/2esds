import {
	createInitialNavigationState,
	type ActivityFilterPatch,
	type CatalogDensity,
	type CatalogFilterField,
	type CatalogLayout,
	type CatalogSortKey,
	type LibraryKind,
	type NavigationDestination,
	type NavigationState,
	type PreviewExampleId,
	type PreviewScale,
	PREVIEW_EXAMPLES,
} from "./types";

/**
 * Ephemeral navigation state for the plugin-owned view.
 * Preferences persistence is Stage 7 — not written here.
 */
export class NavigationController {
	private state: NavigationState = createInitialNavigationState();
	private readonly listeners = new Set<(state: NavigationState) => void>();
	/** Bounded LIFO of previous destinations (excludes current). */
	private history: NavigationDestination[] = [];
	private static readonly MAX_HISTORY = 32;

	getState(): NavigationState {
		return this.state;
	}

	/** Bump generation so in-flight async work can detect staleness. */
	nextRenderGeneration(): number {
		this.state = {
			...this.state,
			renderGeneration: this.state.renderGeneration + 1,
		};
		return this.state.renderGeneration;
	}

	isStale(generation: number): boolean {
		return generation !== this.state.renderGeneration;
	}

	subscribe(listener: (state: NavigationState) => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	navigate(
		destination: NavigationDestination,
		options: {
			libraryKind?: LibraryKind | null;
			categoryId?: string | null;
			queryText?: string;
			retainReturn?: boolean;
			focusReturnKey?: string | null;
			editorDraftId?: string | null;
			focusedItemId?: string | null;
		} = {},
	): void {
		const prev = this.state;
		const libraryKind =
			options.libraryKind !== undefined
				? options.libraryKind
				: this.inferLibrary(destination, prev);
		const queryText = options.queryText !== undefined ? options.queryText : prev.queryText;
		const queryChanged = queryText !== prev.queryText;
		const categoryId = options.categoryId !== undefined ? options.categoryId : prev.categoryId;
		const categoryChanged =
			options.categoryId !== undefined && options.categoryId !== prev.categoryId;
		if (destination !== prev.destination) {
			this.history.push(prev.destination);
			if (this.history.length > NavigationController.MAX_HISTORY) {
				this.history.shift();
			}
		}
		this.state = {
			...prev,
			destination,
			libraryKind,
			categoryId,
			queryText,
			queryRevision: queryChanged ? prev.queryRevision + 1 : prev.queryRevision,
			pageIndex: categoryChanged ? 0 : prev.pageIndex,
			returnDestination: options.retainReturn ? prev.destination : prev.returnDestination,
			focusReturnKey:
				options.focusReturnKey !== undefined ? options.focusReturnKey : prev.focusReturnKey,
			editorDraftId:
				options.editorDraftId !== undefined ? options.editorDraftId : prev.editorDraftId,
			focusedItemId:
				options.focusedItemId !== undefined ? options.focusedItemId : prev.focusedItemId,
			overlayId: null,
			renderGeneration: prev.renderGeneration + 1,
		};
		this.emit();
	}

	/**
	 * Back/Close from editor: stay is the safe default when draftDirty is true.
	 */
	requestExitEditor(draftDirty: boolean, force = false): "stayed" | "left" {
		if (draftDirty && !force) return "stayed";
		this.state = {
			...this.state,
			editorDraftId: null,
		};
		const left = this.goBack();
		return left ? "left" : "stayed";
	}

	goBack(): boolean {
		let target: NavigationDestination | null = this.state.returnDestination;
		if (target) {
			const histIdx = this.history.lastIndexOf(target);
			if (histIdx >= 0) this.history.splice(histIdx, 1);
		} else if (this.history.length > 0) {
			target = this.history.pop() ?? null;
		}
		if (!target) {
			if (this.state.destination === "library-home") {
				return true;
			}
			target = "library-home";
		}
		this.state = {
			...this.state,
			destination: target,
			returnDestination: null,
			editorDraftId: null,
			overlayId: null,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
		return true;
	}

	requestSearchFocus(): void {
		this.state = {
			...this.state,
			searchFocusRevision: this.state.searchFocusRevision + 1,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setQuery(queryText: string): void {
		if (queryText === this.state.queryText) return;
		this.state = {
			...this.state,
			queryText,
			queryRevision: this.state.queryRevision + 1,
			scrollAnchor: null,
			pageIndex: 0,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setSortKey(sortKey: CatalogSortKey): void {
		if (sortKey === this.state.sortKey) return;
		this.state = {
			...this.state,
			sortKey,
			pageIndex: 0,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setDensity(density: CatalogDensity): void {
		if (density === this.state.density) return;
		this.state = { ...this.state, density, renderGeneration: this.state.renderGeneration + 1 };
		this.emit();
	}

	setLayout(layout: CatalogLayout): void {
		if (layout === this.state.layout) return;
		this.state = { ...this.state, layout, renderGeneration: this.state.renderGeneration + 1 };
		this.emit();
	}

	setFocusedItem(focusedItemId: string | null): void {
		if (focusedItemId === this.state.focusedItemId) return;
		this.state = {
			...this.state,
			focusedItemId,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setPageIndex(pageIndex: number): void {
		const next = Math.max(0, pageIndex);
		if (next === this.state.pageIndex) return;
		this.state = {
			...this.state,
			pageIndex: next,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	toggleMetadata(): void {
		this.state = {
			...this.state,
			showMetadata: !this.state.showMetadata,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	/** Returns the new panel visibility. */
	toggleFilterPanel(): boolean {
		const filterPanelOpen = !this.state.filterPanelOpen;
		this.state = {
			...this.state,
			filterPanelOpen,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
		return filterPanelOpen;
	}

	setFilter(field: CatalogFilterField, value: boolean): void {
		const key = field === "favoritesOnly" ? "filterFavoritesOnly" : "filterRecentsOnly";
		if (this.state[key] === value) return;
		this.state = {
			...this.state,
			[key]: value,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setModifiedWithinDays(days: 1 | 7 | 30 | null): void {
		if (this.state.filterModifiedWithinDays === days && days !== null) return;
		this.state = {
			...this.state,
			filterModifiedWithinDays: days,
			filterModifiedFromMs: null,
			filterModifiedToMs: null,
			pageIndex: 0,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	/** Custom absolute date range; clears relative presets (mutually exclusive). */
	setCustomModifiedRange(fromMs: number | null, toMs: number | null): void {
		this.state = {
			...this.state,
			filterModifiedWithinDays: null,
			filterModifiedFromMs: fromMs,
			filterModifiedToMs: toMs,
			pageIndex: 0,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	resetFilters(): void {
		if (
			!this.state.filterFavoritesOnly &&
			!this.state.filterRecentsOnly &&
			this.state.filterModifiedWithinDays === null &&
			this.state.filterModifiedFromMs === null &&
			this.state.filterModifiedToMs === null
		)
			return;
		this.state = {
			...this.state,
			filterFavoritesOnly: false,
			filterRecentsOnly: false,
			filterModifiedWithinDays: null,
			filterModifiedFromMs: null,
			filterModifiedToMs: null,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	/** Open/close a view overlay (event details, versions, reports) on the current destination. */
	setOverlay(overlayId: string | null): void {
		if (overlayId === this.state.overlayId) return;
		this.state = {
			...this.state,
			overlayId,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setActivityFilters(patch: ActivityFilterPatch): void {
		const next = {
			...(patch.result !== undefined ? { activityResultFilter: patch.result } : {}),
			...(patch.source !== undefined ? { activitySourceFilter: patch.source } : {}),
			...(patch.operation !== undefined ? { activityOperationFilter: patch.operation } : {}),
			...(patch.recordKind !== undefined
				? { activityRecordKindFilter: patch.recordKind }
				: {}),
			...(patch.period !== undefined ? { activityPeriodFilter: patch.period } : {}),
		};
		const changed = Object.entries(next).some(
			([key, value]) => this.state[key as keyof NavigationState] !== value,
		);
		if (!changed) return;
		this.state = {
			...this.state,
			...next,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	setActivityEventId(activityEventId: string | null): void {
		if (activityEventId === this.state.activityEventId) return;
		this.state = {
			...this.state,
			activityEventId,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	/** Returns the new details visibility. */
	toggleValidationDetails(): boolean {
		const validationDetailsOpen = !this.state.validationDetailsOpen;
		this.state = {
			...this.state,
			validationDetailsOpen,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
		return validationDetailsOpen;
	}

	setPreviewExample(id: PreviewExampleId): void {
		if (id === this.state.previewExampleId) return;
		this.state = {
			...this.state,
			previewExampleId: id,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	/** Cycle the built-in preview samples; returns the selected example id. */
	cyclePreviewExample(delta: number): PreviewExampleId {
		const index = PREVIEW_EXAMPLES.indexOf(this.state.previewExampleId);
		const count = PREVIEW_EXAMPLES.length;
		const next = PREVIEW_EXAMPLES[(index + (delta % count) + count) % count]!;
		this.setPreviewExample(next);
		return next;
	}

	setPreviewScale(scale: PreviewScale): void {
		if (scale === this.state.previewScale) return;
		this.state = {
			...this.state,
			previewScale: scale,
			renderGeneration: this.state.renderGeneration + 1,
		};
		this.emit();
	}

	private inferLibrary(
		destination: NavigationDestination,
		prev: NavigationState,
	): LibraryKind | null {
		if (destination === "palette-library" || destination === "palette-editor") return "palette";
		if (destination === "background-library" || destination === "background-editor")
			return "background";
		if (destination === "library-home") return null;
		return prev.libraryKind;
	}

	private emit(): void {
		const snapshot = this.state;
		for (const listener of this.listeners) listener(snapshot);
	}
}

import {
	createInitialNavigationState,
	type LibraryKind,
	type NavigationDestination,
	type NavigationState,
} from "./types";

/**
 * Ephemeral navigation state for the plugin-owned view.
 * Preferences persistence is Stage 7 — not written here.
 */
export class NavigationController {
	private state: NavigationState = createInitialNavigationState();
	private readonly listeners = new Set<(state: NavigationState) => void>();

	getState(): NavigationState {
		return this.state;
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
		} = {},
	): void {
		const prev = this.state;
		const libraryKind =
			options.libraryKind !== undefined
				? options.libraryKind
				: this.inferLibrary(destination, prev);
		const queryText = options.queryText !== undefined ? options.queryText : prev.queryText;
		const queryChanged = queryText !== prev.queryText;
		this.state = {
			...prev,
			destination,
			libraryKind,
			categoryId: options.categoryId !== undefined ? options.categoryId : prev.categoryId,
			queryText,
			queryRevision: queryChanged ? prev.queryRevision + 1 : prev.queryRevision,
			returnDestination: options.retainReturn ? prev.destination : prev.returnDestination,
			focusReturnKey:
				options.focusReturnKey !== undefined ? options.focusReturnKey : prev.focusReturnKey,
			editorDraftId:
				options.editorDraftId !== undefined ? options.editorDraftId : prev.editorDraftId,
			overlayId: null,
		};
		this.emit();
	}

	/**
	 * Back/Close from editor: stay is the safe default when draftDirty is true.
	 * Caller supplies draftDirty from EditorSession.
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
		const ret = this.state.returnDestination;
		if (!ret) return false;
		this.state = {
			...this.state,
			destination: ret,
			returnDestination: null,
			editorDraftId: null,
			overlayId: null,
		};
		this.emit();
		return true;
	}

	setQuery(queryText: string): void {
		if (queryText === this.state.queryText) return;
		this.state = {
			...this.state,
			queryText,
			queryRevision: this.state.queryRevision + 1,
			scrollAnchor: null,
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

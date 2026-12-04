import type { ActionDispatcher } from "../actions/dispatcher";
import type { MemoryCatalogRepository } from "../catalogs/memory-catalog-repository";
import type { EditorSession } from "../editors/editor-session";
import type { SelectionModel } from "../selection/selection-model";
import type { NavigationController } from "./navigation-controller";

export function registerNavigationActions(
	dispatcher: ActionDispatcher,
	navigation: NavigationController,
	catalogs: MemoryCatalogRepository,
	selection: SelectionModel,
	editors: EditorSession,
): void {
	dispatcher.register("esds.open_home", () => {
		navigation.navigate("library-home", { libraryKind: null });
		return { tone: "neutral", message: "Library Home" };
	});
	dispatcher.register("esds.open_palette_library", () => {
		navigation.navigate("palette-library", { libraryKind: "palette" });
		return { tone: "neutral", message: "Palette Library" };
	});
	dispatcher.register("esds.open_background_library", () => {
		navigation.navigate("background-library", { libraryKind: "background" });
		return { tone: "neutral", message: "Background Library" };
	});
	dispatcher.register("esds.open_palette_editor", () => {
		editors.open("palette", "palette-draft");
		navigation.navigate("palette-editor", {
			libraryKind: "palette",
			retainReturn: true,
			editorDraftId: "palette-draft",
		});
		return { tone: "neutral", message: "Palette Editor" };
	});
	dispatcher.register("esds.open_background_editor", () => {
		editors.open("background", "background-draft");
		navigation.navigate("background-editor", {
			libraryKind: "background",
			retainReturn: true,
			editorDraftId: "background-draft",
		});
		return { tone: "neutral", message: "Background Editor" };
	});
	dispatcher.register("esds.navigate_back", () => {
		const ok = navigation.goBack();
		return {
			tone: ok ? "neutral" : "warning",
			message: ok ? "Back" : "No return destination",
		};
	});
	dispatcher.register("esds.clear_selection", () => {
		selection.clear();
		return { tone: "success", message: "Selection cleared" };
	});
	dispatcher.register("esds.select_all_query", () => {
		const state = navigation.getState();
		const kind = state.libraryKind;
		if (!kind) {
			return { tone: "warning", message: "Open a library before select-all" };
		}
		const page = catalogs.query({
			libraryKind: kind,
			queryText: state.queryText,
			categoryId: state.categoryId,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10_000,
		});
		selection.selectAllQuery(
			kind,
			{
				queryText: state.queryText,
				queryRevision: page.queryRevision,
				categoryId: state.categoryId,
			},
			page.items.map((item) => item.ref.id),
		);
		return {
			tone: "success",
			message: `Selected ${page.totalCount} items in query snapshot`,
		};
	});
	dispatcher.register("esds.apply_preview", () => {
		const draft = editors.getDraft();
		if (!draft || draft.errors.length > 0) {
			return { tone: "warning", message: "Draft invalid — preview not applied" };
		}
		// Session-only signal; Stage 4 StyleSession apply remains separate.
		return { tone: "success", message: `Preview ready for ${draft.kind} "${draft.name}"` };
	});
}

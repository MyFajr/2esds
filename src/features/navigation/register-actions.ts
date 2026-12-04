import type { ActionDispatcher } from "../actions/dispatcher";
import type { ActionId } from "../actions/types";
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
	const reg = (id: ActionId, fn: Parameters<ActionDispatcher["register"]>[1]) => {
		dispatcher.register(id, fn);
	};

	reg("action.library.open.palette", () => {
		navigation.navigate("palette-library", { libraryKind: "palette" });
		return { tone: "neutral", message: "Palette Library", profile: "NAV" };
	});
	reg("action.library.open.background", () => {
		navigation.navigate("background-library", { libraryKind: "background" });
		return { tone: "neutral", message: "Background Library", profile: "NAV" };
	});
	reg("action.library.open.favorites", () => {
		navigation.navigate("favorites", { retainReturn: true });
		return { tone: "neutral", message: "Favorites", profile: "NAV" };
	});
	reg("action.library.open.recents", () => {
		navigation.navigate("recents", { retainReturn: true });
		return { tone: "neutral", message: "Recents", profile: "NAV" };
	});
	reg("action.library.open.categories", () => {
		navigation.navigate("category", { retainReturn: true });
		return { tone: "neutral", message: "Categories", profile: "NAV" };
	});
	reg("action.library.open.settings", () => {
		navigation.navigate("settings-help", { retainReturn: true });
		return { tone: "neutral", message: "Settings", profile: "NAV" };
	});
	reg("action.library.open.help", () => {
		navigation.navigate("settings-help", { retainReturn: true });
		return { tone: "neutral", message: "Help", profile: "NAV" };
	});
	reg("action.library.refresh", () => ({
		tone: "success",
		message: "Library refreshed (in-memory)",
		profile: "READ",
	}));
	reg("action.search.query", (_id, _ctx) => {
		// Query text is applied via NavigationController.setQuery from the field.
		return { tone: "neutral", message: "Search applied", profile: "READ" };
	});
	reg("action.search.clear", () => {
		navigation.setQuery("");
		return { tone: "success", message: "Search cleared", profile: "READ" };
	});
	reg("action.object.create", () => {
		const kind = navigation.getState().libraryKind ?? "palette";
		if (kind === "palette") {
			editors.open("palette", "palette-draft");
			navigation.navigate("palette-editor", {
				libraryKind: "palette",
				retainReturn: true,
				editorDraftId: "palette-draft",
			});
		} else {
			editors.open("background", "background-draft");
			navigation.navigate("background-editor", {
				libraryKind: "background",
				retainReturn: true,
				editorDraftId: "background-draft",
			});
		}
		return { tone: "neutral", message: "Editor opened", profile: "EDIT" };
	});
	reg("action.object.edit", () => {
		const kind = navigation.getState().libraryKind ?? "palette";
		editors.open(kind, `${kind}-draft`);
		navigation.navigate(kind === "palette" ? "palette-editor" : "background-editor", {
			libraryKind: kind,
			retainReturn: true,
			editorDraftId: `${kind}-draft`,
		});
		return { tone: "neutral", message: "Edit", profile: "EDIT" };
	});
	reg("action.editor.exit", () => {
		editors.close();
		navigation.goBack();
		return { tone: "neutral", message: "Editor closed", profile: "NAV" };
	});
	reg("action.editor.discard", () => {
		editors.close();
		return { tone: "success", message: "Draft discarded", profile: "EDIT" };
	});
	reg("action.editor.validate", () => {
		const draft = editors.getDraft();
		if (!draft) return { tone: "warning", message: "No draft", profile: "EDIT" };
		return {
			tone: draft.errors.length ? "warning" : "success",
			message: draft.errors[0] ?? "Draft valid",
			profile: "EDIT",
		};
	});
	reg("action.editor.preview", () => {
		const draft = editors.getDraft();
		if (!draft || draft.errors.length > 0) {
			return { tone: "warning", message: "Draft invalid", profile: "VIEW" };
		}
		return {
			tone: "success",
			message: `Preview ready for ${draft.kind} "${draft.name}"`,
			profile: "VIEW",
		};
	});
	reg("action.palette.apply", () => {
		const draft = editors.getDraft();
		if (!draft || draft.kind !== "palette" || draft.errors.length > 0) {
			return { tone: "warning", message: "Palette draft not applicable", profile: "READ" };
		}
		return { tone: "success", message: "Palette preview apply (session)", profile: "READ" };
	});
	reg("action.background.apply", () => {
		const draft = editors.getDraft();
		if (!draft || draft.kind !== "background" || draft.errors.length > 0) {
			return { tone: "warning", message: "Background draft not applicable", profile: "READ" };
		}
		return { tone: "success", message: "Background preview apply (session)", profile: "READ" };
	});
	reg("action.selection.clear", () => {
		selection.clear();
		return { tone: "success", message: "Selection cleared", profile: "BULK" };
	});
	reg("action.selection.select-all-results", () => {
		const state = navigation.getState();
		const kind = state.libraryKind;
		if (!kind) return { tone: "warning", message: "Open a library first", profile: "BULK" };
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
			message: `Selected ${page.totalCount} in query snapshot`,
			profile: "BULK",
		};
	});
	reg("action.selection.enter", () => {
		navigation.navigate("selection-mode", { retainReturn: true });
		return { tone: "neutral", message: "Selection mode", profile: "NAV" };
	});
	reg("action.selection.exit", () => {
		selection.clear();
		navigation.goBack();
		return { tone: "neutral", message: "Exit selection", profile: "NAV" };
	});
	reg("action.selection.toggle-item", () => ({
		tone: "neutral",
		message: "Toggle item via catalog UI",
		profile: "TOGGLE",
	}));
	// G-09: canonical trash open; alias action.library.open.trash resolves here.
	reg("action.trash.open", () => ({
		tone: "warning",
		message: "Trash is Stage 7 — hidden in production UI",
		profile: "NAV",
	}));
}

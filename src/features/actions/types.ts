export type ActionId =
	| "esds.open_home"
	| "esds.open_palette_library"
	| "esds.open_background_library"
	| "esds.open_palette_editor"
	| "esds.open_background_editor"
	| "esds.apply_preview"
	| "esds.clear_selection"
	| "esds.select_all_query"
	| "esds.navigate_back";

export type FeedbackTone = "neutral" | "success" | "warning" | "danger";

export interface ActionFeedback {
	readonly tone: FeedbackTone;
	readonly message: string;
	readonly urgent?: boolean;
}

export interface ActionContext {
	readonly hasPaletteSelection: boolean;
	readonly hasBackgroundSelection: boolean;
	readonly canApplyPreview: boolean;
}

export interface ActionDefinition {
	readonly id: ActionId;
	readonly title: string;
	readonly capability: (ctx: ActionContext) => boolean;
}

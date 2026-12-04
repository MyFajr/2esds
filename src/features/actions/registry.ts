import type { ActionDefinition, ActionId } from "./types";

const ACTIONS: readonly ActionDefinition[] = [
	{ id: "esds.open_home", title: "Open 2ESDS Home", capability: () => true },
	{
		id: "esds.open_palette_library",
		title: "Open Palette Library",
		capability: () => true,
	},
	{
		id: "esds.open_background_library",
		title: "Open Background Library",
		capability: () => true,
	},
	{
		id: "esds.open_palette_editor",
		title: "Open Palette Editor",
		capability: () => true,
	},
	{
		id: "esds.open_background_editor",
		title: "Open Background Editor",
		capability: () => true,
	},
	{
		id: "esds.apply_preview",
		title: "Apply Preview",
		capability: (ctx) => ctx.canApplyPreview,
	},
	{
		id: "esds.clear_selection",
		title: "Clear Selection",
		capability: (ctx) => ctx.hasPaletteSelection || ctx.hasBackgroundSelection,
	},
	{
		id: "esds.select_all_query",
		title: "Select All in Query",
		capability: () => true,
	},
	{ id: "esds.navigate_back", title: "Back", capability: () => true },
];

export function listActions(): readonly ActionDefinition[] {
	return ACTIONS;
}

export function getAction(id: ActionId): ActionDefinition | undefined {
	return ACTIONS.find((action) => action.id === id);
}

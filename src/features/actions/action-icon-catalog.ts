/** Lucide icon names used by the action surface, checked against the 0.446.0 catalog. */
export const ACTION_ICON_CATALOG_VERSION = "lucide@0.446.0";

export const ACTION_ICON_IDS = [
	"palette",
	"image",
	"heart",
	"clock",
	"folder",
	"settings",
	"circle-help",
	"activity",
	"refresh-cw",
	"search",
	"arrow-up-down",
	"list-filter",
	"layout-grid",
	"list",
	"sliders-horizontal",
	"list-checks",
	"flip-horizontal",
	"x",
	"circle",
	"eye",
	"paintbrush",
	"circle-x",
	"star",
	"plus",
	"copy",
	"pencil",
	"folder-input",
	"trash-2",
	"braces",
	"tags",
	"folder-open",
	"grip-vertical",
	"git-merge",
	"pin",
	"eye-off",
	"save",
	"undo-2",
	"redo-2",
	"rotate-ccw",
	"shield-check",
	"clipboard-list",
	"log-out",
	"file-output",
	"folder-search",
	"file-up",
	"image-up",
	"package",
	"archive-restore",
	"database",
	"file-text",
	"arrow-left",
	"arrow-right",
	"zoom-in",
	"image-plus",
	"history",
] as const;

export type ActionIconId = (typeof ACTION_ICON_IDS)[number];

const ACTION_ICON_ID_SET: ReadonlySet<string> = new Set(ACTION_ICON_IDS);

export function isActionIconId(value: string): value is ActionIconId {
	return ACTION_ICON_ID_SET.has(value);
}

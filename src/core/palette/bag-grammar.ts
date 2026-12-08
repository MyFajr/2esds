/**
 * Shared closed grammars for palette token bags (Stage 4.3 / P0-C / P0-D).
 * Single source of truth consumed by the validator and by the CSS emitters so
 * accepted ranges can never drift between validation and emission.
 */

/** Per-section numeric token keys with closed ranges. */
export const NUMERIC_BAG_KEYS: Readonly<
	Record<string, Readonly<Record<string, readonly [number, number]>>>
> = {
	typography: {
		bodySize: [8, 48],
		titleSize: [8, 48],
		bodyWeight: [100, 900],
		headingWeight: [100, 900],
		bodyLineHeight: [0.5, 4],
		lineHeight: [0.5, 4],
		h1Size: [8, 96],
		h2Size: [8, 96],
		h3Size: [8, 96],
		h4Size: [8, 96],
		h5Size: [8, 96],
		h6Size: [8, 96],
	},
	borders: { radius: [0, 32] },
	spacing: { block: [0, 200] },
	structural: {
		h1Size: [8, 96],
		h2Size: [8, 96],
		h3Size: [8, 96],
		h4Size: [8, 96],
		h5Size: [8, 96],
		h6Size: [8, 96],
	},
};

/** Per-section keys whose values must be palette colors. */
export const COLOR_BAG_KEYS: Readonly<Record<string, readonly string[]>> = {
	surfaces: ["default", "background", "code"],
	borders: ["color", "default"],
	structural: ["codeBackground", "codeColor", "linkColor", "blockquoteBorder"],
	code: ["background", "color"],
	mermaid: ["background", "backgroundColor", "color", "foreground"],
};

/** Per-section keys whose values are plain font-family strings. */
export const STRING_BAG_KEYS: Readonly<Record<string, readonly string[]>> = {
	code: ["fontFamily"],
};

export const FONT_FAMILY_RE = /^[A-Za-z0-9 _,'"-]{1,80}$/;

export const BAG_SECTIONS = [
	"typography",
	"surfaces",
	"borders",
	"spacing",
	"structural",
	"code",
	"mermaid",
] as const;

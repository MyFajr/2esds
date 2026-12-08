/**
 * Structural CSS slots (Stage 4.3) — H1–H6, code, tables, lists, blockquote,
 * links and separators. Standard Obsidian Callouts retain their native per-type styling.
 * Tokens come from palette optional sections when present; otherwise safe defaults
 * reference existing CSS variables only (no hard-coded brand colours beyond neutral fallbacks).
 */

const PREFIX = "--esds";

export type CssVariableMap = Readonly<Record<string, string>>;

/** Optional structural/token bags already validated as plain objects on the palette. */
export interface StructuralPaletteSections {
	readonly typography?: Readonly<Record<string, unknown>>;
	readonly surfaces?: Readonly<Record<string, unknown>>;
	readonly borders?: Readonly<Record<string, unknown>>;
	readonly spacing?: Readonly<Record<string, unknown>>;
	readonly callouts?: Readonly<Record<string, unknown>>;
	readonly structural?: Readonly<Record<string, unknown>>;
	readonly code?: Readonly<Record<string, unknown>>;
	readonly mermaid?: Readonly<Record<string, unknown>>;
}

function numToken(bag: Readonly<Record<string, unknown>> | undefined, key: string): number | null {
	if (!bag) return null;
	const v = bag[key];
	return typeof v === "number" && !Number.isNaN(v) ? v : null;
}

function strToken(bag: Readonly<Record<string, unknown>> | undefined, key: string): string | null {
	if (!bag) return null;
	const v = bag[key];
	return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * Extra CSS variables for structural slots (not semantic class IDs).
 */
export function buildStructuralCssVariables(sections: StructuralPaletteSections): CssVariableMap {
	const vars: Record<string, string> = {};
	const typo = sections.typography;
	const surfaces = sections.surfaces;
	const borders = sections.borders;
	const spacing = sections.spacing;
	const structural = sections.structural;

	const bodySize = numToken(typo, "bodySize");
	if (bodySize !== null) vars[`${PREFIX}-type-body-size`] = `${bodySize}px`;
	const titleSize = numToken(typo, "titleSize");
	if (titleSize !== null) vars[`${PREFIX}-type-title-size`] = `${titleSize}px`;
	const headingWeight = numToken(typo, "headingWeight");
	if (headingWeight !== null) vars[`${PREFIX}-type-heading-weight`] = String(headingWeight);
	const bodyLine = numToken(typo, "bodyLineHeight") ?? numToken(typo, "lineHeight");
	if (bodyLine !== null) vars[`${PREFIX}-type-body-line`] = String(bodyLine);

	const surface = strToken(surfaces, "default") ?? strToken(surfaces, "background");
	if (surface) vars[`${PREFIX}-surface-default`] = surface;

	const borderColor = strToken(borders, "color") ?? strToken(borders, "default");
	if (borderColor) vars[`${PREFIX}-border-color`] = borderColor;
	const radius = numToken(borders, "radius");
	if (radius !== null) vars[`${PREFIX}-border-radius`] = `${radius}px`;

	const gap = numToken(spacing, "block");
	if (gap !== null) vars[`${PREFIX}-space-block`] = `${gap}px`;

	// Structural overrides if schema provides them
	for (const level of [1, 2, 3, 4, 5, 6] as const) {
		const key = `h${level}Size`;
		const size = numToken(structural, key) ?? numToken(typo, key);
		if (size !== null) vars[`${PREFIX}-heading-h${level}-size`] = `${size}px`;
	}

	const codeBag = sections.code;
	const codeBg =
		strToken(codeBag, "background") ??
		strToken(structural, "codeBackground") ??
		strToken(surfaces, "code");
	if (codeBg) vars[`${PREFIX}-code-bg`] = codeBg;
	const codeFg = strToken(codeBag, "color") ?? strToken(structural, "codeColor");
	if (codeFg) vars[`${PREFIX}-code-fg`] = codeFg;
	const codeFont = strToken(codeBag, "fontFamily");
	if (codeFont) vars[`${PREFIX}-code-font`] = codeFont;

	const mermaid = sections.mermaid;
	const mermaidBg = strToken(mermaid, "background") ?? strToken(mermaid, "backgroundColor");
	if (mermaidBg) vars[`${PREFIX}-mermaid-bg`] = mermaidBg;
	const mermaidFg = strToken(mermaid, "color") ?? strToken(mermaid, "foreground");
	if (mermaidFg) vars[`${PREFIX}-mermaid-fg`] = mermaidFg;

	const linkColor = strToken(structural, "linkColor");
	if (linkColor) vars[`${PREFIX}-link-color`] = linkColor;

	const quoteBorder = strToken(structural, "blockquoteBorder") ?? borderColor;
	if (quoteBorder) vars[`${PREFIX}-blockquote-border`] = quoteBorder;

	return vars;
}

/**
 * Scoped structural rules under the ESDS root. Selectors are always prefixed
 * with the scope — never global h1/p/table alone.
 */
export function buildStructuralClassRules(scopeSelector: string): string {
	const s = scopeSelector;
	const rules: string[] = [
		// Headings — size vars optional; weight from token when set
		`${s} h1{font-size:var(${PREFIX}-heading-h1-size,var(${PREFIX}-type-title-size,2em));font-weight:var(${PREFIX}-type-heading-weight,700);}`,
		`${s} h2{font-size:var(${PREFIX}-heading-h2-size,1.6em);font-weight:var(${PREFIX}-type-heading-weight,700);}`,
		`${s} h3{font-size:var(${PREFIX}-heading-h3-size,1.35em);font-weight:var(${PREFIX}-type-heading-weight,700);}`,
		`${s} h4{font-size:var(${PREFIX}-heading-h4-size,1.2em);font-weight:var(${PREFIX}-type-heading-weight,600);}`,
		`${s} h5{font-size:var(${PREFIX}-heading-h5-size,1.1em);font-weight:var(${PREFIX}-type-heading-weight,600);}`,
		`${s} h6{font-size:var(${PREFIX}-heading-h6-size,1em);font-weight:var(${PREFIX}-type-heading-weight,600);}`,
		// Inline / fenced code — no table cell fills
		`${s} code{background:var(${PREFIX}-code-bg,transparent);color:var(${PREFIX}-code-fg,inherit);font-family:var(${PREFIX}-code-font,inherit);}`,
		`${s} pre{background:var(${PREFIX}-code-bg,transparent);}`,
		`${s} pre code{background:transparent;}`,
		// Mermaid host — surrounding chrome only; diagram internals stay native
		`${s} .mermaid{background:var(${PREFIX}-mermaid-bg,transparent);color:var(${PREFIX}-mermaid-fg,inherit);}`,
		// Tables: text only, no cell background fills
		`${s} table{border-color:var(${PREFIX}-border-color,currentColor);}`,
		`${s} th,${s} td{border-color:var(${PREFIX}-border-color,currentColor);}`,
		// Lists
		`${s} ul,${s} ol{padding-left:var(${PREFIX}-space-block,1.5em);}`,
		// Blockquote
		`${s} blockquote{border-left:3px solid var(${PREFIX}-blockquote-border,var(${PREFIX}-border-color,currentColor));}`,
		// Links + focus (theme-invariant palette colour when set)
		`${s} a{color:var(${PREFIX}-link-color,inherit);}`,
		`${s} a:hover{text-decoration:underline;}`,
		`${s} a:focus-visible{outline:2px solid var(${PREFIX}-link-color,currentColor);outline-offset:2px;}`,
		// Body rhythm
		`${s} p{font-size:var(${PREFIX}-type-body-size,inherit);line-height:var(${PREFIX}-type-body-line,1.55);}`,
		// Task lists — no custom checkbox chrome that fights Obsidian
		`${s} ul.contains-task-list{padding-left:var(${PREFIX}-space-block,1.5em);}`,
		`${s} li.task-list-item{list-style:none;}`,
		// Horizontal rule
		`${s} hr{border-color:var(${PREFIX}-border-color,currentColor);}`,
		// Images / embeds — overflow safe on narrow screens
		`${s} img,${s} video{max-width:100%;height:auto;}`,
		`${s} .internal-embed{max-width:100%;}`,
	];
	rules.push(
		`@media (prefers-reduced-motion:reduce){${s} *{animation:none!important;transition:none!important;}}`,
	);
	return rules.join("");
}

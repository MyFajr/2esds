/**
 * Callout v1.2 CSS renderer (P0-A, ADR-013).
 *
 * Emits the full typed contract: independent roles (accent, surface, body,
 * title, icon, border, links/interactive), optional header/content surfaces
 * with separator, border none/all/logical sides, radius with corners,
 * transparent/solid/alpha/gradient surfaces with mandatory solid fallback,
 * structured shadows/glow only, typography/spacing, icon tokens (hide, color,
 * size, opacity, validated built-in Lucide ID only), nested multi-level,
 * focus-visible/hover, RTL via logical properties, narrow width, wrapping.
 *
 * Native fold behavior is owned by the host: no `.is-collapsed` display rule
 * is emitted (ADR-013). No transitions/animations are emitted, so the global
 * reduced-motion contract remains authoritative.
 */

import { parseColorToRgba, serializeCssColor, type RgbaColor } from "../palette/color";
import type { SemanticClassId } from "../semantic-classes/ids";
import type { SemanticStyleEntry } from "./types";
import { CALLOUT_ALIAS_TO_FAMILY, CALLOUT_FAMILIES, type CalloutFamily } from "./callout-families";
import { serializeCalloutColorForHost, type CalloutColorHostDecision } from "./callout-color";
import type {
	CalloutBorderSide,
	CalloutContract,
	CalloutFamilyStyle,
	CalloutSurface,
} from "./callout-contract";
import { resolveFamilyStyle } from "./callout-contract";

const ROLE_FALLBACK: Readonly<Record<CalloutFamily, SemanticClassId>> = {
	note: "st-no",
	info: "st-im",
	tip: "st-im",
	warning: "st-wa",
	danger: "st-da",
	success: "st-su",
	question: "st-qu",
	example: "st-ex",
	quote: "st-qt",
	abstract: "st-su",
	bug: "st-da",
	todo: "st-td",
};

const TIP_FALLBACKS: readonly SemanticClassId[] = ["st-im", "st-no", "st-ac"];

export interface CalloutRenderInput {
	readonly contract: CalloutContract;
	readonly semanticStyles?: Readonly<Partial<Record<SemanticClassId, SemanticStyleEntry>>>;
	readonly hostDecision: CalloutColorHostDecision;
}

function roleAccent(
	family: CalloutFamily,
	semanticStyles: CalloutRenderInput["semanticStyles"],
): string | null {
	if (!semanticStyles) return null;
	const candidates = family === "tip" ? TIP_FALLBACKS : [ROLE_FALLBACK[family]];
	for (const id of candidates) {
		const entry = semanticStyles[id];
		if (entry?.color && parseColorToRgba(entry.color)) return entry.color;
	}
	return null;
}

function cssColorOf(value: string, alphaOverride?: number): string | null {
	const rgba = parseColorToRgba(value);
	if (rgba === null) return null;
	if (alphaOverride === undefined) return serializeCssColor(rgba);
	return serializeCssColor({ ...rgba, a: alphaOverride });
}

/** All aliases (including the canonical name) that map to the family. */
function aliasesOf(family: CalloutFamily): readonly string[] {
	const list: string[] = [];
	for (const [alias, mapped] of Object.entries(CALLOUT_ALIAS_TO_FAMILY)) {
		if (mapped === family) list.push(alias);
	}
	return list.length > 0 ? list : [family];
}

function scopedGroup(scope: string, family: CalloutFamily): string {
	const inner = aliasesOf(family)
		.map((a) => `[data-callout="${a}" i]`)
		.join(",");
	return `${scope} .callout:is(${inner})`;
}

function surfaceBackground(surface: CalloutSurface): string {
	switch (surface.type) {
		case "transparent":
			return "background:transparent;";
		case "solid":
			return `background:${surface.color};`;
		case "alpha": {
			const c = cssColorOf(surface.color, surface.alpha);
			return c === null ? "" : `background:${c};`;
		}
		case "gradient": {
			const stops = surface.stops
				.map((s) => {
					const color = cssColorOf(s.color);
					if (color === null) return null;
					return s.positionPct === undefined ? color : `${color} ${s.positionPct}%`;
				})
				.filter((s): s is string => s !== null)
				.join(", ");
			if (stops === "") return `background:${surface.fallback};`;
			return `background:${surface.fallback};background:linear-gradient(${surface.angleDeg}deg, ${stops});`;
		}
	}
}

/** Compose one side line: per-side fields win, shared border fields fill gaps. */
function sideLine(
	border: NonNullable<CalloutFamilyStyle["border"]>,
	sideValue: boolean | CalloutBorderSide | undefined,
	accentRgba: RgbaColor | null,
): string | null {
	const width =
		(typeof sideValue === "object" && sideValue !== null ? sideValue.widthPx : undefined) ??
		border.widthPx ??
		1;
	const lineStyle =
		(typeof sideValue === "object" && sideValue !== null ? sideValue.style : undefined) ??
		border.style ??
		"solid";
	const opacity =
		(typeof sideValue === "object" && sideValue !== null ? sideValue.opacity : undefined) ??
		border.opacity;
	const rawColor =
		typeof sideValue === "object" && sideValue !== null ? sideValue.color : undefined;
	const colorCss =
		rawColor !== undefined
			? cssColorOf(rawColor, opacity)
			: border.color !== undefined
				? cssColorOf(border.color, opacity)
				: accentRgba === null
					? null
					: cssColorOf(`rgb(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b})`, opacity);
	if (colorCss === null) return null;
	return `${width}px ${lineStyle} ${colorCss}`;
}

function borderDeclaration(style: CalloutFamilyStyle, accentRgba: RgbaColor | null): string | null {
	const border = style.border;
	if (border === undefined) {
		if (accentRgba === null) return null;
		return `border:1px solid rgba(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b},0.45);`;
	}
	const mode = border.mode ?? "all";
	if (mode === "none") return "border:none;";
	const sharedLine = sideLine(border, undefined, accentRgba);
	if (mode === "logical") {
		const parts: string[] = [];
		const start = border.start ?? true;
		const end = border.end ?? false;
		if (start) {
			const line = sideLine(border, start, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-inline-start:${line};`);
		}
		if (end) {
			const line = sideLine(border, end, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-inline-end:${line};`);
		}
		if (parts.length === 0) return "border:none;";
		return parts.join("");
	}
	if (mode === "sides") {
		const parts: string[] = [];
		if (border.top) {
			const line = sideLine(border, border.top, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-block-start:${line};`);
		}
		if (border.bottom) {
			const line = sideLine(border, border.bottom, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-block-end:${line};`);
		}
		if (border.start) {
			const line = sideLine(border, border.start, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-inline-start:${line};`);
		}
		if (border.end) {
			const line = sideLine(border, border.end, accentRgba) ?? sharedLine;
			if (line !== null) parts.push(`border-inline-end:${line};`);
		}
		if (parts.length === 0) return "border:none;";
		return parts.join("");
	}
	return `border:${sharedLine};`;
}

function radiusDeclaration(style: CalloutFamilyStyle): string {
	const radius = style.radius;
	if (radius === undefined) return "border-radius:0.5rem;";
	if (radius.px !== undefined) return `border-radius:${radius.px}px;`;
	const corners = [
		radius.topLeftPx,
		radius.topRightPx,
		radius.bottomRightPx,
		radius.bottomLeftPx,
	];
	if (corners.every((c) => c === undefined)) return "border-radius:0.5rem;";
	const [tl, tr, br, bl] = corners.map((c) => `${c ?? 0}px`);
	return `border-radius:${tl} ${tr} ${br} ${bl};`;
}

function elevationDeclaration(
	style: CalloutFamilyStyle,
	accentRgba: RgbaColor | null,
): string | null {
	const layers: string[] = [];
	const shadow = style.shadow;
	if (shadow !== undefined) {
		const color = shadow.color ?? "rgba(0, 0, 0, 0.35)";
		const rgba = parseColorToRgba(color);
		const colorCss =
			rgba !== null
				? serializeCssColor({ ...rgba, a: Math.min(rgba.a, 1) })
				: "rgba(0, 0, 0, 0.35)";
		layers.push(
			`${shadow.inset === true ? "inset " : ""}${shadow.offsetX ?? 0}px ${shadow.offsetY ?? 0}px ${shadow.blurPx ?? 0}px ${shadow.spreadPx ?? 0}px ${colorCss}`,
		);
	}
	const glow = style.glow;
	if (glow !== undefined) {
		const glowColor =
			glow.color ??
			(accentRgba === null
				? "rgba(0, 0, 0, 0.5)"
				: `rgb(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b})`);
		const rgba = parseColorToRgba(glowColor);
		const opacity = glow.opacity ?? 0.5;
		const colorCss =
			rgba !== null
				? serializeCssColor({ ...rgba, a: rgba.a * opacity })
				: "rgba(0, 0, 0, 0.5)";
		layers.push(`0 0 ${glow.blurPx ?? 8}px ${colorCss}`);
	}
	if (layers.length === 0) return null;
	return `box-shadow:${layers.join(",")};`;
}

function paddingDeclaration(style: CalloutFamilyStyle): string | null {
	const spacing = style.spacing;
	if (spacing === undefined) return null;
	const parts: string[] = [];
	const x = spacing.paddingXPx;
	const y = spacing.paddingYPx;
	if (x !== undefined) parts.push("padding-inline:" + x + "px");
	if (y !== undefined) parts.push("padding-block:" + y + "px");
	if (spacing.marginBlockPx !== undefined) {
		parts.push("margin-block:" + spacing.marginBlockPx + "px");
	}
	if (parts.length === 0) return null;
	return parts.join(";") + ";";
}

function titleColorOf(style: CalloutFamilyStyle, accentRgba: RgbaColor | null): string | null {
	if (style.titleColor !== undefined) return style.titleColor;
	return accentRgba === null ? null : `rgb(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b})`;
}

/** Emit the full per-family and shared Callout v1.2 CSS. */
export function renderCalloutCss(scopeSelector: string, input: CalloutRenderInput): string {
	const rules: string[] = [];
	const { contract, semanticStyles, hostDecision } = input;

	for (const family of CALLOUT_FAMILIES) {
		const style = resolveFamilyStyle(contract, family);
		const group = scopedGroup(scopeSelector, family);
		const accentRaw = style.color ?? roleAccent(family, semanticStyles);
		const accentRgba = accentRaw === null ? null : parseColorToRgba(accentRaw);

		const head: string[] = [];
		if (accentRgba !== null) {
			head.push(`--callout-color:${serializeCalloutColorForHost(accentRgba, hostDecision)};`);
		}
		const surface = style.surface;
		if (surface !== undefined) {
			head.push(surfaceBackground(surface));
		} else if (accentRgba !== null) {
			head.push(`background:rgba(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b},0.08);`);
		}
		const border = borderDeclaration(style, accentRgba);
		if (border !== null) head.push(border);
		head.push(radiusDeclaration(style));
		const elevation = elevationDeclaration(style, accentRgba);
		if (elevation !== null) head.push(elevation);
		const padding = paddingDeclaration(style);
		if (padding !== null) head.push(padding);
		if (style.layout?.maxWidthPx !== undefined) {
			head.push(
				`width:100%;max-width:min(100%, ${style.layout.maxWidthPx}px);box-sizing:border-box;`,
			);
		}
		if (style.layout?.align === "center")
			head.push("margin-inline-start:auto;margin-inline-end:auto;");
		if (style.layout?.align === "start")
			head.push("margin-inline-start:0;margin-inline-end:auto;");
		if (style.layout?.align === "end")
			head.push("margin-inline-start:auto;margin-inline-end:0;");
		if (style.density === "compact") {
			head.push("padding-block:0.4rem;padding-inline:0.65rem;font-size:0.92em;");
		} else if (style.density === "spacious") {
			head.push("padding-block:1rem;padding-inline:1.25rem;");
		}
		if (style.icon?.lucideId !== undefined) {
			head.push(`--callout-icon:${style.icon.lucideId};`);
		}
		rules.push(`${group}{${head.join("")}}`);

		const title: string[] = [];
		const titleColor = titleColorOf(style, accentRgba);
		if (titleColor !== null) title.push(`color:${titleColor};`);
		title.push(`font-weight:${style.typography?.titleWeight ?? 600};`);
		if (style.typography?.titleSizePx !== undefined) {
			title.push(`font-size:${style.typography.titleSizePx}px;`);
		}
		if (style.headerSurface !== undefined) {
			title.push(surfaceBackground(style.headerSurface));
		}
		if (style.separatorColor !== undefined) {
			title.push(`border-block-end:1px solid ${style.separatorColor};`);
		}
		if (style.spacing?.titleGapPx !== undefined) {
			title.push(`gap:${style.spacing.titleGapPx}px;`);
		}
		if (style.typography?.titleAlign !== undefined) {
			title.push(
				`justify-content:${style.typography.titleAlign === "start" ? "flex-start" : style.typography.titleAlign === "end" ? "flex-end" : "center"};`,
			);
			title.push(`text-align:${style.typography.titleAlign};`);
		}
		if (style.spacing?.headerPaddingXPx !== undefined) {
			title.push(`padding-inline:${style.spacing.headerPaddingXPx}px;`);
		}
		if (style.spacing?.headerPaddingYPx !== undefined) {
			title.push(`padding-block:${style.spacing.headerPaddingYPx}px;`);
		}
		rules.push(`${group} .callout-title{${title.join("")}}`);

		if (style.icon !== undefined) {
			const icon: string[] = [];
			if (style.icon.hidden === true) icon.push("display:none;");
			if (style.icon.color !== undefined) icon.push(`color:${style.icon.color};`);
			if (style.icon.sizePx !== undefined)
				icon.push(`width:${style.icon.sizePx}px;height:${style.icon.sizePx}px;`);
			if (style.icon.opacity !== undefined) icon.push(`opacity:${style.icon.opacity};`);
			if (icon.length > 0)
				rules.push(`${group} .callout-title .callout-icon{${icon.join("")}}`);
		}

		const content: string[] = ["color:inherit;"];
		if (style.bodyColor !== undefined) content[0] = `color:${style.bodyColor};`;
		if (style.typography?.bodySizePx !== undefined) {
			content.push(`font-size:${style.typography.bodySizePx}px;`);
		}
		if (style.contentSurface !== undefined) {
			content.push(surfaceBackground(style.contentSurface));
		}
		if (style.spacing?.contentTopGapPx !== undefined) {
			content.push(`margin-block-start:${style.spacing.contentTopGapPx}px;`);
		}
		if (style.typography?.bodyLineHeight !== undefined) {
			content.push(`line-height:${style.typography.bodyLineHeight};`);
		}
		if (style.spacing?.contentPaddingXPx !== undefined) {
			content.push(`padding-inline:${style.spacing.contentPaddingXPx}px;`);
		}
		if (style.spacing?.contentPaddingYPx !== undefined) {
			content.push(`padding-block:${style.spacing.contentPaddingYPx}px;`);
		}
		rules.push(`${group} .callout-content{${content.join("")}}`);

		if (style.linkColor !== undefined) {
			rules.push(`${group} .callout-content a{color:${style.linkColor};}`);
		}
		const focusColor =
			style.linkColor ?? style.bodyColor ?? style.titleColor ?? accentRaw ?? "currentColor";
		rules.push(
			`${group} .callout-content :is(a,button,input,select,textarea,[role=button]):focus-visible{outline:2px solid ${focusColor};outline-offset:2px;}`,
		);
		rules.push(
			`${group} .callout-content a:hover{text-decoration:underline;text-underline-offset:0.15em;}`,
		);

		if (style.border?.mode !== "none" && (style.border !== undefined || accentRgba !== null)) {
			rules.push(
				`${group} .callout .callout{border-inline-start-width:2px;outline:1px solid currentColor;outline-offset:-1px;}`,
			);
			rules.push(
				`${group} .callout .callout .callout{border-inline-start-width:3px;outline-width:2px;}`,
			);
		}

		if (accentRgba !== null && style.border?.mode !== "none") {
			rules.push(
				`${group}:focus-visible{outline:2px solid rgb(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b});outline-offset:2px;}`,
			);
			const hoverColor =
				style.border?.color !== undefined
					? cssColorOf(style.border.color, style.border?.opacity ?? 1)
					: `rgb(${accentRgba.r}, ${accentRgba.g}, ${accentRgba.b})`;
			rules.push(`${group}:hover{border-color:${hoverColor};}`);
		}
	}

	rules.push(
		`${scopeSelector} .callout{width:100%;max-width:100%;box-sizing:border-box;padding:0.75rem 1rem;margin-block:0.5rem;min-width:0;}`,
	);
	rules.push(
		`${scopeSelector} .callout .callout-title{display:flex;align-items:center;gap:0.4rem;margin-block-end:0.35rem;}`,
	);
	rules.push(`${scopeSelector} .callout .callout-content{margin:0;overflow-wrap:anywhere;}`);
	rules.push(`${scopeSelector} .callout .callout-content > :first-child{margin-block-start:0;}`);
	rules.push(`${scopeSelector} .callout .callout-content > :last-child{margin-block-end:0;}`);
	rules.push(
		`${scopeSelector} .callout .callout{margin-block:0.5rem;margin-block-end:0.25rem;background-clip:padding-box;}`,
	);
	rules.push(
		`@media (max-width:480px){${scopeSelector} .callout{max-width:100%;padding:0.5rem 0.75rem;}}`,
	);
	return rules.join("");
}
